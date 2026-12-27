using FamilyRecipes.Api.DTOs.Requests;

namespace FamilyRecipes.Api.Services;

public interface IRecipeImageGenerationService
{
    // A lossless WebP preview of an AI-generated image of the recipe. Nothing is stored (ADR 0008).
    Task<Stream> GenerateAsync(GenerateRecipeImageRequest request, CancellationToken cancellationToken);
}
