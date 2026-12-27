# Favourites are a personal resource beside the shared recipes

A recipe is shared data: `RecipeResponse` looks the same to every family member, and its `Version` guards edits. A favourite is the opposite, private to one family member (see GLOSSARY.md). So favourites are not a field on the recipe but their own small resource for the signed-in member: `GET /api/users/me/favorites` returns their recipe ids, and `PUT` and `DELETE /api/users/me/favorites/{recipeId}` mark and unmark one. Both are idempotent and answer 204, and a recipe that does not exist answers 404. They are stored in `RecipeFavorites (UserId, RecipeId)` with both columns as the primary key, so a recipe cannot be a favourite twice for the same member, and rows cascade away when the recipe is deleted. The key to the user does not cascade: users already cascade to their recipes, and SQL Server refuses a second cascade path to the same rows. The app never deletes users anyway.

## Consequences

- **Authentication.** The routes take no user id. The API resolves the member from the token, as every other endpoint does through `IUserService.GetOrCreateCurrentAsync`, so nobody can read or change another member's favourites by editing a request. Today every family member may read every recipe, so "may favourite" means "the recipe exists". If recipes ever become private, `PUT` must apply the same read check as `GET /api/recipes/{id}`.
- **Recipe data stays untouched.** Marking a favourite writes only to `RecipeFavorites`. It never changes a recipe's `RowVersion` or `UpdatedAt`, so it can never cause an edit conflict, and the recipe endpoints, their responses and their tests stay as they are.
- **Caching.** In the web app, favourites have their own React Query entry, keyed by the signed-in account, next to the shared recipes. One tap changes one small list instead of patching every cached recipe, and the card, the recipe page and the Favoriter view all read the same entry. Because the entry is personal, the cache is cleared on sign-out, and the account in the key stops a new sign-in from reading an old one. The Favoriter view is the shared recipes filtered by these ids in the browser, so it works with the client-side search and filters, and an id whose recipe was just deleted simply shows nothing.

## Considered Options

- **An `isFavorite` field on `RecipeResponse`.** One request instead of two, but the shared recipe response would become different for each member. Every endpoint that returns a recipe would have to compute it, and every tap would have to update the list and detail caches together.
- **Browser `localStorage`.** No API or database change, but favourites would not follow a member between their phone and computer, and Safari on iOS may clear them.
