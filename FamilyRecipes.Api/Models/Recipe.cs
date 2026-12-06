namespace FamilyRecipes.Api.Models;

public class Recipe
{
    public int Id { get; set; }
    public required string Title { get; set; }
    public string? Description { get; set; }
    public required string Instructions { get; set; }
    public int CreatedByUserId { get; set; }
    public User CreatedByUser { get; set; } = null!;
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
    public ICollection<Ingredient> Ingredients { get; set; } = [];

    public byte[] RowVersion { get; set; } = [];

    public Guid? IdempotencyKey { get; set; }

    public byte[]? IdempotencyRequestHash { get; set; }

    // Name of the recipe image in Blob Storage, or null without an image. Never a URL or a SAS token (ADR 0001).
    public string? ImageBlobName { get; set; }
}
