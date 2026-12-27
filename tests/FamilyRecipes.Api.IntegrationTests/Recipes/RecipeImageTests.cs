using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using FamilyRecipes.Api.DTOs.Responses;
using FamilyRecipes.Api.IntegrationTests.Infrastructure;
using FamilyRecipes.Api.Models;
using Microsoft.AspNetCore.Mvc;
using SkiaSharp;

namespace FamilyRecipes.Api.IntegrationTests.Recipes;

// The image endpoints against real SQL Server and Azurite (ADR 0001, 0002 and 0004).
[Collection(IntegrationTestCollection.Name)]
public sealed class RecipeImageTests(FamilyRecipesApiFactory factory) : IntegrationTestBase(factory)
{
    private static CancellationToken CancellationToken => TestContext.Current.CancellationToken;

    [Fact]
    public async Task SetImage_OnRecipeWithoutImage_StoresAWebpAndReturnsALinkThatServesIt()
    {
        var (client, recipe) = await SeedOwnedRecipeAsync();

        var response = await PutImageAsync(client, recipe.Id, recipe.RowVersion, Png(2000, 1000));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await ReadRecipeAsync(response);
        Assert.NotNull(body.ImageUrl);
        Assert.NotEqual(recipe.RowVersion, body.Version);

        var stored = await FindRecipeAsync(recipe.Id);
        Assert.NotNull(stored?.ImageBlobName);
        Assert.StartsWith($"recipes/{recipe.Id}/", stored.ImageBlobName);
        Assert.Equal(body.Version, stored.RowVersion);

        // The link works without the API's credentials, as it will in a browser.
        using var anonymous = new HttpClient();
        var image = await anonymous.GetAsync(body.ImageUrl, CancellationToken);
        Assert.Equal(HttpStatusCode.OK, image.StatusCode);
        Assert.Equal("image/webp", image.Content.Headers.ContentType?.MediaType);
        using var decoded = SKBitmap.Decode(await image.Content.ReadAsByteArrayAsync(CancellationToken));
        Assert.Equal(1600, decoded.Width);
        Assert.Equal(800, decoded.Height);
    }

    [Fact]
    public async Task ImageLink_IsReadOnlyAndForOneBlobOnly()
    {
        var (client, recipe) = await SeedOwnedRecipeAsync();
        var body = await ReadRecipeAsync(await PutImageAsync(client, recipe.Id, recipe.RowVersion, Png(10, 10)));
        var link = new Uri(body.ImageUrl!);
        using var anonymous = new HttpClient();

        // A well-formed blob upload, so the only reason to refuse it is the missing write permission.
        using var upload = new HttpRequestMessage(HttpMethod.Put, link) { Content = new ByteArrayContent([1, 2, 3]) };
        upload.Headers.Add("x-ms-blob-type", "BlockBlob");
        var write = await anonymous.SendAsync(upload, CancellationToken);
        var otherBlob = new UriBuilder(link) { Path = link.AbsolutePath + "-other" }.Uri;
        var read = await anonymous.GetAsync(otherBlob, CancellationToken);

        Assert.Equal(HttpStatusCode.Forbidden, write.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, read.StatusCode);
    }

    [Fact]
    public async Task SetImage_ReplacingAnImage_DeletesTheOldBlob()
    {
        var (client, recipe) = await SeedOwnedRecipeAsync();
        var first = await ReadRecipeAsync(await PutImageAsync(client, recipe.Id, recipe.RowVersion, Png(10, 10)));
        var firstBlobName = (await FindRecipeAsync(recipe.Id))!.ImageBlobName!;

        var response = await PutImageAsync(client, recipe.Id, first.Version, Png(20, 20));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var secondBlobName = (await FindRecipeAsync(recipe.Id))!.ImageBlobName!;
        Assert.NotEqual(firstBlobName, secondBlobName);
        Assert.False(await BlobExistsAsync(firstBlobName));
        Assert.True(await BlobExistsAsync(secondBlobName));
    }

    [Fact]
    public async Task RemoveImage_ClearsTheRecipeAndDeletesTheBlob()
    {
        var (client, recipe) = await SeedOwnedRecipeAsync();
        var withImage = await ReadRecipeAsync(await PutImageAsync(client, recipe.Id, recipe.RowVersion, Png(10, 10)));
        var blobName = (await FindRecipeAsync(recipe.Id))!.ImageBlobName!;

        var response = await DeleteImageAsync(client, recipe.Id, Convert.ToBase64String(withImage.Version));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await ReadRecipeAsync(response);
        Assert.Null(body.ImageUrl);
        Assert.NotEqual(withImage.Version, body.Version);
        Assert.Null((await FindRecipeAsync(recipe.Id))!.ImageBlobName);
        Assert.False(await BlobExistsAsync(blobName));
    }

