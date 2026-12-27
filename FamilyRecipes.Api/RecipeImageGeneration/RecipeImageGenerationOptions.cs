using System.ComponentModel.DataAnnotations;

namespace FamilyRecipes.Api.RecipeImageGeneration;

// AI-generated recipe image settings (ADR 0008). ApiKey is a secret: App Settings in Azure, user secrets locally,
// never in the repo. Without a key the API still starts, and generating an image answers 503.
// The defaults are what won the blind test (docs/evaluations/2026-12-recipe-image-models.md).
public sealed class RecipeImageGenerationOptions
{
    public const string SectionName = "RecipeImageGeneration";

    public string? ApiKey { get; set; }

    // An OpenAI image model, for example gpt-image-2.6-flare.
    [Required]
    public string Model { get; set; } = "gpt-image-2.6-flare";

    [AllowedValues("low", "medium", "high", "xhigh", "max")]
    public string Quality { get; set; } = "medium";

    // WIDTHxHEIGHT. Landscape 3:2, so it survives cropping to 16:9 on the recipe page and 4:3 on cards.
    // The API shrinks anything larger than RecipeImageProcessor.MaxOutputSide.
    [RegularExpression(@"^\d{3,4}x\d{3,4}$")]
    public string Size { get; set; } = "1536x1024";

    // What OpenAI returns. PNG is lossless, so the image is compressed only once, when it is saved.
    [AllowedValues("png", "webp", "jpeg")]
    public string OutputFormat { get; set; } = "png";

    // The longest a family member waits for one image. There are no retries: every attempt is billed.
    [Range(typeof(TimeSpan), "00:00:10", "00:03:00")]
    public TimeSpan Timeout { get; set; } = TimeSpan.FromSeconds(90);

    // Per family member, in the API's memory (ASP.NET Core rate limiting). A guard against bugs and repeated
    // taps; the provider's hard monthly spend limit is what caps the cost.
    [Range(1, 5)]
    public int MaxConcurrentPerUser { get; set; } = 1;

    [Range(1, 100)]
    public int MaxPerHourPerUser { get; set; } = 10;
}
