import { apiClient } from "@/lib/api/client";
import { RecipeRequestError } from "@/features/recipes/api/recipe-request-error";
import type { RecipeImageOrigin, RecipeResponse } from "@/features/recipes/types/recipe";

// Adds or replaces the image. version is the recipe version the change is based on (ADR 0001). origin is stored
// together with the image, so replacing an AI-generated image with a photo also removes its label.
export const setRecipeImage = async (
  recipeId: number,
  version: string,
  image: Blob,
  origin: RecipeImageOrigin,
  accessToken: string,
): Promise<RecipeResponse> => {
  const formData = new FormData();
  formData.append("image", image, "recipe-image");
  formData.append("origin", origin);

  const { data, error, response } = await apiClient
    .PUT("/api/recipes/{recipeId}/image", {
      params: {
        path: { recipeId },
        header: { "Recipe-Version": version },
      },
      body: {},
      // openapi-fetch sends FormData as is, and the browser sets the multipart boundary.
      bodySerializer: () => formData,
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    })
    .catch(throwNetworkError);

  if (!response.ok || data === undefined) {
    throw new RecipeRequestError(response.status, getRecipeImageErrorMessage(response.status), error);
  }

  return data;
};

export const removeRecipeImage = async (
  recipeId: number,
  version: string,
  accessToken: string,
): Promise<RecipeResponse> => {
  const { data, error, response } = await apiClient
    .DELETE("/api/recipes/{recipeId}/image", {
      params: {
        path: { recipeId },
        header: { "Recipe-Version": version },
      },
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    })
    .catch(throwNetworkError);

  if (!response.ok || data === undefined) {
    throw new RecipeRequestError(response.status, getRecipeImageErrorMessage(response.status), error);
  }

  return data;
};

// A retry can help with these. The others fail the same way again, so retrying would only mislead.
export const isRetryableImageError = (error: unknown): boolean =>
  !(error instanceof RecipeRequestError) || error.status === 401 || error.status >= 500;

function throwNetworkError(networkError: unknown): never {
  throw new Error("Det gick inte att nå servern. Kontrollera anslutningen och försök igen.", {
    cause: networkError,
  });
}

// The reason only. The form says first that the recipe itself was saved.
function getRecipeImageErrorMessage(status: number): string {
  if (status === 400) return "Filen kunde inte användas som bild.";
  if (status === 401) return "Du behöver logga in igen för att spara bilden.";
  if (status === 403) return "Du kan bara ändra bilden på dina egna recept.";
  if (status === 404) return "Receptet finns inte.";
  if (status === 409) return "Receptet har ändrats sedan du öppnade det, till exempel i en annan flik.";
  if (status === 413) return "Bilden är för stor.";

  return "Försök igen om en stund.";
}
