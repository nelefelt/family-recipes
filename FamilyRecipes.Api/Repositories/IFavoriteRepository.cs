using FamilyRecipes.Api.Models;

namespace FamilyRecipes.Api.Repositories;

public interface IFavoriteRepository
{
    Task<IReadOnlyList<int>> GetRecipeIdsAsync(int userId, CancellationToken cancellationToken);
    Task<bool> ExistsAsync(int userId, int recipeId, CancellationToken cancellationToken);
    void Add(RecipeFavorite favorite);
    void Detach(RecipeFavorite favorite);
    Task RemoveAsync(int userId, int recipeId, CancellationToken cancellationToken);
    Task SaveChangesAsync(CancellationToken cancellationToken);
}
