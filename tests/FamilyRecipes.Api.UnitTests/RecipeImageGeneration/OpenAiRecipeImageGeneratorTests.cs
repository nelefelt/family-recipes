using System.Net;
using System.Text;
using System.Text.Json;
using FamilyRecipes.Api.RecipeImageGeneration;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;

namespace FamilyRecipes.Api.UnitTests.RecipeImageGeneration;

// The OpenAI call with a fake HTTP handler: what is sent, how each answer becomes a failure, and that there is
// exactly one attempt, because every image is billed (ADR 0008).
public sealed class OpenAiRecipeImageGeneratorTests
{
    private static readonly byte[] Image = [0x89, 0x50, 0x4E, 0x47, 1, 2, 3];

    private readonly FakeHandler _handler = new();

    private static CancellationToken CancellationToken => TestContext.Current.CancellationToken;

    [Fact]
    public async Task GenerateAsync_SendsTheConfiguredModelSizeQualityAndFormat_AndReturnsTheImage()
    {
        _handler.Respond(HttpStatusCode.OK, $$$"""{"data":[{"b64_json":"{{{Convert.ToBase64String(Image)}}}"}],"usage":{"input_tokens":900,"output_tokens":1100}}""");
        var sut = Create(new RecipeImageGenerationOptions
        {
            ApiKey = "test-key",
            Model = "gpt-image-test",
            Quality = "high",
            Size = "1248x832",
            OutputFormat = "webp",
        });

        var image = await sut.GenerateAsync("A photograph of pancakes.", CancellationToken);

        Assert.Equal(Image, image);
        var request = Assert.Single(_handler.Requests);
        Assert.Equal("https://api.openai.com/v1/images/generations", request.Uri);
        Assert.Equal("Bearer test-key", request.Authorization);
        using var body = JsonDocument.Parse(request.Body);
        Assert.Equal("gpt-image-test", body.RootElement.GetProperty("model").GetString());
        Assert.Equal("A photograph of pancakes.", body.RootElement.GetProperty("prompt").GetString());
        Assert.Equal("1248x832", body.RootElement.GetProperty("size").GetString());
        Assert.Equal("high", body.RootElement.GetProperty("quality").GetString());
        Assert.Equal("webp", body.RootElement.GetProperty("output_format").GetString());
        Assert.Equal(1, body.RootElement.GetProperty("n").GetInt32());
    }

    [Theory]
    [InlineData(HttpStatusCode.BadRequest, "moderation_blocked", RecipeImageGenerationFailure.Refused)]
    [InlineData(HttpStatusCode.TooManyRequests, "project_spend_limit_exceeded", RecipeImageGenerationFailure.SpendLimitReached)]
    [InlineData(HttpStatusCode.TooManyRequests, "organization_spend_limit_exceeded", RecipeImageGenerationFailure.SpendLimitReached)]
    [InlineData(HttpStatusCode.TooManyRequests, "organization_usage_limit_exceeded", RecipeImageGenerationFailure.SpendLimitReached)]
    [InlineData(HttpStatusCode.Forbidden, "api_key_spend_limit_exceeded", RecipeImageGenerationFailure.SpendLimitReached)]
    [InlineData(HttpStatusCode.TooManyRequests, "rate_limit_exceeded", RecipeImageGenerationFailure.Unavailable)]
    [InlineData(HttpStatusCode.Unauthorized, "invalid_api_key", RecipeImageGenerationFailure.Unavailable)]
    [InlineData(HttpStatusCode.BadRequest, "invalid_value", RecipeImageGenerationFailure.Unavailable)]
    [InlineData(HttpStatusCode.InternalServerError, "server_error", RecipeImageGenerationFailure.Unavailable)]
    public async Task GenerateAsync_MapsEachErrorToAFailure_WithoutRetrying(
        HttpStatusCode status,
        string code,
        RecipeImageGenerationFailure expected)
    {
        _handler.Respond(status, $$$"""{"error":{"message":"Something.","type":"x","code":"{{{code}}}"}}""");

        var exception = await Assert.ThrowsAsync<RecipeImageGenerationException>(
            () => Create().GenerateAsync("prompt", CancellationToken));

        Assert.Equal(expected, exception.Failure);
        Assert.Single(_handler.Requests);
    }

    [Fact]
    public async Task GenerateAsync_WhenTheErrorIsNotJson_IsUnavailable()
    {
        _handler.Respond(HttpStatusCode.BadGateway, "<html>Bad gateway</html>", "text/html");

        var exception = await Assert.ThrowsAsync<RecipeImageGenerationException>(
            () => Create().GenerateAsync("prompt", CancellationToken));

        Assert.Equal(RecipeImageGenerationFailure.Unavailable, exception.Failure);
    }

