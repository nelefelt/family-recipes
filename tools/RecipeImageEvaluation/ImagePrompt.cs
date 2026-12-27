using FamilyRecipes.Api.RecipeImageGeneration;

// The production prompt (RecipeImagePrompt in the API), so what is judged here is what the app sends.
// Only the optional Claude scene step lives here; production does not use it (ADR 0008).
static class ImagePrompt
{
    public static string For(TestRecipe recipe, string? sceneDescription = null) =>
        sceneDescription is null
            ? RecipeImagePrompt.For(recipe.Title, recipe.Ingredients, recipe.Instructions)
            : $"{RecipeImagePrompt.Style}\nHow the finished dish looks when it is served:\n{sceneDescription}\n\n{RecipeText(recipe)}";

    public static string RecipeText(TestRecipe recipe) =>
        RecipeImagePrompt.RecipeText(recipe.Title, recipe.Ingredients, recipe.Instructions);

    public const string SceneRequest = """
        Below is a Swedish recipe. In English, describe in two to four sentences how the finished dish looks when it is served: its components, colours, textures and what it is served in. Use only what the recipe says or what follows directly from its instructions. Add no garnish, side dish or ingredient that is not in the recipe. Answer with the description only.
        """;
}

sealed record TestRecipe(string Id, string Kind, string Title, string[] Ingredients, string Instructions, bool Hard);