    [Fact]
    public async Task DeleteRecipe_WithImage_DeletesTheBlob()
    {
        var (client, recipe) = await SeedOwnedRecipeAsync();
        await PutImageAsync(client, recipe.Id, recipe.RowVersion, Png(10, 10));
        var blobName = (await FindRecipeAsync(recipe.Id))!.ImageBlobName!;

        var response = await client.DeleteAsync($"/api/recipes/{recipe.Id}", CancellationToken);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.False(await BlobExistsAsync(blobName));
    }

    [Fact]
    public async Task GetRecipes_ReturnsTheImageLinkForRecipesWithAnImage()
    {
        var (client, recipe) = await SeedOwnedRecipeAsync();
        await PutImageAsync(client, recipe.Id, recipe.RowVersion, Png(10, 10));
        var owner = (await GetUsersAsync()).Single();
        var withoutImage = await SeedRecipeAsync(owner.Id, "Salt");

        var recipes = await client.GetFromJsonAsync<List<RecipeResponse>>("/api/recipes", CancellationToken);

        Assert.NotNull(recipes);
        Assert.NotNull(recipes.Single(r => r.Id == recipe.Id).ImageUrl);
        Assert.Null(recipes.Single(r => r.Id == withoutImage.Id).ImageUrl);
    }

    [Fact]
    public async Task SetImage_WithStaleVersion_ReturnsConflictAndKeepsTheImage()
    {
        var (client, recipe) = await SeedOwnedRecipeAsync();
        await PutImageAsync(client, recipe.Id, recipe.RowVersion, Png(10, 10));
        var blobName = (await FindRecipeAsync(recipe.Id))!.ImageBlobName!;

        // recipe.RowVersion is the version from before the first image.
        var response = await PutImageAsync(client, recipe.Id, recipe.RowVersion, Png(20, 20));

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Equal(blobName, (await FindRecipeAsync(recipe.Id))!.ImageBlobName);
        Assert.True(await BlobExistsAsync(blobName));
    }

    [Fact]
    public async Task RemoveImage_WithStaleVersion_ReturnsConflictAndKeepsTheImage()
    {
        var (client, recipe) = await SeedOwnedRecipeAsync();
        await PutImageAsync(client, recipe.Id, recipe.RowVersion, Png(10, 10));
        var blobName = (await FindRecipeAsync(recipe.Id))!.ImageBlobName!;

        var response = await DeleteImageAsync(client, recipe.Id, Convert.ToBase64String(recipe.RowVersion));

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.True(await BlobExistsAsync(blobName));
    }

    [Fact]
    public async Task SetImage_ByAnotherUser_ReturnsForbidden()
    {
        var (_, recipe) = await SeedOwnedRecipeAsync();
        var otherClient = Factory.CreateAuthenticatedClient("user-b", "User B");

        var response = await PutImageAsync(otherClient, recipe.Id, recipe.RowVersion, Png(10, 10));

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.Null((await FindRecipeAsync(recipe.Id))!.ImageBlobName);
    }

    [Fact]
    public async Task RemoveImage_ByAnotherUser_ReturnsForbidden()
    {
        var (client, recipe) = await SeedOwnedRecipeAsync();
        var withImage = await ReadRecipeAsync(await PutImageAsync(client, recipe.Id, recipe.RowVersion, Png(10, 10)));
        var otherClient = Factory.CreateAuthenticatedClient("user-b", "User B");

        var response = await DeleteImageAsync(otherClient, recipe.Id, Convert.ToBase64String(withImage.Version));

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.NotNull((await FindRecipeAsync(recipe.Id))!.ImageBlobName);
    }

