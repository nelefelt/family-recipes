using FamilyRecipes.Api.RecipeImageGeneration;

namespace FamilyRecipes.Api.UnitTests.RecipeImageGeneration;

// The prompt that won the blind test (ADR 0008). These pin what the recipe adds to it, not the wording.
public sealed class RecipeImagePromptTests
{
    [Fact]
    public void For_PutsTheStyleFirstAndThenTheRecipeAsWritten()
    {
        var prompt = RecipeImagePrompt.For(" Kalops ", ["1 kg högrev", "3 morötter"], " Bryn köttet. ");

        Assert.StartsWith(RecipeImagePrompt.Style, prompt);
        Assert.Contains("Title: Kalops\n", prompt);
        Assert.Contains("- 1 kg högrev\n- 3 morötter\n", prompt);
        Assert.Contains("Instructions:\nBryn köttet.\n", prompt);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void For_WithoutInstructions_LeavesTheHeadingOut(string? instructions)
    {
        var prompt = RecipeImagePrompt.For("Kladdkaka", ["100 g smör"], instructions);

        Assert.DoesNotContain("Instructions:", prompt);
        Assert.Contains("- 100 g smör", prompt);
    }

    [Fact]
    public void Style_AsksForNothingThatIsNotInTheRecipeAndForACentredDish()
    {
        Assert.Contains("Show only ingredients, garnishes and side dishes that the recipe mentions.", RecipeImagePrompt.Style);
        Assert.Contains("cropped to 4:3 or to 16:9", RecipeImagePrompt.Style);
        Assert.Contains("Never include text", RecipeImagePrompt.Style);
    }
}
