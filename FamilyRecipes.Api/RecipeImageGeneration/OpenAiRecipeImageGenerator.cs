using System.Diagnostics;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Options;

namespace FamilyRecipes.Api.RecipeImageGeneration;

// OpenAI's Images API, POST /v1/images/generations, called with a plain HttpClient: one request and one image,
// so the SDK would add a dependency without saving code. Exactly one attempt: every image is billed, and
// OpenAI says not to retry a moderation refusal (ADR 0008).
public sealed class OpenAiRecipeImageGenerator(
    HttpClient httpClient,
    IOptions<RecipeImageGenerationOptions> options,
    ILogger<OpenAiRecipeImageGenerator> logger) : IRecipeImageGenerator
{
    public static readonly Uri BaseAddress = new("https://api.openai.com/");

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private readonly RecipeImageGenerationOptions _options = options.Value;

    public async Task<byte[]> GenerateAsync(string prompt, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(_options.ApiKey))
        {
            logger.LogError("Recipe image generation is not configured: set RecipeImageGeneration:ApiKey.");
            throw Unavailable();
        }

        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        timeout.CancelAfter(_options.Timeout);
        var stopwatch = Stopwatch.StartNew();

        using var request = new HttpRequestMessage(HttpMethod.Post, "v1/images/generations")
        {
            Content = JsonContent.Create(new ImageRequest(_options.Model, prompt, _options.Size, _options.Quality, _options.OutputFormat, 1)),
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _options.ApiKey);

        try
        {
            using var response = await httpClient.SendAsync(request, timeout.Token);

            if (!response.IsSuccessStatusCode)
            {
                throw await ToFailureAsync(response, timeout.Token);
            }

            var body = await response.Content.ReadFromJsonAsync<ImageResponse>(JsonOptions, timeout.Token);
            var base64 = body?.Data?.FirstOrDefault()?.B64Json;

            if (string.IsNullOrEmpty(base64))
            {
                logger.LogError("OpenAI answered {StatusCode} without an image.", (int)response.StatusCode);
                throw Unavailable();
            }

            logger.LogInformation(
                "Recipe image generated with {Model} at {Quality} quality in {ElapsedMs} ms, using {InputTokens} input and {OutputTokens} output tokens.",
                _options.Model,
                _options.Quality,
                stopwatch.ElapsedMilliseconds,
                body!.Usage?.InputTokens,
                body.Usage?.OutputTokens);

            return Convert.FromBase64String(base64);
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            // Our own time limit. The family member did not cancel.
            logger.LogWarning("Recipe image generation timed out after {ElapsedMs} ms.", stopwatch.ElapsedMilliseconds);
            throw new RecipeImageGenerationException(RecipeImageGenerationFailure.TimedOut, "Generating the image took too long.");
        }
        catch (HttpRequestException exception)
        {
            logger.LogError(exception, "Recipe image generation could not reach OpenAI.");
            throw Unavailable();
        }
        catch (Exception exception) when (exception is JsonException or FormatException)
        {
            logger.LogError(exception, "OpenAI's image answer could not be read.");
            throw Unavailable();
        }
    }

    // Only the status and OpenAI's error code and message are logged. The request, with the key, never is.
    private async Task<RecipeImageGenerationException> ToFailureAsync(HttpResponseMessage response, CancellationToken cancellationToken)
    {
        ErrorResponse? error = null;
        try
        {
            error = await response.Content.ReadFromJsonAsync<ErrorResponse>(JsonOptions, cancellationToken);
        }
        catch (Exception exception) when (exception is JsonException or NotSupportedException)
        {
            // Not OpenAI's error format, for example a proxy's page. The status still says enough.
        }

        var code = error?.Error?.Code ?? "";
        var status = (int)response.StatusCode;

        if (response.StatusCode == HttpStatusCode.BadRequest && code == "moderation_blocked")
        {
            logger.LogWarning("OpenAI's moderation refused a recipe image: {Message}", error?.Error?.Message);
            return new RecipeImageGenerationException(RecipeImageGenerationFailure.Refused, "The image was refused by moderation.");
        }

        // A hard spend limit answers 429 for the project or organisation, or 403 for a key with its own limit.
        if (code.Contains("spend_limit", StringComparison.Ordinal) || code.Contains("usage_limit", StringComparison.Ordinal))
        {
            logger.LogError("Recipe image generation stopped: OpenAI's spend limit is reached ({Code}).", code);
            return new RecipeImageGenerationException(RecipeImageGenerationFailure.SpendLimitReached, "The monthly spend limit is reached.");
        }

        logger.LogError(
            "OpenAI refused a recipe image request with {StatusCode} {Code}: {Message}",
            status,
            code,
            error?.Error?.Message);
        return Unavailable();
    }

    private static RecipeImageGenerationException Unavailable() =>
        new(RecipeImageGenerationFailure.Unavailable, "Recipe image generation is unavailable.");

    private sealed record ImageRequest(
        string Model,
        string Prompt,
        string Size,
        string Quality,
        [property: JsonPropertyName("output_format")] string OutputFormat,
        int N);

    private sealed record ImageResponse(IReadOnlyList<ImageData>? Data, ImageUsage? Usage);

    private sealed record ImageData([property: JsonPropertyName("b64_json")] string? B64Json);

    private sealed record ImageUsage(
        [property: JsonPropertyName("input_tokens")] long? InputTokens,
        [property: JsonPropertyName("output_tokens")] long? OutputTokens);

    private sealed record ErrorResponse(ErrorBody? Error);

    private sealed record ErrorBody(string? Message, string? Code);
}
