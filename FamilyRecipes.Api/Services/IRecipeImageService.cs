using FamilyRecipes.Api.DTOs.Responses;

namespace FamilyRecipes.Api.Services;

public interface IRecipeImageService
{
    // Adds or replaces the recipe's image. version is the recipe version the client last saw.
    Task<RecipeResponse> SetImageAsync(int recipeId, byte[] version, Stream image, CancellationToken cancellationToken);

    Task<RecipeResponse> RemoveImageAsync(int recipeId, byte[] version, CancellationToken cancellationToken);
}
