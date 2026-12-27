import { apiClient } from "@/lib/api/client";
import { RecipeRequestError } from "@/features/recipes/api/recipe-request-error";

// The signed-in family member's own favourites (ADR 0007). No user id is sent: the API takes it from the token.

const networkError = (cause: unknown) =>
  new Error("Det gick inte att nå servern. Kontrollera anslutningen och försök igen.", { cause });

const authorization = (accessToken: string) => ({ Authorization: `Bearer ${accessToken}` });

// The ids of the member's favourite recipes, in no particular order.
export const getFavorites = async (accessToken: string): Promise<number[]> => {
  const { data, error, response } = await apiClient
    .GET("/api/users/me/favorites", { headers: authorization(accessToken) })
    .catch((cause: unknown) => {
      throw networkError(cause);
    });

  if (error !== undefined || !response.ok || data === undefined) {
    const message =
      response.status === 401 || response.status === 403
        ? "Du behöver logga in igen för att se dina favoriter."
        : "Favoriterna kunde inte hämtas. Försök igen.";
    throw new RecipeRequestError(response.status, message, error);
  }

  return data;
};

// Marks or unmarks one recipe. Both are idempotent, so a repeat or a retry is harmless.
export const setFavorite = async (recipeId: number, isFavorite: boolean, accessToken: string): Promise<void> => {
  const request = { params: { path: { recipeId } }, headers: authorization(accessToken) };
  const { error, response } = await (isFavorite
    ? apiClient.PUT("/api/users/me/favorites/{recipeId}", request)
    : apiClient.DELETE("/api/users/me/favorites/{recipeId}", request)
  ).catch((cause: unknown) => {
    throw networkError(cause);
  });

  if (!response.ok) {
    const message =
      response.status === 404 ? "Receptet finns inte längre." : "Favoriten kunde inte sparas. Försök igen.";
    throw new RecipeRequestError(response.status, message, error);
  }
};
