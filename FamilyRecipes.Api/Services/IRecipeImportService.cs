using FamilyRecipes.Api.DTOs.Responses;

namespace FamilyRecipes.Api.Services;

public interface IRecipeImportService
{
    // One recipe on one or more photos, in page order.
    Task<RecipeImportResponse> ImportFromImagesAsync(IReadOnlyList<Stream> images, CancellationToken cancellationToken);

    Task<RecipeImportResponse> ImportFromLinkAsync(Uri link, CancellationToken cancellationToken);
}
