using FamilyRecipes.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Identity.Web.Resource;

namespace FamilyRecipes.Api.Controllers;

// The signed-in family member's own favourites, beside the shared recipes (ADR 0007). The routes take no user id:
// the member comes from the token.
[ApiController]
[Authorize]
[RequiredScope("access_as_user")]
[Route("api/users/me/favorites")]
[Produces("application/json")]
[ProducesResponseType(StatusCodes.Status401Unauthorized)]
[ProducesResponseType(StatusCodes.Status403Forbidden)]
public class FavoritesController(IFavoriteService favoriteService) : ControllerBase
{
    // The ids of the member's favourite recipes, in no particular order.
    [HttpGet]
    [ProducesResponseType<IReadOnlyList<int>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<int>>> GetFavorites(CancellationToken cancellationToken)
    {
        var recipeIds = await favoriteService.GetCurrentUserFavoritesAsync(cancellationToken);
        return Ok(recipeIds);
    }

    // Idempotent: marking a favourite again also returns 204.
    [HttpPut("{recipeId:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> AddFavorite(int recipeId, CancellationToken cancellationToken)
    {
        await favoriteService.AddFavoriteAsync(recipeId, cancellationToken);
        return NoContent();
    }

    // Idempotent: unmarking a recipe that is not a favourite also returns 204.
    [HttpDelete("{recipeId:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> RemoveFavorite(int recipeId, CancellationToken cancellationToken)
    {
        await favoriteService.RemoveFavoriteAsync(recipeId, cancellationToken);
        return NoContent();
    }
}
