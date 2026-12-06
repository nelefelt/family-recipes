namespace FamilyRecipes.Api.Images;

// The recipe images in Blob Storage, addressed by blob name.
public interface IRecipeImageStore
{
    // Stores a processed WebP image under a new name. Fails if the name already exists, because names are never reused.
    Task UploadAsync(string blobName, Stream content, CancellationToken cancellationToken);

    // Best effort: never throws. A failure is logged with the blob name (ADR 0004).
    Task DeleteAsync(string blobName);

    // A short-lived, read-only link to one image, or null when there is no image (ADR 0002).
    Task<Uri?> GetReadUriAsync(string? blobName, CancellationToken cancellationToken);
}
