using FamilyRecipes.Api.Models;

namespace FamilyRecipes.Api.DTOs.Responses;

public class RecipeResponse
{
    public required int Id { get; set; }
    public required string Title { get; set; }
    public required string? Description { get; set; }

    // Null when the recipe does not say. The web app scales ingredient amounts from it for display only (ADR 0009).
    public required int? Portions { get; set; }

    public required string Instructions { get; set; }
    public required int CreatedByUserId { get; set; }
    public required string CreatedByUserName { get; set; }
    public required DateTime CreatedAt { get; set; }
    public required DateTime UpdatedAt { get; set; }
    public required IReadOnlyList<IngredientResponse> Ingredients { get; set; }

    // In the enum's order. Empty when the recipe has none.
    public required IReadOnlyList<RecipeCategory> Categories { get; set; }

    // A read-only link that expires within two hours, or null without an image. Do not store it.
    public required string? ImageUrl { get; set; }

    // Photo or AiGenerated when there is an image, so the recipe page can label an AI-generated one. Null without.
    public required RecipeImageOrigin? ImageOrigin { get; set; }

    public required byte[] Version { get; set; }
}
