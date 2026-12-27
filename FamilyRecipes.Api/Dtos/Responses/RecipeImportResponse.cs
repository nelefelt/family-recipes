using FamilyRecipes.Api.Models;

namespace FamilyRecipes.Api.DTOs.Responses;

// A filled-in recipe form. Nothing is saved: the family member reviews it and saves it as a new recipe.
public class RecipeImportResponse
{
    // Empty when the source has no title.
    public required string Title { get; set; }

    // Only when the source has a description.
    public required string? Description { get; set; }

    // Only when the source states how many portions it makes, 1–99. A range gives its lower number and a warning.
    public required int? Portions { get; set; }

    // In the source's order. Amount and unit are null when the source has none or they could not be read.
    public required IReadOnlyList<RecipeImportIngredientResponse> Ingredients { get; set; }

    // One step per line, the same format as RecipeResponse.instructions.
    public required string Instructions { get; set; }

    // In Swedish, for the family member: what to check before saving.
    public required IReadOnlyList<string> Warnings { get; set; }

    // Suggested categories, in the enum's order, for the form to preselect. Empty when none fits.
    public required IReadOnlyList<RecipeCategory> Categories { get; set; }
}

public class RecipeImportIngredientResponse
{
    public required string Name { get; set; }
    public required decimal? Amount { get; set; }
    public required string? Unit { get; set; }
}
