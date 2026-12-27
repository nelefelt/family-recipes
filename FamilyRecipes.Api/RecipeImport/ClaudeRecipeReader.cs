using System.Diagnostics;
using System.Text.Json;
using Anthropic;
using Anthropic.Exceptions;
using Anthropic.Models;
using Anthropic.Models.Messages;
using FamilyRecipes.Api.Models;
using Microsoft.Extensions.Options;

namespace FamilyRecipes.Api.RecipeImport;

// Reads a recipe with the Claude API (ADR 0005). Claude answers with JSON that follows RecipeImportPrompt.Schema.
// For a link, Claude fetches the page itself with its web_fetch tool, so the API never fetches a user's URL.
public sealed class ClaudeRecipeReader : IRecipeReader
{
    // Room for Claude's thinking and the JSON. A long recipe needs a few thousand tokens.
    private const long MaxTokens = 16000;

    // A server tool can pause a long turn. Each continuation is a new request, so cap them.
    private const int MaxContinuations = 3;

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private readonly RecipeImportOptions _options;
    private readonly AnthropicClient? _client;
    private readonly ILogger<ClaudeRecipeReader> _logger;

    public ClaudeRecipeReader(IOptions<RecipeImportOptions> options, ILogger<ClaudeRecipeReader> logger)
    {
        _options = options.Value;
        _logger = logger;

        if (!string.IsNullOrWhiteSpace(_options.ApiKey))
        {
            // The SDK retries rate limits, overloads and server errors twice with backoff.
            // The timeout is per attempt. ReadAsync also caps the whole import at the same time.
            _client = new AnthropicClient
            {
                ApiKey = _options.ApiKey,
                MaxRetries = 2,
                Timeout = _options.Timeout,
            };
        }
    }

    public Task<ReadRecipe> ReadFromImagesAsync(IReadOnlyList<RecipeImage> images, CancellationToken cancellationToken)
    {
        // Every photo in one message, in page order, so Claude reads them as one recipe.
        var content = new List<ContentBlockParam>();
        foreach (var image in images)
        {
            content.Add(new ImageBlockParam
            {
                Source = new Base64ImageSource { Data = Convert.ToBase64String(image.Data), MediaType = ToMediaType(image.Format) },
            });
        }
        content.Add(new TextBlockParam { Text = RecipeImportPrompt.ForImages(images.Count) });

        return ReadAsync(new UserMessageParam { Content = content }, tools: null, $"{images.Count} image(s)", cancellationToken);
    }

    public Task<ReadRecipe> ReadFromLinkAsync(Uri link, CancellationToken cancellationToken)
    {
        // Claude may only fetch URLs that appear in the conversation, which here is the user's link and
        // links on that page. MaxUses allows a printable version and a retry, no crawling.
        var webFetch = new WebFetchTool20260318 { MaxUses = 3, MaxContentTokens = 50_000 };

        return ReadAsync(
            new UserMessageParam { Content = RecipeImportPrompt.ForLink(link) },
            tools: [new ToolUnion(webFetch)],
            "link",
            cancellationToken);
    }

    private async Task<ReadRecipe> ReadAsync(
        UserMessageParam question,
        IReadOnlyList<ToolUnion>? tools,
        string source,
        CancellationToken cancellationToken)
    {
        if (_client is null)
        {
            _logger.LogError("Recipe import is not configured: set RecipeImport:ApiKey.");
            throw Unavailable();
        }

        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        timeout.CancelAfter(_options.Timeout);
        var stopwatch = Stopwatch.StartNew();

        try
        {
            var result = await ConverseAsync(_client, question, tools, timeout.Token);

            // A schema failure is rare, and a new attempt usually succeeds. One retry, no more.
            if (result.StopReason == StopReason.SchemaEnforcementFailed)
            {
                _logger.LogWarning("Claude's answer did not match the recipe schema. Retrying once.");
                result = await ConverseAsync(_client, question, tools, timeout.Token);
            }

            _logger.LogInformation(
                "Recipe import from {Source} with {Model} stopped with {StopReason} after {ElapsedMs} ms, using {InputTokens} input and {OutputTokens} output tokens.",
                source,
                _options.Model,
                result.StopReason,
                stopwatch.ElapsedMilliseconds,
                result.InputTokens,
                result.OutputTokens);

            return ToReadRecipe(result);
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            // Our own time limit, or the SDK's per-attempt timeout. The user did not cancel.
            _logger.LogWarning("Recipe import from {Source} timed out after {ElapsedMs} ms.", source, stopwatch.ElapsedMilliseconds);
            throw new RecipeImportException(RecipeImportFailure.TimedOut, "Reading the recipe took too long.");
        }
        catch (AnthropicEnforcedSpendLimitReachedException exception)
        {
            _logger.LogError(exception, "Recipe import stopped: the monthly spend limit in the Anthropic Console is reached.");
            throw Unavailable();
        }
        catch (AnthropicUnauthorizedException exception)
        {
            _logger.LogError(exception, "Recipe import stopped: the Anthropic API key was refused.");
            throw Unavailable();
        }
        catch (AnthropicException exception)
        {
            // Rate limits, overloads, server errors and network errors, after the SDK's own retries.
            _logger.LogError(exception, "Recipe import from {Source} failed calling the Claude API.", source);
            throw Unavailable();
        }
    }

