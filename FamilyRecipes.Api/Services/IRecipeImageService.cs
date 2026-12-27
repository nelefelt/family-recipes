using FamilyRecipes.Api.DTOs.Responses;
using FamilyRecipes.Api.Models;

namespace FamilyRecipes.Api.Services;

public interface IRecipeImageService
{
    // Adds or replaces the recipe's image. version is the recipe version the client last saw.
    // origin is stored in the same update as the new blob name (ADR 0008).
    Task<RecipeResponse> SetImageAsync(
        int recipeId,
        byte[] version,
        Stream image,
        RecipeImageOrigin origin,
        CancellationToken cancellationToken);

    Task<RecipeResponse> RemoveImageAsync(int recipeId, byte[] version, CancellationToken cancellationToken);
}
