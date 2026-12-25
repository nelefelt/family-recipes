import { apiClient } from "@/lib/api/client";
import { RecipeRequestError } from "@/features/recipes/api/recipe-request-error";
import type { RecipeImportResponse } from "@/features/recipes/types/recipe";

// Recipe import (ADR 0005): the API reads the recipe with Claude and returns a filled-in form. Nothing is saved.

// The API's limit. One recipe can span a few pages.
export const maxImportImages = 4;

// One recipe on 1–4 photos, in page order. All of them are read together in one request.
export const importRecipeFromImages = async (
  images: Blob[],
  accessToken: string,
  signal: AbortSignal,
): Promise<RecipeImportResponse> => {
  const formData = new FormData();
  images.forEach((image, index) => formData.append("images", image, `recipe-page-${index + 1}.jpg`));

  const { data, error, response } = await apiClient
    .POST("/api/recipe-imports/images", {
      body: {},
      // openapi-fetch sends FormData as is, and the browser sets the multipart boundary.
      bodySerializer: () => formData,
      headers: { Authorization: `Bearer ${accessToken}` },
      signal,
    })
    .catch(throwNetworkError);

  if (!response.ok || data === undefined) {
    throw new RecipeRequestError(response.status, getImportErrorMessage(response.status, error, "image"), error);
  }

  return data;
};

export const importRecipeFromLink = async (
  url: string,
  accessToken: string,
  signal: AbortSignal,
): Promise<RecipeImportResponse> => {
  const { data, error, response } = await apiClient
    .POST("/api/recipe-imports/link", {
      body: { url },
      headers: { Authorization: `Bearer ${accessToken}` },
      signal,
    })
    .catch(throwNetworkError);

  if (!response.ok || data === undefined) {
    throw new RecipeRequestError(response.status, getImportErrorMessage(response.status, error, "link"), error);
  }

  return data;
};

function throwNetworkError(networkError: unknown): never {
  // Avbryt: the caller stops the request on purpose and shows no error.
  if (networkError instanceof DOMException && networkError.name === "AbortError") {
    throw networkError;
  }

  throw new Error("Det gick inte att nå servern. Kontrollera anslutningen och försök igen.", {
    cause: networkError,
  });
}

// The API tells "no recipe" and "page unreachable" apart by the problem's title, both with 422.
function getImportErrorMessage(status: number, error: unknown, source: "image" | "link"): string {
  const title = typeof error === "object" && error !== null && "title" in error ? error.title : undefined;

  if (status === 400) {
    return source === "image"
      ? "En bild kunde inte läsas. Välj JPEG-, PNG- eller WebP-bilder, högst fyra."
      : "Länken fungerar inte. Klistra in hela adressen, med https://.";
  }
  if (status === 401) return "Du behöver logga in igen.";
  if (status === 403) return "Du har inte tillgång till receptimporten.";
  if (status === 413) return "En bild är för stor. Välj en mindre bild.";
  if (status === 422 && title === "Recipe page unreachable") {
    return "Sidan gick inte att öppna. Ta en skärmbild av receptet och välj den i stället.";
  }
  if (status === 422) {
    return source === "image"
      ? "Vi hittade inget recept i bilderna. Prova tydligare bilder där hela receptet syns."
      : "Vi hittade inget recept på sidan. Kontrollera länken eller ta en skärmbild av receptet.";
  }
  if (status === 504) return "Det tog för lång tid att läsa receptet. Försök igen.";
  if (status === 503) return "Receptimporten fungerar inte just nu. Försök senare eller fyll i receptet själv.";

  return "Något gick fel när receptet skulle läsas. Försök igen.";
}
