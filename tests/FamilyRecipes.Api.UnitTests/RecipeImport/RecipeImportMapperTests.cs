using FamilyRecipes.Api.Models;
using FamilyRecipes.Api.RecipeImport;

namespace FamilyRecipes.Api.UnitTests.RecipeImport;

public sealed class RecipeImportMapperTests
{
    [Fact]
    public void ToResponse_JoinsStepsOneLineEachAndDropsEmptyOnes()
    {
        var response = RecipeImportMapper.ToResponse(Recipe(steps: ["  Sätt ugnen på 200 °C. ", "", "Sås: Smält smöret.\nVispa i mjölet."]));

        Assert.Equal("Sätt ugnen på 200 °C.\nSås: Smält smöret. Vispa i mjölet.", response.Instructions);
    }

    [Fact]
    public void ToResponse_KeepsIngredientsWithoutAmountInTheirOrder()
    {
        var response = RecipeImportMapper.ToResponse(Recipe(ingredients:
        [
            new ReadIngredient("Vetemjöl", 3, "dl"),
            new ReadIngredient("Salt, efter smak", null, null),
            new ReadIngredient("Ägg", 2, "st"),
        ]));

        Assert.Equal(["Vetemjöl", "Salt, efter smak", "Ägg"], response.Ingredients.Select(ingredient => ingredient.Name));
        Assert.Null(response.Ingredients[1].Amount);
        Assert.Null(response.Ingredients[1].Unit);
    }

    [Fact]
    public void ToResponse_DropsIngredientsWithoutNameAndAmountsTheFormWouldReject()
    {
        var response = RecipeImportMapper.ToResponse(Recipe(ingredients:
        [
            new ReadIngredient("  ", 1, "dl"),
            new ReadIngredient(" Mjölk ", 0, " dl "),
            new ReadIngredient("Socker", -1, ""),
        ]));

        Assert.Collection(
            response.Ingredients,
            milk =>
            {
                Assert.Equal("Mjölk", milk.Name);
                Assert.Null(milk.Amount);
                Assert.Equal("dl", milk.Unit);
            },
            sugar =>
            {
                Assert.Null(sugar.Amount);
                Assert.Null(sugar.Unit);
            });
    }

    [Fact]
    public void ToResponse_TurnsMissingTitleAndBlankDescriptionIntoEmptyAndNull()
    {
        var response = RecipeImportMapper.ToResponse(Recipe(title: null, description: "  "));

        Assert.Equal("", response.Title);
        Assert.Null(response.Description);
    }

    [Fact]
    public void ToResponse_DropsBlankAndRepeatedWarnings()
    {
        var response = RecipeImportMapper.ToResponse(Recipe(warnings: ["Kontrollera mängden mjöl.", " ", "Kontrollera mängden mjöl."]));

        Assert.Equal(["Kontrollera mängden mjöl."], response.Warnings);
    }

    [Fact]
    public void ToResponse_ReturnsEachSuggestedCategoryOnceInTheEnumsOrder()
    {
        var response = RecipeImportMapper.ToResponse(Recipe(categories:
            [RecipeCategory.MainCourse, RecipeCategory.Shellfish, RecipeCategory.Fish, RecipeCategory.MainCourse]));

        Assert.Equal([RecipeCategory.Fish, RecipeCategory.Shellfish, RecipeCategory.MainCourse], response.Categories);
    }

    // The form takes 1–99. A number outside that is a reading error, so the field is left empty.
    [Theory]
    [InlineData(4, 4)]
    [InlineData(1, 1)]
    [InlineData(99, 99)]
    [InlineData(0, null)]
    [InlineData(100, null)]
    [InlineData(-2, null)]
    [InlineData(null, null)]
    public void ToResponse_KeepsOnlyPortionsTheFormAccepts(int? read, int? expected)
    {
        var response = RecipeImportMapper.ToResponse(Recipe(portions: read));

        Assert.Equal(expected, response.Portions);
    }

    [Fact]
    public void IsEmpty_WithOnlyWarnings_IsTrue()
    {
        var response = RecipeImportMapper.ToResponse(Recipe(title: null, ingredients: [], steps: [], warnings: ["Bilden är suddig."]));

        Assert.True(RecipeImportMapper.IsEmpty(response));
    }

    private static ReadRecipe Recipe(
        string? title = "Pannkakor",
        string? description = null,
        IReadOnlyList<ReadIngredient>? ingredients = null,
        IReadOnlyList<string>? steps = null,
        IReadOnlyList<string>? warnings = null,
        IReadOnlyList<RecipeCategory>? categories = null,
        int? portions = null) =>
        new(
            RecipeFound: true,
            title,
            description,
            ingredients ?? [new ReadIngredient("Mjölk", 6, "dl")],
            steps ?? ["Vispa ihop allt."],
            warnings ?? [],
            categories ?? [],
            portions);
}
