namespace FamilyRecipes.Api.Models;

// One category on one recipe: a row in RecipeCategories (ADR 0006).
public class RecipeCategoryAssignment
{
    public int RecipeId { get; set; }
    public Recipe Recipe { get; set; } = null!;
    public RecipeCategory Category { get; set; }
}
