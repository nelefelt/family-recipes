using FamilyRecipes.Api.Data;
using FamilyRecipes.Api.Exceptions;
using FamilyRecipes.Api.Models;
using FamilyRecipes.Api.Repositories;
using Microsoft.EntityFrameworkCore;

namespace FamilyRecipes.Api.Services;

// Writes only RecipeFavorites, so marking a favourite never changes a recipe's version or UpdatedAt (ADR 0007).
public sealed class FavoriteService(
    IFavoriteRepository favoriteRepository,
    IRecipeRepository recipeRepository,
    IUserService userService) : IFavoriteService
{
    public async Task<IReadOnlyList<int>> GetCurrentUserFavoritesAsync(CancellationToken cancellationToken)
    {
        var currentUser = await userService.GetOrCreateCurrentAsync(cancellationToken);

        return await favoriteRepository.GetRecipeIdsAsync(currentUser.Id, cancellationToken);
    }

    // Idempotent: marking a recipe that is already a favourite changes nothing and succeeds.
    // Every family member may read every recipe, so "may favourite" means "the recipe exists". If recipes ever
    // become private, apply the same read check as GET /api/recipes/{id} here.
    public async Task AddFavoriteAsync(int recipeId, CancellationToken cancellationToken)
    {
        await EnsureRecipeExistsAsync(recipeId, cancellationToken);

        var currentUser = await userService.GetOrCreateCurrentAsync(cancellationToken);

        if (await favoriteRepository.ExistsAsync(currentUser.Id, recipeId, cancellationToken))
        {
            return;
        }

        var favorite = new RecipeFavorite { UserId = currentUser.Id, RecipeId = recipeId };
        favoriteRepository.Add(favorite);

        try
        {
            await favoriteRepository.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException exception) when (exception.IsUniqueConstraintViolation())
        {
            // A concurrent request marked the same favourite first. The key kept the data correct.
            favoriteRepository.Detach(favorite);
        }
        catch (DbUpdateException exception) when (exception.IsForeignKeyViolation())
        {
            // The recipe was deleted after the check above.
            favoriteRepository.Detach(favorite);
            throw new RecipeNotFoundException(recipeId);
        }
    }

    // Idempotent: unmarking a recipe that is not a favourite changes nothing and succeeds.
    public async Task RemoveFavoriteAsync(int recipeId, CancellationToken cancellationToken)
    {
        await EnsureRecipeExistsAsync(recipeId, cancellationToken);

        var currentUser = await userService.GetOrCreateCurrentAsync(cancellationToken);

        await favoriteRepository.RemoveAsync(currentUser.Id, recipeId, cancellationToken);
    }

    private async Task EnsureRecipeExistsAsync(int recipeId, CancellationToken cancellationToken)
    {
        if (!await recipeRepository.ExistsAsync(recipeId, cancellationToken))
        {
            throw new RecipeNotFoundException(recipeId);
        }
    }
}
