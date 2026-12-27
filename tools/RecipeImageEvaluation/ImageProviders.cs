using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json.Nodes;

// One image from one provider, with what it took. Cost is in USD.
sealed record GeneratedImage(byte[] Png, double Seconds, double CostUsd, string CostBasis);

interface IImageProvider
{
    string Name { get; }
    Task<GeneratedImage> GenerateAsync(string prompt, CancellationToken cancellationToken);
}

// Both providers get the same size, 3:2 at 1248 × 832, the size Nano Banana 3 makes at 1K, and their middle
// quality, so the price per image is comparable. PNG from both, so neither is judged after lossy compression.
// One attempt per image and no retries, as in production (ADR 0008).
static class Http
{
    public static HttpClient Create() => new() { Timeout = TimeSpan.FromSeconds(180) };

    // The error body, never the request, so a key can never end up in the output.
    public static async Task<Exception> FailureAsync(string provider, HttpResponseMessage response, CancellationToken ct)
    {
        var body = await response.Content.ReadAsStringAsync(ct);
        return new HttpRequestException($"{provider} answered {(int)response.StatusCode}: {body[..Math.Min(body.Length, 600)]}");
    }
}

// POST /v1/images/generations, checked against developers.openai.com on 2026-12-27.
sealed class OpenAiImages(string apiKey, string model) : IImageProvider
{
    // Standard prices per 1M tokens on 2026-12-27 (developers.openai.com/api/docs/pricing).
    private const double TextInputUsdPerMillion = 5.00;
    private const double ImageOutputUsdPerMillion = 30.00;

    private readonly HttpClient _http = Http.Create();

    public string Name => $"openai/{model}";

    public async Task<GeneratedImage> GenerateAsync(string prompt, CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, "https://api.openai.com/v1/images/generations")
        {
            Content = JsonContent.Create(new
            {
                model,
                prompt,
                size = "1248x832",
                quality = "medium",
                output_format = "png",
                n = 1,
            }),
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", apiKey);

        var started = System.Diagnostics.Stopwatch.StartNew();
        using var response = await _http.SendAsync(request, cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            throw await Http.FailureAsync("OpenAI", response, cancellationToken);
        }

        var json = JsonNode.Parse(await response.Content.ReadAsStringAsync(cancellationToken))!;
        var seconds = started.Elapsed.TotalSeconds;
        var image = Convert.FromBase64String(json["data"]![0]!["b64_json"]!.GetValue<string>());
        var usage = json["usage"];
        var inputTokens = usage?["input_tokens"]?.GetValue<long>() ?? 0;
        var outputTokens = usage?["output_tokens"]?.GetValue<long>() ?? 0;
        var cost = (inputTokens * TextInputUsdPerMillion + outputTokens * ImageOutputUsdPerMillion) / 1_000_000;

        return new GeneratedImage(image, seconds, cost, $"{inputTokens} in / {outputTokens} out tokens");
    }
}

// The Interactions API, checked against aistudio.google.com/docs/image-generation on 2026-12-27.
sealed class GeminiImages(string apiKey, string model) : IImageProvider
{
    // Standard price per 1K image on 2026-12-27 (aistudio.google.com/docs/pricing).
    private const double UsdPer1KImage = 0.0336;

    private readonly HttpClient _http = Http.Create();

    public string Name => $"google/{model}";

    public async Task<GeneratedImage> GenerateAsync(string prompt, CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, "https://generativelanguage.googleapis.com/v1beta/interactions")
        {
            Content = JsonContent.Create(new
            {
                model,
                input = prompt,
                response_format = new { type = "image", mime_type = "image/png", aspect_ratio = "3:2", image_size = "1K" },
            }),
        };
        request.Headers.Add("x-goog-api-key", apiKey);
        request.Headers.Add("Api-Revision", "2026-05-20");

        var started = System.Diagnostics.Stopwatch.StartNew();
        using var response = await _http.SendAsync(request, cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            throw await Http.FailureAsync("Google", response, cancellationToken);
        }

        var json = JsonNode.Parse(await response.Content.ReadAsStringAsync(cancellationToken))!;
        var seconds = started.Elapsed.TotalSeconds;

        // steps[type = model_output].content[type = image].data, the last image if there are several.
        var data = json["steps"]?.AsArray()
            .Where(step => step?["type"]?.GetValue<string>() == "model_output")
            .SelectMany(step => step!["content"]?.AsArray() ?? [])
            .LastOrDefault(block => block?["type"]?.GetValue<string>() == "image")?["data"]?.GetValue<string>()
            ?? throw new InvalidOperationException($"Google returned no image: {json.ToJsonString()[..Math.Min(json.ToJsonString().Length, 600)]}");

        return new GeneratedImage(Convert.FromBase64String(data), seconds, UsdPer1KImage, "list price per 1K image");
    }
}
