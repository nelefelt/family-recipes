namespace FamilyRecipes.Api.Services;

// The signed-in family member's own favourites. The member always comes from the token, never from the request.
public interface IFavoriteService
{
    Task<IReadOnlyList<int>> GetCurrentUserFavoritesAsync(CancellationToken cancellationToken);
    Task AddFavoriteAsync(int recipeId, CancellationToken cancellationToken);
    Task RemoveFavoriteAsync(int recipeId, CancellationToken cancellationToken);
}
