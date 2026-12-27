using System.Net;
using System.Net.Http.Json;
using FamilyRecipes.Api.IntegrationTests.Infrastructure;
using FamilyRecipes.Api.RecipeImageGeneration;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using SkiaSharp;

namespace FamilyRecipes.Api.IntegrationTests.RecipeImageGeneration;

// The generate endpoint with a fake generator in place of OpenAI (ADR 0008): the preview that comes back,
// validation, how each failure reaches the web app, and the per-member limits. Nothing is stored.
[Collection(IntegrationTestCollection.Name)]
public sealed class RecipeImageGenerationTests(FamilyRecipesApiFactory factory) : IntegrationTestBase(factory)
{
    private readonly FakeGenerator _generator = new();

    private static CancellationToken CancellationToken => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Generate_ReturnsALosslessWebpPreviewAndStoresNothing()
    {
        await using var app = CreateApp();
        using var client = app.CreateAuthenticatedClient("user-a", "User A");

        var response = await GenerateAsync(client, Request());

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("image/webp", response.Content.Headers.ContentType?.MediaType);
        var preview = await response.Content.ReadAsByteArrayAsync(CancellationToken);
        Assert.True(preview.AsSpan().IndexOf("VP8L"u8) >= 0, "Expected a lossless WebP.");
        using var bitmap = SKBitmap.Decode(preview);
        Assert.Equal(1536, bitmap.Width);
        Assert.Equal(1024, bitmap.Height);
        Assert.Contains("Title: Pannkakor", _generator.LastPrompt);
        Assert.Contains("- 2,5 dl Vetemjöl", _generator.LastPrompt);
        Assert.Empty(await GetUsersAsync());
    }

    [Theory]
    [InlineData("""{"title":"","ingredients":[{"name":"Mjölk"}]}""")]
    [InlineData("""{"title":"   ","ingredients":[{"name":"Mjölk"}]}""")]
    [InlineData("""{"title":"Pannkakor","ingredients":[]}""")]
    [InlineData("""{"title":"Pannkakor"}""")]
    public async Task Generate_WithoutATitleOrIngredients_Returns400WithoutCallingTheModel(string json)
    {
        await using var app = CreateApp();
        using var client = app.CreateAuthenticatedClient("user-a", "User A");

        var response = await client.PostAsync(
            "/api/recipe-images/generate", new StringContent(json, System.Text.Encoding.UTF8, "application/json"), CancellationToken);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(0, _generator.Calls);
    }

    [Theory]
    [InlineData(RecipeImageGenerationFailure.Refused, HttpStatusCode.UnprocessableEntity, "Recipe image refused")]
    [InlineData(RecipeImageGenerationFailure.SpendLimitReached, HttpStatusCode.ServiceUnavailable, "Recipe image generation paused")]
    [InlineData(RecipeImageGenerationFailure.TimedOut, HttpStatusCode.GatewayTimeout, "Recipe image generation timed out")]
    [InlineData(RecipeImageGenerationFailure.Unavailable, HttpStatusCode.ServiceUnavailable, "Recipe image generation unavailable")]
    public async Task Generate_WhenTheModelFails_ReturnsAProblemTheWebAppCanTellApart(
        RecipeImageGenerationFailure failure,
        HttpStatusCode expectedStatus,
        string expectedTitle)
    {
        _generator.Failure = failure;
        await using var app = CreateApp();
        using var client = app.CreateAuthenticatedClient("user-a", "User A");

        var response = await GenerateAsync(client, Request());

        Assert.Equal(expectedStatus, response.StatusCode);
        var problem = await response.Content.ReadFromJsonAsync<ProblemDetails>(CancellationToken);
        Assert.Equal(expectedTitle, problem?.Title);
        Assert.Equal(1, _generator.Calls);
    }

    [Fact]
    public async Task Generate_PastTheHourlyLimit_Returns429AndOtherMembersAreNotAffected()
    {
        await using var app = CreateApp(maxPerHour: 2);
        using var anna = app.CreateAuthenticatedClient("user-a", "User A");
        using var bertil = app.CreateAuthenticatedClient("user-b", "User B");

        Assert.Equal(HttpStatusCode.OK, (await GenerateAsync(anna, Request())).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await GenerateAsync(anna, Request())).StatusCode);
        var third = await GenerateAsync(anna, Request());
        var other = await GenerateAsync(bertil, Request());