    // One question, continued while a server tool pauses the turn. Returns the final answer.
    private async Task<Conversation> ConverseAsync(
        AnthropicClient client,
        UserMessageParam question,
        IReadOnlyList<ToolUnion>? tools,
        CancellationToken cancellationToken)
    {
        List<MessageParam> messages = [question];
        var conversation = new Conversation();
        string? containerId = null;

        for (var request = 0; request <= MaxContinuations; request++)
        {
            var response = await client.Messages.Create(
                new MessageCreateParams
                {
                    Model = _options.Model,
                    MaxTokens = MaxTokens,
                    System = RecipeImportPrompt.System,
                    Messages = messages,
                    Tools = tools,
                    Container = containerId is null ? null : (MessageCreateParamsContainer)containerId,
                    OutputConfig = new OutputConfig
                    {
                        // Thinking is on by default on current models. Medium is their default effort; set it
                        // here so a model change does not silently change it.
                        Effort = Effort.Medium,
                        Format = new JsonOutputFormat { Schema = RecipeImportPrompt.Schema },
                    },
                },
                cancellationToken);

            conversation.Add(response);
            containerId = response.Container?.ID ?? containerId;

            if (response.StopReason != StopReason.PauseTurn)
            {
                return conversation;
            }

            // Send the paused turn back unchanged and the API carries on where it stopped.
            messages.Add(new AssistantMessageParam
            {
                Content = response.Content.Select(block => new ContentBlockParam(block.Json)).ToList(),
            });
        }

        return conversation;
    }

    private ReadRecipe ToReadRecipe(Conversation conversation)
    {
        if (conversation.StopReason != StopReason.EndTurn || conversation.LastText is null)
        {
            // Refused, cut off, still paused, or a second schema failure. None of it is a usable recipe.
            _logger.LogError("Claude gave no usable recipe answer: it stopped with {StopReason}.", conversation.StopReason);
            throw Unavailable();
        }

        ClaudeAnswer? answer;
        try
        {
            answer = JsonSerializer.Deserialize<ClaudeAnswer>(conversation.LastText, JsonOptions);
        }
        catch (JsonException exception)
        {
            _logger.LogError(exception, "Claude's recipe answer was not valid JSON.");
            throw Unavailable();
        }

        if (answer is null)
        {
            _logger.LogError("Claude's recipe answer was empty.");
            throw Unavailable();
        }

        if (!answer.RecipeFound && conversation.FetchFailed)
        {
            throw new RecipeImportException(RecipeImportFailure.PageUnreachable, "The page could not be opened.");
        }

        return new ReadRecipe(
            answer.RecipeFound,
            answer.Title,
            answer.Description,
            (answer.Ingredients ?? []).Select(ingredient => new ReadIngredient(ingredient.Name ?? "", ingredient.Amount, ingredient.Unit)).ToList(),
            answer.Steps ?? [],
            answer.Warnings ?? [],
            ToCategories(answer.Categories),
            answer.Portions);
    }

    // The schema only offers the enum's names, but a name that slips through anyway is dropped rather than
    // failing the import: categories are optional.
    // Matched by exact name, never by number.
    private static List<RecipeCategory> ToCategories(IReadOnlyList<string>? names) =>
        Enum.GetValues<RecipeCategory>()
            .Where(category => names?.Contains(category.ToString()) == true)
            .ToList();

    private static MediaType ToMediaType(RecipeImageFormat format) => format switch
    {
        RecipeImageFormat.Jpeg => MediaType.ImageJpeg,
        RecipeImageFormat.Png => MediaType.ImagePng,
        RecipeImageFormat.WebP => MediaType.ImageWebP,
        _ => throw new ArgumentOutOfRangeException(nameof(format), format, null),
    };

    private static RecipeImportException Unavailable() =>
        new(RecipeImportFailure.Unavailable, "Recipe import is unavailable.");

    // What the requests of one question added up to.
    private sealed class Conversation
    {
        private int _fetches;
        private int _successfulFetches;

        public StopReason? StopReason { get; private set; }
        public string? LastText { get; private set; }
        public long InputTokens { get; private set; }
        public long OutputTokens { get; private set; }

        // Claude tried to open the page and every attempt failed.
        public bool FetchFailed => _fetches > 0 && _successfulFetches == 0;

        public void Add(Message response)
        {
            StopReason = response.StopReason?.Value();
            InputTokens += response.Usage.InputTokens;
            OutputTokens += response.Usage.OutputTokens;

            foreach (var block in response.Content)
            {
                if (block.TryPickText(out var text))
                {
                    // The JSON is in the last text block. An earlier one can hold unfinished text.
                    LastText = text.Text;
                }
                else if (block.TryPickWebFetchToolResult(out var fetch))
                {
                    _fetches++;
                    if (fetch.Content.TryPickWebFetchBlock(out _))
                    {
                        _successfulFetches++;
                    }
                }
            }
        }
    }

    // The JSON Claude answers with, as RecipeImportPrompt.Schema describes it.
    private sealed record ClaudeAnswer(
        bool RecipeFound,
        string? Title,
        string? Description,
        IReadOnlyList<ClaudeIngredient>? Ingredients,
        IReadOnlyList<string>? Steps,
        IReadOnlyList<string>? Warnings,
        IReadOnlyList<string>? Categories,
        int? Portions);

    private sealed record ClaudeIngredient(string? Name, decimal? Amount, string? Unit);
}
