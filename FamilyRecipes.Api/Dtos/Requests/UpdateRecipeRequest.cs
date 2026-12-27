using System.ComponentModel.DataAnnotations;
using FamilyRecipes.Api.Models;

namespace FamilyRecipes.Api.DTOs.Requests;

public class UpdateRecipeRequest
{
    [Required]
    [MaxLength(200)]
    public required string Title { get; set; }

    [MaxLength(2000)]
    public string? Description { get; set; }

    // Optional. Null means the recipe does not say how many portions it makes.
    [Range(1, 99)]
    public int? Portions { get; set; }

    [Required]
    [MaxLength(10000)]
    public required string Instructions { get; set; }

    [Required]
    [MinLength(1)]
    public required IReadOnlyList<IngredientRequest> Ingredients { get; set; }

    // Replaces the recipe's categories; empty removes them all. Missing leaves them as they are, so a client
    // that does not know about categories cannot wipe them when it saves. A category given twice counts once.
    public IReadOnlyList<RecipeCategory>? Categories { get; set; }

    [Required]
    public required byte[] Version { get; set; }
}
