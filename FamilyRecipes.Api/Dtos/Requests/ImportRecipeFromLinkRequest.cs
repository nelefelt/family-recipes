using System.ComponentModel.DataAnnotations;

namespace FamilyRecipes.Api.DTOs.Requests;

public class ImportRecipeFromLinkRequest
{
    // An http or https address to a recipe page.
    [Required]
    [MaxLength(2000)]
    public required string Url { get; set; }
}