    [Fact]
    public async Task GenerateAsync_WhenTheAnswerHasNoImage_IsUnavailable()
    {
        _handler.Respond(HttpStatusCode.OK, """{"data":[]}""");

        var exception = await Assert.ThrowsAsync<RecipeImageGenerationException>(
            () => Create().GenerateAsync("prompt", CancellationToken));

        Assert.Equal(RecipeImageGenerationFailure.Unavailable, exception.Failure);
    }

    [Fact]
    public async Task GenerateAsync_WhenOpenAiCannotBeReached_IsUnavailable()
    {
        _handler.Throw(new HttpRequestException("No route to host."));

        var exception = await Assert.ThrowsAsync<RecipeImageGenerationException>(
            () => Create().GenerateAsync("prompt", CancellationToken));

        Assert.Equal(RecipeImageGenerationFailure.Unavailable, exception.Failure);
        Assert.Single(_handler.Requests);
    }

    [Fact]
    public async Task GenerateAsync_WithoutAnApiKey_IsUnavailableAndSendsNothing()
    {
        var exception = await Assert.ThrowsAsync<RecipeImageGenerationException>(
            () => Create(new RecipeImageGenerationOptions { ApiKey = null }).GenerateAsync("prompt", CancellationToken));

        Assert.Equal(RecipeImageGenerationFailure.Unavailable, exception.Failure);
        Assert.Empty(_handler.Requests);
    }

    [Fact]
    public async Task GenerateAsync_SlowerThanTheTimeout_TimesOut()
    {
        _handler.Hang();
        var sut = Create(new RecipeImageGenerationOptions { ApiKey = "test-key", Timeout = TimeSpan.FromMilliseconds(50) });

        var exception = await Assert.ThrowsAsync<RecipeImageGenerationException>(
            () => sut.GenerateAsync("prompt", CancellationToken));

        Assert.Equal(RecipeImageGenerationFailure.TimedOut, exception.Failure);
    }

    // Avbryt in the web app aborts the request, and the cancellation reaches the call to OpenAI.
    [Fact]
    public async Task GenerateAsync_WhenTheCallerCancels_StopsTheRequestAndDoesNotCallItATimeout()
    {
        _handler.Hang();
        using var cancel = CancellationTokenSource.CreateLinkedTokenSource(CancellationToken);
        var generation = Create().GenerateAsync("prompt", cancel.Token);

        await _handler.FirstRequest;
        await cancel.CancelAsync();

        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => generation);
        Assert.True(_handler.SawCancellation);
    }

    private OpenAiRecipeImageGenerator Create(RecipeImageGenerationOptions? options = null) =>
        new(
            new HttpClient(_handler) { BaseAddress = OpenAiRecipeImageGenerator.BaseAddress, Timeout = Timeout.InfiniteTimeSpan },
            Options.Create(options ?? new RecipeImageGenerationOptions { ApiKey = "test-key" }),
            NullLogger<OpenAiRecipeImageGenerator>.Instance);

    private sealed class FakeHandler : HttpMessageHandler
    {
        private readonly TaskCompletionSource _firstRequest = new(TaskCreationOptions.RunContinuationsAsynchronously);
        private Func<CancellationToken, Task<HttpResponseMessage>> _answer =
            _ => Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK));

        public List<(string Uri, string? Authorization, string Body)> Requests { get; } = [];

        public Task FirstRequest => _firstRequest.Task;

        public bool SawCancellation { get; private set; }

        public void Respond(HttpStatusCode status, string body, string mediaType = "application/json") =>
            _answer = _ => Task.FromResult(new HttpResponseMessage(status) { Content = new StringContent(body, Encoding.UTF8, mediaType) });

        public void Throw(Exception exception) => _answer = _ => Task.FromException<HttpResponseMessage>(exception);

        public void Hang() => _answer = async cancellationToken =>
        {
            try
            {
                await Task.Delay(Timeout.Infinite, cancellationToken);
            }
            catch (OperationCanceledException)
            {
                SawCancellation = true;
                throw;
            }

            throw new InvalidOperationException("Unreachable.");
        };

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            var body = request.Content is null ? "" : await request.Content.ReadAsStringAsync(cancellationToken);
            Requests.Add((request.RequestUri!.AbsoluteUri, request.Headers.Authorization?.ToString(), body));
            _firstRequest.TrySetResult();
            return await _answer(cancellationToken);
        }
    }
}
