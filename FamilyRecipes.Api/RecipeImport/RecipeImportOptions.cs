using System.ComponentModel.DataAnnotations;

namespace FamilyRecipes.Api.RecipeImport;

// Recipe import settings (ADR 0005). ApiKey is a secret: App Settings in Azure, user secrets locally, never in the repo.
// Without a key the API still starts, and recipe import answers 503.
public sealed class RecipeImportOptions
{
    public const string SectionName = "RecipeImport";

    // The Claude model, for example claude-opus-5-6.
    [Required]
    public string Model { get; set; } = "";

    public string? ApiKey { get; set; }

    // The longest a user waits for one import, retries included.
    [Range(typeof(TimeSpan), "00:00:10", "00:03:00")]
    public TimeSpan Timeout { get; set; } = TimeSpan.FromSeconds(120);
}
