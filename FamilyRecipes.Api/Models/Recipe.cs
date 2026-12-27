namespace FamilyRecipes.Api.Models;

public class Recipe
{
    public int Id { get; set; }
    public required string Title { get; set; }
    public string? Description { get; set; }

    // How many portions the recipe makes as written, 1–99, or null when it does not say (ADR 0009).
    public int? Portions { get; set; }

    public required string Instructions { get; set; }
    public int CreatedByUserId { get; set; }
    public User CreatedByUser { get; set; } = null!;
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
    public ICollection<Ingredient> Ingredients { get; set; } = [];

    // None for a recipe nobody has categorised, such as one written before categories existed.
    public ICollection<RecipeCategoryAssignment> Categories { get; set; } = [];

    public byte[] RowVersion { get; set; } = [];

    public Guid? IdempotencyKey { get; set; }

    public byte[]? IdempotencyRequestHash { get; set; }

    // Name of the recipe image in Blob Storage, or null without an image. Never a URL or a SAS token (ADR 0001).
    public string? ImageBlobName { get; set; }

    // Set and cleared together with ImageBlobName, in the same update (ADR 0008). Null without an image.
    public RecipeImageOrigin? ImageOrigin { get; set; }
}
