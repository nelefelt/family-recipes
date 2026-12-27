using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using FamilyRecipes.Api.DTOs.Responses;
using FamilyRecipes.Api.IntegrationTests.Infrastructure;
using FamilyRecipes.Api.Models;
using FamilyRecipes.Api.RecipeImport;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace FamilyRecipes.Api.IntegrationTests.RecipeImport;

// The import endpoints with a fake reader in place of Claude (ADR 0005): routing, limits, and how each
// failure reaches the web app. What Claude makes of a real photo is checked by hand, not here.
[Collection(IntegrationTestCollection.Name)]
public sealed class RecipeImportTests(FamilyRecipesApiFactory factory) : IntegrationTestBase(factory)
{
    private static readonly byte[] Jpeg = [0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3];

    private readonly FakeRecipeReader _reader = new();

    private static CancellationToken CancellationToken => TestContext.Current.CancellationToken;

    [Fact]
    public async Task ImportFromImage_ReturnsTheFilledInFormAndSavesNothing()
    {
        _reader.Result = new ReadRecipe(
            true,
            "Pannkakor",
            null,
            [new ReadIngredient("Vetemjöl", 2.5m, "dl"), new ReadIngredient("Salt, efter smak", null, null)],
            ["Vispa ihop allt.", "Stek i smör."],
            ["Mängden mjölk gick inte att läsa. Fyll i den själv."],
            [RecipeCategory.Dessert, RecipeCategory.Breakfast],
            Portions: 4);
        await using var app = CreateApp();
        using var client = app.CreateAuthenticatedClient("user-a", "User A");

        var response = await PostImagesAsync(client, Jpeg);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<RecipeImportResponse>(CancellationToken);
        Assert.NotNull(body);
        Assert.Equal("Pannkakor", body.Title);
        Assert.Equal("Vispa ihop allt.\nStek i smör.", body.Instructions);
        Assert.Equal(2.5m, body.Ingredients[0].Amount);
        Assert.Null(body.Ingredients[1].Amount);
        Assert.Single(body.Warnings);
        Assert.Equal([RecipeCategory.Breakfast, RecipeCategory.Dessert], body.Categories);
        Assert.Equal(4, body.Portions);
        Assert.Equal(Jpeg, Assert.Single(_reader.LastImages!).Data);
        Assert.Empty(await GetUsersAsync());
    }

    [Fact]
    public async Task ImportFromImages_SendsEveryPageInOrderInOneRead()
    {
        byte[] secondPage = [0xFF, 0xD8, 0xFF, 0xE1, 9, 9];
        await using var app = CreateApp();
        using var client = app.CreateAuthenticatedClient("user-a", "User A");

        var response = await PostImagesAsync(client, Jpeg, secondPage);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(1, _reader.ImageReads);
        Assert.Equal([Jpeg, secondPage], _reader.LastImages!.Select(image => image.Data));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(5)]
    public async Task ImportFromImages_WithNoneOrMoreThanFour_Returns400(int count)
    {
        await using var app = CreateApp();
        using var client = app.CreateAuthenticatedClient("user-a", "User A");

        var response = await PostImagesAsync(client, Enumerable.Repeat(Jpeg, count).ToArray());

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(0, _reader.ImageReads);
    }

    [Fact]
    public async Task ImportFromLink_PassesTheLinkToTheReader()
    {
        await using var app = CreateApp();
        using var client = app.CreateAuthenticatedClient("user-a", "User A");

        var response = await client.PostAsJsonAsync(
            "/api/recipe-imports/link", new { url = " https://example.com/recept/pannkakor " }, CancellationToken);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(new Uri("https://example.com/recept/pannkakor"), _reader.LastLink);
    }

    [Theory]
    [InlineData("example.com/recept")]
    [InlineData("ftp://example.com/recept")]
    [InlineData("file:///etc/passwd")]
    [InlineData("")]
    public async Task ImportFromLink_WithoutAnHttpAddress_Returns400(string url)
    {
        await using var app = CreateApp();
        using var client = app.CreateAuthenticatedClient("user-a", "User A");

        var response = await client.PostAsJsonAsync("/api/recipe-imports/link", new { url }, CancellationToken);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Null(_reader.LastLink);
    }

    [Fact]
    public async Task ImportFromImage_WithAFileThatIsNoImage_Returns400()
    {
        await using var app = CreateApp();
        using var client = app.CreateAuthenticatedClient("user-a", "User A");

        var response = await PostImagesAsync(client, Jpeg, "%PDF-1.7"u8.ToArray());

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(0, _reader.ImageReads);
    }

