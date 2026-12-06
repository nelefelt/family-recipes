namespace FamilyRecipes.Api.Images;

public interface IRecipeImageProcessor
{
    // Checks an uploaded image and re-encodes it as the WebP that is stored (ADR 0003).
    // Throws InvalidRecipeImageException when the file is not an image the app accepts.
    Task<Stream> ToWebpAsync(Stream image, CancellationToken cancellationToken);
}
