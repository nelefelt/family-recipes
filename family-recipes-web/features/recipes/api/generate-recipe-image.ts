import { apiClient } from "@/lib/api/client";
import { RecipeRequestError } from "@/features/recipes/api/recipe-request-error";
import type { components } from "@/lib/api/generated/schema";

export type GenerateRecipeImageRequest = components["schemas"]["GenerateRecipeImageRequest"];

// An AI-generated image of the recipe (ADR 0008). Nothing is saved: the image is a preview, and Save uploads
// it like a photo. Aborting stops the request, though OpenAI may still charge for an image already started.
export const generateRecipeImage = async (
  request: GenerateRecipeImageRequest,
  accessToken: string,
  signal: AbortSignal,
): Promise<Blob> => {
  const { data, error, response } = await apiClient
    .POST("/api/recipe-images/generate", {
      body: request,
      headers: { Authorization: `Bearer ${accessToken}` },
      parseAs: "blob",
      signal,
    })
    .catch(throwNetworkError);

  if (!response.ok || data === undefined) {
    throw new RecipeRequestError(response.status, getGenerateErrorMessage(response.status, error), error);
  }

  return data;
};

function throwNetworkError(networkError: unknown): never {
  // Avbryt: the caller stops the request on purpose and shows no error.
  if (networkError instanceof DOMException && networkError.name === "AbortError") {
    throw networkError;
  }

  throw new Error(unavailableMessage, { cause: networkError });
}

const unavailableMessage = "Det gick inte att skapa en bild just nu. Försök igen om en stund.";

// The API tells "paused for the month" apart from other 503s by the problem's title.
function getGenerateErrorMessage(status: number, error: unknown): string {
  const title = typeof error === "object" && error !== null && "title" in error ? error.title : undefined;

  if (status === 401) return "Du behöver logga in igen.";
  if (status === 422) return "Det gick inte att skapa en bild av det här receptet.";
  if (status === 429) return "Du har skapat många bilder den senaste timmen. Försök igen om en stund.";
  if (status === 503 && title === "Recipe image generation paused") return "AI-bilder är pausade resten av månaden.";

  return unavailableMessage;
}
