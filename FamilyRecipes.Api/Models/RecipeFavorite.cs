namespace FamilyRecipes.Api.Models;

// One family member's favourite: a row in RecipeFavorites. Private to that member (ADR 0007).
public class RecipeFavorite
{
    public int UserId { get; set; }
    public User User { get; set; } = null!;
    public int RecipeId { get; set; }
    public Recipe Recipe { get; set; } = null!;
}
