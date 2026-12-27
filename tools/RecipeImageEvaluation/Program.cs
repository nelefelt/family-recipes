// Blind test of AI recipe images (ADR 0008): every test recipe through OpenAI and Google with the same prompt,
// plus a Claude scene step for the hard dishes. Writes an anonymous side-by-side page to judge, and the key
// (which image came from where, time and cost) in a separate file. See README.md.
// Usage: dotnet run -- <output folder> [recipe-id,recipe-id,...]
using System.Collections.Concurrent;
using System.Diagnostics;
using System.Text.Json;
using Anthropic;
using Anthropic.Models.Messages;
using Microsoft.Extensions.Configuration;

const string OpenAiModel = "gpt-image-2.6-flare";
const string GeminiModel = "gemini-nano-banana-3";
const string ClaudeModel = "claude-opus-5-6";

var folder = args.Length > 0 ? args[0] : throw new ArgumentException("Give a folder outside the repo for the results.");
var only = args.Length > 1 ? args[1].Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries) : null;

// The API project's user secrets, as the import evaluation reads them. Environment variables also work.
var secrets = new ConfigurationBuilder().AddUserSecrets("f11914a0-29af-4cbe-9830-08c8eee0e4b0").AddEnvironmentVariables().Build();
string Key(string secret, string variable) => secrets[secret] ?? secrets[variable]
    ?? throw new InvalidOperationException($"Set {secret} in the API's user secrets (or {variable}). See README.md.");
var openAiKey = Key("RecipeImageEvaluation:OpenAiApiKey", "OPENAI_API_KEY");
var geminiKey = Key("RecipeImageEvaluation:GeminiApiKey", "GEMINI_API_KEY");
var claudeKey = Key("RecipeImport:ApiKey", "ANTHROPIC_API_KEY");

var json = new JsonSerializerOptions(JsonSerializerDefaults.Web) { WriteIndented = true, Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping };
var recipes = JsonSerializer.Deserialize<List<TestRecipe>>(await File.ReadAllTextAsync(Path.Combine(AppContext.BaseDirectory, "recipes.json")), json)!
    .Where(recipe => only is null || only.Contains(recipe.Id))
    .ToList();

IImageProvider[] providers = [new OpenAiImages(openAiKey, OpenAiModel), new GeminiImages(geminiKey, GeminiModel)];
var claude = new AnthropicClient { ApiKey = claudeKey, MaxRetries = 0, Timeout = TimeSpan.FromSeconds(120) };

var runDir = Path.Combine(folder, DateTime.Now.ToString("yyyy-MM-dd-HHmm"));
Directory.CreateDirectory(Path.Combine(runDir, "images"));
var key = new ConcurrentBag<KeyEntry>();
var prompts = new List<string>();

foreach (var recipe in recipes)
{
    string? scene = null;
    double sceneSeconds = 0;
    if (recipe.Hard)
    {
        var started = Stopwatch.StartNew();
        var response = await claude.Messages.Create(new MessageCreateParams
        {
            Model = ClaudeModel,
            MaxTokens = 1024,
            Messages = [new UserMessageParam { Content = $"{ImagePrompt.SceneRequest}\n\n{ImagePrompt.RecipeText(recipe)}" }],
        });
        sceneSeconds = started.Elapsed.TotalSeconds;
        scene = string.Concat(response.Content.Select(block => block.TryPickText(out var text) ? text.Text : "")).Trim();
        Console.WriteLine($"{recipe.Id}: Claude scene in {sceneSeconds:F1} s: {scene}");
    }

    var variants = new List<(string? Scene, string Prompt)> { (null, ImagePrompt.For(recipe)) };
    if (scene is not null)
    {
        variants.Add((scene, ImagePrompt.For(recipe, scene)));
    }
    prompts.AddRange(variants.Select(v => $"=== {recipe.Id}{(v.Scene is null ? "" : " (with Claude scene)")}\n{v.Prompt}"));

    // The providers run side by side; each one's images one after the other, so its time is its own.
    await Task.WhenAll(providers.Select(async provider =>
    {
        foreach (var (variantScene, prompt) in variants)
        {
            var imageId = Guid.NewGuid().ToString("N")[..8];
            try
            {
                var image = await provider.GenerateAsync(prompt, CancellationToken.None);
                await File.WriteAllBytesAsync(Path.Combine(runDir, "images", $"{imageId}.png"), image.Png);
                var seconds = image.Seconds + (variantScene is null ? 0 : sceneSeconds);
                key.Add(new KeyEntry(imageId, recipe.Id, provider.Name, variantScene is not null, seconds, image.CostUsd, image.CostBasis, null));
                // Nothing about the provider here, so the console cannot spoil the blind test.
                Console.WriteLine($"{recipe.Id}: an image is ready");
            }
            catch (Exception exception) when (exception is HttpRequestException or TaskCanceledException or InvalidOperationException or JsonException)
            {
                key.Add(new KeyEntry(imageId, recipe.Id, provider.Name, variantScene is not null, 0, 0, "", exception.Message));
                Console.WriteLine($"{recipe.Id}: an image failed (details in results-open-after-judging.md)");
            }
        }
    }));
}

var entries = key.OrderBy(entry => entry.RecipeId).ThenBy(entry => entry.Provider).ThenBy(entry => entry.WithScene).ToList();
await File.WriteAllTextAsync(Path.Combine(runDir, "key.json"), JsonSerializer.Serialize(entries, json));
await File.WriteAllTextAsync(Path.Combine(runDir, "prompts.txt"), string.Join("\n\n", prompts));
await File.WriteAllTextAsync(Path.Combine(runDir, "index.html"), BlindPage.Render(recipes, entries));
await File.WriteAllTextAsync(Path.Combine(runDir, "results-open-after-judging.md"), Results.Render(entries));
Console.WriteLine($"Open {Path.Combine(runDir, "index.html")} and judge before opening key.json or the results file.");

sealed record KeyEntry(string ImageId, string RecipeId, string Provider, bool WithScene, double Seconds, double CostUsd, string CostBasis, string? Error);
