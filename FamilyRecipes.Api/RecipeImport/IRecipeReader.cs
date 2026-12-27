using FamilyRecipes.Api.Models;

namespace FamilyRecipes.Api.RecipeImport;

// Reads a recipe from photos or a link. ClaudeRecipeReader in the app, a fake in the tests.
// Throws RecipeImportException when it cannot.
public interface IRecipeReader
{
    // One recipe on one or more photos, in page order. All photos go to Claude in the same request.
    Task<ReadRecipe> ReadFromImagesAsync(IReadOnlyList<RecipeImage> images, CancellationToken cancellationToken);

    Task<ReadRecipe> ReadFromLinkAsync(Uri link, CancellationToken cancellationToken);
}

public sealed record RecipeImage(byte[] Data, RecipeImageFormat Format);

public enum RecipeImageFormat
{
    Jpeg,
    Png,
    WebP,
}

// The recipe as the reader returned it, before RecipeImportMapper cleans it up.
// Already in Swedish with Swedish measures. Null means missing or unreadable in the source.
public sealed record ReadRecipe(
    bool RecipeFound,
    string? Title,
    string? Description,
    IReadOnlyList<ReadIngredient> Ingredients,
    IReadOnlyList<string> Steps,
    IReadOnlyList<string> Warnings,
    IReadOnlyList<RecipeCategory> Categories,
    int? Portions = null);

public sealed record ReadIngredient(string Name, decimal? Amount, string? Unit);
