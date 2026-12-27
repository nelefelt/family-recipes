using FamilyRecipes.Api.DTOs.Responses;

namespace FamilyRecipes.Api.RecipeImport;

// Cleans up what the reader returned so it fits the recipe form: trimmed text, no empty rows,
// one step per line, and no amounts the form would reject.
public static class RecipeImportMapper
{
    public static RecipeImportResponse ToResponse(ReadRecipe recipe)
    {
        var ingredients = recipe.Ingredients
            .Select(ingredient => new RecipeImportIngredientResponse
            {
                Name = OneLine(ingredient.Name) ?? "",
                // The form only takes positive amounts. A zero or negative one is a reading error, not a value.
                Amount = ingredient.Amount > 0 ? ingredient.Amount : null,
                Unit = OneLine(ingredient.Unit),
            })
            .Where(ingredient => ingredient.Name.Length > 0)
            .ToList();

        // A line break would split a step in two in the form.
        var steps = recipe.Steps
            .Select(OneLine)
            .OfType<string>()
            .ToList();

        return new RecipeImportResponse
        {
            Title = OneLine(recipe.Title) ?? "",
            Description = Trimmed(recipe.Description),
            Ingredients = ingredients,
            Instructions = string.Join("\n", steps),
            Warnings = recipe.Warnings.Select(OneLine).OfType<string>().Distinct().ToList(),
            Categories = recipe.Categories.Distinct().Order().ToList(),
            // The form only takes 1–99. Anything else is left for the family member to fill in.
            Portions = recipe.Portions is >= 1 and <= 99 ? recipe.Portions : null,
        };
    }

    // True when there is nothing worth putting in the form.
    public static bool IsEmpty(RecipeImportResponse response) =>
        response.Title.Length == 0 && response.Ingredients.Count == 0 && response.Instructions.Length == 0;

    private static string? Trimmed(string? text) =>
        string.IsNullOrWhiteSpace(text) ? null : text.Trim();

    private static string? OneLine(string? text) =>
        Trimmed(text is null ? null : string.Join(" ", text.Split(['\r', '\n'], StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)));
}
