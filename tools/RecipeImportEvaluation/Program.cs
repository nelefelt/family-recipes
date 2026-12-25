// Runs recipe photos and links through one or more Claude models with the API's own ClaudeRecipeReader and
// writes a side-by-side comparison to <folder>/results. See README.md.
// Usage: dotnet run -- <folder> [model,model,...]
using System.Diagnostics;
using System.Text;
using System.Text.Json;
using FamilyRecipes.Api.RecipeImport;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

string[] models = args.Length > 1
    ? args[1].Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
    : ["claude-haiku-5-5", "claude-sonnet-5-6", "claude-opus-5-6"];
var folder = args.Length > 0 ? args[0] : throw new ArgumentException("Give the folder with the test photos.");
// The same place the API reads it locally: the API project's user secrets. ANTHROPIC_API_KEY also works.
var apiKey = Environment.GetEnvironmentVariable("ANTHROPIC_API_KEY")
    ?? new Microsoft.Extensions.Configuration.ConfigurationBuilder().AddUserSecrets("f11914a0-29af-4cbe-9830-08c8eee0e4b0").Build()["RecipeImport:ApiKey"]
    ?? throw new InvalidOperationException("Set RecipeImport:ApiKey in the API's user secrets.");

var inputs = new List<(string Name, Func<IRecipeReader, Task<ReadRecipe>> Read)>();

// Each photo in the folder is one recipe. Each subfolder (except results) is one recipe on several photos,
// sent in file-name order like pages.
static bool IsPhoto(string path) => new[] { ".jpg", ".jpeg", ".png", ".webp" }.Contains(Path.GetExtension(path).ToLowerInvariant());

void AddRecipe(string name, IEnumerable<string> paths)
{
    // Shrunk to 1600 px like the web app does, so Claude sees what it will see in production.
    var images = paths.Select(path => new RecipeImage(Shrink.LikeTheBrowser(path), RecipeImageFormat.Jpeg)).ToList();
    Console.WriteLine($"{name}: {images.Count} photo(s), {images.Sum(image => image.Data.Length) / 1024} KB after shrinking");
    inputs.Add((name, reader => reader.ReadFromImagesAsync(images, CancellationToken.None)));
}

foreach (var path in Directory.GetFiles(folder).Where(IsPhoto).Order())
{
    AddRecipe(Path.GetFileName(path), [path]);
}
foreach (var directory in Directory.GetDirectories(folder).Where(d => Path.GetFileName(d) != "results").Order())
{
    AddRecipe(Path.GetFileName(directory) + "/", Directory.GetFiles(directory).Where(IsPhoto).Order());
}
var linksFile = Path.Combine(folder, "links.txt");
if (File.Exists(linksFile))
{
    foreach (var line in File.ReadAllLines(linksFile).Select(l => l.Trim()).Where(l => l.Length > 0 && !l.StartsWith('#')))
    {
        inputs.Add((line, reader => reader.ReadFromLinkAsync(new Uri(line), CancellationToken.None)));
    }
}

// A new folder per run, so earlier runs stay for comparison.
var outDir = Path.Combine(folder, "results", DateTime.Now.ToString("yyyy-MM-dd-HHmm"));
Directory.CreateDirectory(outDir);
var summary = new StringBuilder("| Input | Model | Seconds | Tokens in/out | Result |\n|---|---|---|---|---|\n");
var json = new JsonSerializerOptions { WriteIndented = true, Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping };

foreach (var (name, read) in inputs)
{
    foreach (var model in models)
    {
        var logger = new TokenLogger();
        var reader = new ClaudeRecipeReader(
            Options.Create(new RecipeImportOptions { Model = model, ApiKey = apiKey, Timeout = TimeSpan.FromSeconds(180) }), logger);
        var stopwatch = Stopwatch.StartNew();
        string result;
        object detail;
        try
        {
            var recipe = await read(reader);
            var response = RecipeImportMapper.ToResponse(recipe);
            result = recipe.RecipeFound
                ? $"{response.Title} — {response.Ingredients.Count} ingredienser, {recipe.Steps.Count} steg, {response.Warnings.Count} varningar"
                : "Inget recept hittades";
            detail = response;
        }
        catch (RecipeImportException exception)
        {
            result = $"Fel: {exception.Failure}";
            detail = new { exception.Failure, logger.Errors };
        }
        var seconds = stopwatch.Elapsed.TotalSeconds;
        Console.WriteLine($"{name} | {model} | {seconds:F1} s | {result}");
        summary.AppendLine($"| {name} | {model} | {seconds:F1} | {logger.InputTokens}/{logger.OutputTokens} | {result} |");
        var file = $"{string.Concat(name.Select(c => char.IsLetterOrDigit(c) ? c : '_'))}.{model}.json";
        await File.WriteAllTextAsync(Path.Combine(outDir, file), JsonSerializer.Serialize(detail, json));
    }
}
await File.WriteAllTextAsync(Path.Combine(outDir, "summary.md"), summary.ToString());
Console.WriteLine($"Wrote {outDir}");

// Picks the token counts out of the reader's log line, and keeps error messages.
sealed class TokenLogger : ILogger<ClaudeRecipeReader>
{
    public long InputTokens { get; private set; }
    public long OutputTokens { get; private set; }
    public List<string> Errors { get; } = [];
    public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
    public bool IsEnabled(LogLevel logLevel) => true;
    public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
    {
        if (state is IEnumerable<KeyValuePair<string, object?>> values)
        {
            foreach (var (key, value) in values)
            {
                if (key == "InputTokens") InputTokens = Convert.ToInt64(value);
                if (key == "OutputTokens") OutputTokens = Convert.ToInt64(value);
            }
        }
        if (logLevel >= LogLevel.Warning) Errors.Add(formatter(state, exception) + (exception is null ? "" : $" ({exception.GetType().Name}: {exception.Message})"));
    }
}
