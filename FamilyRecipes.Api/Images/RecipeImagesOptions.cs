using System.ComponentModel.DataAnnotations;

namespace FamilyRecipes.Api.Images;

// Where recipe images are stored. Set exactly one of BlobServiceUri and ConnectionString:
// BlobServiceUri in Azure (managed identity, no secret), ConnectionString for Azurite locally and in tests.
public sealed class RecipeImagesOptions
{
    public const string SectionName = "RecipeImages";

    public Uri? BlobServiceUri { get; set; }

    public string? ConnectionString { get; set; }

    [Required]
    public string ContainerName { get; set; } = "";

    public bool HasExactlyOneStorageAccount() =>
        BlobServiceUri is not null ^ !string.IsNullOrWhiteSpace(ConnectionString);
}
