using System.Text;

namespace FamilyRecipes.Api.RecipeImageGeneration;

// The prompt for an AI-generated recipe image (ADR 0008): a fixed photographic style plus the recipe as the
// family member has written it. This is the text that won the blind test; tools/RecipeImageEvaluation reads it
// from here, so run that again before changing it.
public static class RecipeImagePrompt
{
    // Line endings normalised, so a checkout with CRLF sends the same prompt.
    public static readonly string Style = """
        Create a photograph of the finished dish in the recipe below, as it looks when it is served at home.

        It must look like a real photograph by a skilled food photographer for a family cookbook: professional but authentic, never an advertisement.

        Choose the camera angle, plating, tableware and background that suit this particular dish, as a photographer would. For example: from directly above for a flat salad or a tray bake, from the side for a layered cake or a stack of buns, and slightly from above for a bowl of soup or a stew. Keep the setting simple and homely: a kitchen or dining table of wood, stone or linen, with everyday plates, bowls or the dish it was cooked in.

        Light: soft natural daylight from a window, gentle shadows and true-to-life colours. No studio flash and no dramatic or coloured light.

        Food: show exactly what the recipe makes, with the main ingredients recognisable. Show only ingredients, garnishes and side dishes that the recipe mentions. Do not add herbs, lemon, sauce, bread, drinks or anything else that is not in it. Realistic textures and natural small imperfections, such as uneven browning, a few crumbs or a little sauce on the rim. Appetising, but never glossy, over-styled or too perfect.

        Composition: the dish is the clear subject, centred with some space around it, so the photograph still works when it is cropped to 4:3 or to 16:9. Landscape orientation.

        Never include text, letters, labels, logos, watermarks, people or hands. It must not look illustrated, painted or 3D-rendered.
        """.ReplaceLineEndings("\n");

    public static string For(string title, IEnumerable<string> ingredients, string? instructions) =>
        $"{Style}\n{RecipeText(title, ingredients, instructions)}";

    public static string RecipeText(string title, IEnumerable<string> ingredients, string? instructions)
    {
        // "\n", not AppendLine, so the prompt is the same on Windows and on Linux App Service.
        var text = new StringBuilder("The recipe is in Swedish.\n")
            .Append($"Title: {title.Trim()}\n")
            .Append("Ingredients:\n");
        foreach (var ingredient in ingredients)
        {
            text.Append($"- {ingredient}\n");
        }

        // Instructions are optional in the form while it is being written. The title and ingredients still say
        // what the dish is.
        if (!string.IsNullOrWhiteSpace(instructions))
        {
            text.Append("Instructions:\n").Append($"{instructions.Trim()}\n");
        }

        return text.ToString();
    }
}
