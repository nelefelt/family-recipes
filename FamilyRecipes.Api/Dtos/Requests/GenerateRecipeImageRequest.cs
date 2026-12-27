using System.ComponentModel.DataAnnotations;

namespace FamilyRecipes.Api.DTOs.Requests;

// The recipe form as it stands, saved or not (ADR 0008). The same limits as a recipe, but instructions may still
// be empty: the title and ingredients are enough to say what the dish is.
public class GenerateRecipeImageRequest
{
    [Required]
    [MaxLength(200)]
    public required string Title { get; set; }

    [Required]
    [MinLength(1)]
    [MaxLength(100)]
    public required IReadOnlyList<IngredientRequest> Ingredients { get; set; }

    [MaxLength(10000)]
    public string? Instructions { get; set; }
}