    [Fact]
    public async Task ImportFromImage_OverTheSizeLimit_Returns413()
    {
        await using var app = CreateApp();
        using var client = app.CreateAuthenticatedClient("user-a", "User A");
        var tooLarge = new byte[Controllers.RecipeImportController.MaxImageBytes + 1];
        Jpeg.CopyTo(tooLarge, 0);

        var response = await PostImagesAsync(client, Jpeg, tooLarge);

        Assert.Equal(HttpStatusCode.RequestEntityTooLarge, response.StatusCode);
        Assert.Equal(0, _reader.ImageReads);
    }

    [Theory]
    [InlineData(RecipeImportFailure.PageUnreachable, HttpStatusCode.UnprocessableEntity, "Recipe page unreachable")]
    [InlineData(RecipeImportFailure.TimedOut, HttpStatusCode.GatewayTimeout, "Recipe import timed out")]
    [InlineData(RecipeImportFailure.Unavailable, HttpStatusCode.ServiceUnavailable, "Recipe import unavailable")]
    public async Task Import_WhenTheReaderFails_ReturnsAProblemTheWebAppCanTellApart(
        RecipeImportFailure failure,
        HttpStatusCode expectedStatus,
        string expectedTitle)
    {
        _reader.Failure = failure;
        await using var app = CreateApp();
        using var client = app.CreateAuthenticatedClient("user-a", "User A");

        var response = await client.PostAsJsonAsync(
            "/api/recipe-imports/link", new { url = "https://example.com/recept" }, CancellationToken);

        Assert.Equal(expectedStatus, response.StatusCode);
        var problem = await response.Content.ReadFromJsonAsync<ProblemDetails>(CancellationToken);
        Assert.Equal(expectedTitle, problem?.Title);
    }

    [Fact]
    public async Task ImportFromImage_WhenThePhotoHoldsNoRecipe_Returns422NoRecipeFound()
    {
        _reader.Result = new ReadRecipe(false, null, null, [], [], ["Bilden visar inget recept."], []);
        await using var app = CreateApp();
        using var client = app.CreateAuthenticatedClient("user-a", "User A");

        var response = await PostImagesAsync(client, Jpeg);

        Assert.Equal(HttpStatusCode.UnprocessableEntity, response.StatusCode);
        var problem = await response.Content.ReadFromJsonAsync<ProblemDetails>(CancellationToken);
        Assert.Equal("No recipe found", problem?.Title);
    }

    [Fact]
    public async Task ImportFromImage_ForSomeoneNotOnTheAllowlist_Returns403WithoutCallingTheReader()
    {
        await using var app = CreateApp();
        using var client = app.CreateAuthenticatedClient("stranger", "Stranger");

        var response = await PostImagesAsync(client, Jpeg);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.Equal(0, _reader.ImageReads);
    }

    // The shared factory with this test's fake reader in place of Claude.
    private WebApplicationFactory<Program> CreateApp() =>
        Factory.WithWebHostBuilder(builder =>
            builder.ConfigureTestServices(services =>
            {
                services.RemoveAll<IRecipeReader>();
                services.AddSingleton<IRecipeReader>(_reader);
            }));

    private static async Task<HttpResponseMessage> PostImagesAsync(HttpClient client, params byte[][] images)
    {
        using var form = new MultipartFormDataContent();
        for (var page = 0; page < images.Length; page++)
        {
            var file = new ByteArrayContent(images[page]);
            file.Headers.ContentType = new MediaTypeHeaderValue("image/jpeg");
            form.Add(file, "images", $"sida-{page + 1}.jpg");
        }

        return await client.PostAsync("/api/recipe-imports/images", form, CancellationToken);
    }

    private sealed class FakeRecipeReader : IRecipeReader
    {
        public ReadRecipe Result { get; set; } =
            new(true, "Pannkakor", null, [new ReadIngredient("Mjölk", 6, "dl")], ["Vispa ihop allt."], [], []);

        public RecipeImportFailure? Failure { get; set; }

        public IReadOnlyList<RecipeImage>? LastImages { get; private set; }

        public int ImageReads { get; private set; }

        public Uri? LastLink { get; private set; }

        public Task<ReadRecipe> ReadFromImagesAsync(IReadOnlyList<RecipeImage> images, CancellationToken cancellationToken)
        {
            LastImages = images;
            ImageReads++;
            return Answer();
        }

        public Task<ReadRecipe> ReadFromLinkAsync(Uri link, CancellationToken cancellationToken)
        {
            LastLink = link;
            return Answer();
        }

        private Task<ReadRecipe> Answer() =>
            Failure is { } failure
                ? Task.FromException<ReadRecipe>(new RecipeImportException(failure, "Fake failure."))
                : Task.FromResult(Result);
    }
}
