"use client";

import { useMsal } from "@azure/msal-react";
import { useMutation } from "@tanstack/react-query";
import { useRef } from "react";
import { getAccessToken } from "@/features/auth/lib/get-access-token";
import { importRecipeFromImages, importRecipeFromLink } from "@/features/recipes/api/import-recipe";
import { prepareRecipeImage } from "@/features/recipes/lib/prepare-recipe-image";
import type { RecipeImportResponse } from "@/features/recipes/types/recipe";

// Several photos are pages of one recipe, in the order the user chose them.
export type RecipeImportSource = { kind: "images"; files: File[] } | { kind: "link"; url: string };

interface ImportVariables {
  source: RecipeImportSource;
  signal: AbortSignal;
}

// Reads a recipe from a photo or a link. No retries: a failed import is shown at once and the user decides.
// cancel() stops the request and returns to idle; the stopped import then shows neither a result nor an error.
export const useImportRecipe = () => {
  const { instance, accounts } = useMsal();
  const abortRef = useRef<AbortController | null>(null);

  const mutation = useMutation({
    retry: false,
    mutationFn: async ({ source, signal }: ImportVariables) => {
      const accessToken = await getAccessToken(instance, accounts);

      if (source.kind === "images") {
        // The same shrinking as the recipe image (ADR 0003): a few hundred kilobytes instead of a camera original.
        const images = await Promise.all(source.files.map(prepareRecipeImage));
        return importRecipeFromImages(images, accessToken, signal);
      }

      return importRecipeFromLink(source.url, accessToken, signal);
    },
  });

  const start = (source: RecipeImportSource, onSuccess: (recipe: RecipeImportResponse) => void) => {
    const abort = new AbortController();
    abortRef.current = abort;
    mutation.mutate({ source, signal: abort.signal }, { onSuccess });
  };

  const cancel = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    mutation.reset();
  };

  return {
    start,
    cancel,
    reset: mutation.reset,
    isPending: mutation.isPending,
    error: mutation.error,
  };
};