        Assert.Equal(HttpStatusCode.TooManyRequests, third.StatusCode);
        var problem = await third.Content.ReadFromJsonAsync<ProblemDetails>(CancellationToken);
        Assert.Equal(RecipeImageGenerationRateLimiting.LimitReachedTitle, problem?.Title);
        Assert.Equal(HttpStatusCode.OK, other.StatusCode);
        Assert.Equal(3, _generator.Calls);
    }

    [Fact]
    public async Task Generate_WhileTheMembersFirstImageIsStillComing_Returns429WithoutASecondCall()
    {
        _generator.Hold();
        await using var app = CreateApp();
        using var client = app.CreateAuthenticatedClient("user-a", "User A");

        var first = GenerateAsync(client, Request());
        await _generator.Started;
        var second = await GenerateAsync(client, Request());
        _generator.Release();

        Assert.Equal(HttpStatusCode.TooManyRequests, second.StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await first).StatusCode);
        Assert.Equal(1, _generator.Calls);
    }

    [Fact]
    public async Task OtherEndpoints_AreNotLimited()
    {
        await using var app = CreateApp(maxPerHour: 1);
        using var client = app.CreateAuthenticatedClient("user-a", "User A");

        for (var request = 0; request < 3; request++)
        {
            Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/recipes", CancellationToken)).StatusCode);
        }
    }

    [Fact]
    public async Task Generate_ForSomeoneNotOnTheAllowlist_Returns403WithoutCallingTheModel()
    {
        await using var app = CreateApp();
        using var client = app.CreateAuthenticatedClient("stranger", "Stranger");

        var response = await GenerateAsync(client, Request());

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.Equal(0, _generator.Calls);
    }

    private WebApplicationFactory<Program> CreateApp(int maxPerHour = 10) =>
        Factory.WithWebHostBuilder(builder =>
        {
            builder.UseSetting("RecipeImageGeneration:MaxPerHourPerUser", maxPerHour.ToString());
            builder.ConfigureTestServices(services =>
            {
                services.RemoveAll<IRecipeImageGenerator>();
                services.AddSingleton<IRecipeImageGenerator>(_generator);
            });
        });

    private static object Request() => new
    {
        title = "Pannkakor",
        ingredients = new object[] { new { name = "Vetemjöl", amount = 2.5m, unit = "dl" }, new { name = "Mjölk" } },
        instructions = "Vispa ihop allt.",
    };

    private static Task<HttpResponseMessage> GenerateAsync(HttpClient client, object request) =>
        client.PostAsJsonAsync("/api/recipe-images/generate", request, CancellationToken);

    // Answers with a real 1536 × 1024 PNG, the size OpenAI returns, unless told to fail or to wait.
    private sealed class FakeGenerator : IRecipeImageGenerator
    {
        private static readonly byte[] Png = CreatePng();
        private readonly TaskCompletionSource _started = new(TaskCreationOptions.RunContinuationsAsynchronously);
        private TaskCompletionSource? _hold;
        private int _calls;

        public RecipeImageGenerationFailure? Failure { get; set; }

        public string LastPrompt { get; private set; } = "";

        public int Calls => _calls;

        public Task Started => _started.Task;

        public void Hold() => _hold = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);

        public void Release() => _hold?.TrySetResult();

        public async Task<byte[]> GenerateAsync(string prompt, CancellationToken cancellationToken)
        {
            Interlocked.Increment(ref _calls);
            LastPrompt = prompt;
            _started.TrySetResult();

            if (_hold is not null)
            {
                await _hold.Task.WaitAsync(cancellationToken);
            }

            return Failure is { } failure ? throw new RecipeImageGenerationException(failure, "Fake failure.") : Png;
        }

        private static byte[] CreatePng()
        {
            using var bitmap = new SKBitmap(1536, 1024);
            bitmap.Erase(SKColors.SaddleBrown);
            using var data = bitmap.Encode(SKEncodedImageFormat.Png, 100);
            return data.ToArray();
        }
    }
}
