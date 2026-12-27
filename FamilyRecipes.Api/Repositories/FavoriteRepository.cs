using FamilyRecipes.Api.Data;
using FamilyRecipes.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace FamilyRecipes.Api.Repositories;

public sealed class FavoriteRepository(AppDbContext dbContext) : IFavoriteRepository
{
    public async Task<IReadOnlyList<int>> GetRecipeIdsAsync(int userId, CancellationToken cancellationToken)
    {
        return await dbContext.Set<RecipeFavorite>()
            .Where(favorite => favorite.UserId == userId)
            .Select(favorite => favorite.RecipeId)
            .ToListAsync(cancellationToken);
    }

    public Task<bool> ExistsAsync(int userId, int recipeId, CancellationToken cancellationToken)
    {
        return dbContext.Set<RecipeFavorite>()
            .AnyAsync(favorite => favorite.UserId == userId && favorite.RecipeId == recipeId, cancellationToken);
    }

    public void Add(RecipeFavorite favorite)
    {
        dbContext.Set<RecipeFavorite>().Add(favorite);
    }

    public void Detach(RecipeFavorite favorite)
    {
        dbContext.Entry(favorite).State = EntityState.Detached;
    }

    // One DELETE statement with no prior read. Deleting a row that is not there deletes nothing.
    public async Task RemoveAsync(int userId, int recipeId, CancellationToken cancellationToken)
    {
        await dbContext.Set<RecipeFavorite>()
            .Where(favorite => favorite.UserId == userId && favorite.RecipeId == recipeId)
            .ExecuteDeleteAsync(cancellationToken);
    }

    public Task SaveChangesAsync(CancellationToken cancellationToken)
    {
        return dbContext.SaveChangesAsync(cancellationToken);
    }
}