    [Fact]
    public async Task SetImage_OnMissingRecipe_ReturnsNotFound()
    {
        var (client, recipe) = await SeedOwnedRecipeAsync();

        var response = await PutImageAsync(client, recipe.Id + 1000, recipe.RowVersion, Png(10, 10));

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task SetImage_WithSvg_ReturnsBadRequest()
    {
        var (client, recipe) = await SeedOwnedRecipeAsync();
        var svg = """<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>"""u8.ToArray();

        var response = await PutImageAsync(client, recipe.Id, recipe.RowVersion, svg, "image/svg+xml");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await response.Content.ReadFromJsonAsync<ProblemDetails>(CancellationToken);
        Assert.Equal("Invalid recipe image", problem?.Title);
        Assert.Null((await FindRecipeAsync(recipe.Id))!.ImageBlobName);
    }

    [Fact]
    public async Task SetImage_LargerThan5MB_ReturnsPayloadTooLarge()
    {
        var (client, recipe) = await SeedOwnedRecipeAsync();

        var response = await PutImageAsync(client, recipe.Id, recipe.RowVersion, new byte[5 * 1024 * 1024 + 1]);

        Assert.Equal(HttpStatusCode.RequestEntityTooLarge, response.StatusCode);
    }

    [Fact]
    public async Task SetImage_WithoutVersionHeader_ReturnsBadRequest()
    {
        var (client, recipe) = await SeedOwnedRecipeAsync();

        var response = await PutImageAsync(client, recipe.Id, versionHeader: null, Png(10, 10));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Theory]
    [InlineData("not base64!")]
    [InlineData("")]
    public async Task RemoveImage_WithMalformedVersionHeader_ReturnsBadRequest(string version)
    {
        var (client, recipe) = await SeedOwnedRecipeAsync();

        var response = await DeleteImageAsync(client, recipe.Id, version);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task SetImage_WithoutImagePart_ReturnsBadRequest()
    {
        var (client, recipe) = await SeedOwnedRecipeAsync();
        using var request = new HttpRequestMessage(HttpMethod.Put, $"/api/recipes/{recipe.Id}/image")
        {
            Content = new MultipartFormDataContent()
        };
        request.Headers.Add("Recipe-Version", Convert.ToBase64String(recipe.RowVersion));

        var response = await client.SendAsync(request, CancellationToken);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task SetImage_WithAiGeneratedOrigin_StoresAndReturnsTheOrigin()
    {
        var (client, recipe) = await SeedOwnedRecipeAsync();

        var body = await ReadRecipeAsync(
            await PutImageAsync(client, recipe.Id, recipe.RowVersion, Png(10, 10), origin: "AiGenerated"));

        Assert.Equal(RecipeImageOrigin.AiGenerated, body.ImageOrigin);
        var stored = await FindRecipeAsync(recipe.Id);
        Assert.Equal(RecipeImageOrigin.AiGenerated, stored!.ImageOrigin);
        Assert.NotNull(stored.ImageBlobName);

        var read = await client.GetFromJsonAsync<RecipeResponse>($"/api/recipes/{recipe.Id}", CancellationToken);
        Assert.Equal(RecipeImageOrigin.AiGenerated, read!.ImageOrigin);
    }

    [Fact]
    public async Task SetImage_WithoutOrigin_IsAPhoto()
    {
        var (client, recipe) = await SeedOwnedRecipeAsync();

        var body = await ReadRecipeAsync(await PutImageAsync(client, recipe.Id, recipe.RowVersion, Png(10, 10)));

        Assert.Equal(RecipeImageOrigin.Photo, body.ImageOrigin);
        Assert.Equal(RecipeImageOrigin.Photo, (await FindRecipeAsync(recipe.Id))!.ImageOrigin);
    }

    [Fact]
    public async Task SetImage_PhotoReplacingAnAiImage_MakesItAPhoto()
    {
        var (client, recipe) = await SeedOwnedRecipeAsync();
        var aiImage = await ReadRecipeAsync(
            await PutImageAsync(client, recipe.Id, recipe.RowVersion, Png(10, 10), origin: "AiGenerated"));

        var body = await ReadRecipeAsync(await PutImageAsync(client, recipe.Id, aiImage.Version, Png(20, 20)));

        Assert.Equal(RecipeImageOrigin.Photo, body.ImageOrigin);
        Assert.Equal(RecipeImageOrigin.Photo, (await FindRecipeAsync(recipe.Id))!.ImageOrigin);
    }

    [Theory]
    [InlineData("1")]
    [InlineData("aigenerated")]
    [InlineData("Drawing")]
    public async Task SetImage_WithUnknownOrigin_ReturnsBadRequestAndStoresNothing(string origin)
    {
        var (client, recipe) = await SeedOwnedRecipeAsync();

        var response = await PutImageAsync(client, recipe.Id, recipe.RowVersion, Png(10, 10), origin: origin);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var stored = await FindRecipeAsync(recipe.Id);
        Assert.Null(stored!.ImageBlobName);
        Assert.Null(stored.ImageOrigin);
    }

    [Fact]
    public async Task RemoveImage_ClearsTheOrigin()
    {
        var (client, recipe) = await SeedOwnedRecipeAsync();
        var withImage = await ReadRecipeAsync(
            await PutImageAsync(client, recipe.Id, recipe.RowVersion, Png(10, 10), origin: "AiGenerated"));

        var body = await ReadRecipeAsync(
            await DeleteImageAsync(client, recipe.Id, Convert.ToBase64String(withImage.Version)));

        Assert.Null(body.ImageOrigin);
        Assert.Null((await FindRecipeAsync(recipe.Id))!.ImageOrigin);
    }

    [Fact]
    public async Task GetRecipe_WithAnImageSavedBeforeOrigins_ReadsAsAPhoto()
    {
        var (client, recipe) = await SeedOwnedRecipeAsync();
        await PutImageAsync(client, recipe.Id, recipe.RowVersion, Png(10, 10));
        await ClearImageOriginAsync(recipe.Id);

        var read = await client.GetFromJsonAsync<RecipeResponse>($"/api/recipes/{recipe.Id}", CancellationToken);

        Assert.NotNull(read!.ImageUrl);
        Assert.Equal(RecipeImageOrigin.Photo, read.ImageOrigin);
    }

    [Fact]
    public async Task GetRecipe_WithoutImage_HasNoOrigin()
    {
        var (client, recipe) = await SeedOwnedRecipeAsync();

        var read = await client.GetFromJsonAsync<RecipeResponse>($"/api/recipes/{recipe.Id}", CancellationToken);

        Assert.Null(read!.ImageOrigin);
    }

    private async Task<(HttpClient Client, Recipe Recipe)> SeedOwnedRecipeAsync()
    {
        var owner = await SeedUserAsync("user-a", "User A");
        var recipe = await SeedRecipeAsync(owner.Id, "Flour");
        return (Factory.CreateAuthenticatedClient("user-a", "User A"), recipe);
    }

    private static Task<HttpResponseMessage> PutImageAsync(
        HttpClient client,
        int recipeId,
        byte[] version,
        byte[] file,
        string contentType = "image/png",
        string? origin = null) =>
        PutImageAsync(client, recipeId, Convert.ToBase64String(version), file, contentType, origin);

    private static async Task<HttpResponseMessage> PutImageAsync(
        HttpClient client,
        int recipeId,
        string? versionHeader,
        byte[] file,
        string contentType = "image/png",
        string? origin = null)
    {
        var fileContent = new ByteArrayContent(file);
        fileContent.Headers.ContentType = new MediaTypeHeaderValue(contentType);
        var form = new MultipartFormDataContent { { fileContent, "image", "photo" } };
        if (origin is not null)
        {
            form.Add(new StringContent(origin), "origin");
        }

        using var request = new HttpRequestMessage(HttpMethod.Put, $"/api/recipes/{recipeId}/image") { Content = form };

        if (versionHeader is not null)
        {
            request.Headers.Add("Recipe-Version", versionHeader);
        }

        return await client.SendAsync(request, CancellationToken);
    }

    private static async Task<HttpResponseMessage> DeleteImageAsync(HttpClient client, int recipeId, string versionHeader)
    {
        using var request = new HttpRequestMessage(HttpMethod.Delete, $"/api/recipes/{recipeId}/image");
        request.Headers.TryAddWithoutValidation("Recipe-Version", versionHeader);
        return await client.SendAsync(request, CancellationToken);
    }

    private static async Task<RecipeResponse> ReadRecipeAsync(HttpResponseMessage response)
    {
        response.EnsureSuccessStatusCode();
        var body = await response.Content.ReadFromJsonAsync<RecipeResponse>(CancellationToken);
        Assert.NotNull(body);
        return body;
    }

    private async Task<bool> BlobExistsAsync(string blobName) =>
        (await Factory.ImageContainer.GetBlobClient(blobName).ExistsAsync(CancellationToken)).Value;

    private static byte[] Png(int width, int height)
    {
        using var bitmap = new SKBitmap(width, height);
        bitmap.Erase(SKColors.Orange);
        using var data = bitmap.Encode(SKEncodedImageFormat.Png, 100);
        return data.ToArray();
    }
}
