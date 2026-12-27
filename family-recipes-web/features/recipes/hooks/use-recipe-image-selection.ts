"use client";

import { useMsal } from "@azure/msal-react";
import { useEffect, useRef, useState } from "react";
import { getAccessToken } from "@/features/auth/lib/get-access-token";
import { generateRecipeImage, type GenerateRecipeImageRequest } from "@/features/recipes/api/generate-recipe-image";
import { prepareRecipeImage, RecipeImageReadError } from "@/features/recipes/lib/prepare-recipe-image";
import type { RecipeImageOrigin } from "@/features/recipes/types/recipe";

// What Save should do with the image. The change is only applied on Save (ADR 0001).
export type RecipeImageChange =
  | { kind: "unchanged" }
  | { kind: "set"; image: Blob; previewUrl: string; origin: RecipeImageOrigin }
  | { kind: "remove" };

export interface RecipeImageSelection {
  change: RecipeImageChange;
  // The image the user sees in the form: the new one, the saved one, or none.
  previewUrl: string | null;
  // Where the image the user sees came from. Null when there is none.
  origin: RecipeImageOrigin | null;
  isPreparing: boolean;
  isGenerating: boolean;
  error: string | null;
  // Kept apart from error: a failed AI image is not a problem with the user's file.
  generationError: string | null;
  hasSavedImage: boolean;
  select: (file: File) => void;
  // Makes an AI-generated image of the recipe as the form holds it now (ADR 0008).
  generate: (request: GenerateRecipeImageRequest) => void;
  // Stops a generation and keeps the image the form had. Also called when the form is saved.
  cancelGeneration: () => void;
  remove: () => void;
  // Back to the saved image. Only meaningful when there is a change.
  undo: () => void;
}

// Kept outside the form, because the edit form is remounted after a reload and must not lose the photo.
export const useRecipeImageSelection = (
  savedImageUrl: string | null,
  savedImageOrigin: RecipeImageOrigin | null = null,
): RecipeImageSelection => {
  const { instance, accounts } = useMsal();
  const [change, setChange] = useState<RecipeImageChange>({ kind: "unchanged" });
  const [isPreparing, setIsPreparing] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generationError, setGenerationError] = useState<string | null>(null);
  // Ignores a slow earlier selection or generation that finishes after a newer choice, a cancel or a save.
  const selectionId = useRef(0);
  const generationAbort = useRef<AbortController | null>(null);

  // Frees the preview's memory when it is replaced or the form closes.
  useEffect(() => {
    if (change.kind !== "set") {
      return;
    }

    return () => URL.revokeObjectURL(change.previewUrl);
  }, [change]);

  // Leaving the form stops a generation that is still running.
  useEffect(() => () => generationAbort.current?.abort(), []);

  // Every new choice makes the ones before it stale, and a generation in flight is stopped.
  const startChoice = () => {
    generationAbort.current?.abort();
    generationAbort.current = null;
    setIsGenerating(false);
    setError(null);
    setGenerationError(null);
    return ++selectionId.current;
  };

  const select = (file: File) => {
    const id = startChoice();
    setIsPreparing(true);

    prepareRecipeImage(file)
      .then((image) => {
        if (id === selectionId.current) {
          setChange({ kind: "set", image, previewUrl: URL.createObjectURL(image), origin: "Photo" });
        }
      })
      .catch((cause: unknown) => {
        if (id === selectionId.current) {
          setError(cause instanceof RecipeImageReadError ? cause.message : new RecipeImageReadError(cause).message);
        }
      })
      .finally(() => {
        if (id === selectionId.current) {
          setIsPreparing(false);
        }
      });
  };

  const generate = (request: GenerateRecipeImageRequest) => {
    const id = startChoice();
    const abort = new AbortController();
    generationAbort.current = abort;
    setIsPreparing(false);
    setIsGenerating(true);

    getAccessToken(instance, accounts)
      .then((accessToken) => generateRecipeImage(request, accessToken, abort.signal))
      // The API has already made it a small lossless WebP, so it is not shrunk again like a photo.
      .then((image) => {
        if (id === selectionId.current) {
          setChange({ kind: "set", image, previewUrl: URL.createObjectURL(image), origin: "AiGenerated" });
        }
      })
      .catch((cause: unknown) => {
        // A failure keeps the image the form had; only the message is new.
        if (id === selectionId.current && !abort.signal.aborted) {
          setGenerationError(cause instanceof Error ? cause.message : String(cause));
        }
      })
      .finally(() => {
        if (id === selectionId.current) {
          generationAbort.current = null;
          setIsGenerating(false);
        }
      });
  };

  const cancelGeneration = () => {
    if (generationAbort.current !== null) {
      startChoice();
    }
  };

  const reset = (next: RecipeImageChange) => {
    startChoice();
    setIsPreparing(false);
    setChange(next);
  };

  const hasSavedImage = savedImageUrl !== null;

  return {
    change,
    previewUrl: change.kind === "set" ? change.previewUrl : change.kind === "remove" ? null : savedImageUrl,
    origin:
      change.kind === "set"
        ? change.origin
        : change.kind === "remove" || !hasSavedImage
          ? null
          : (savedImageOrigin ?? "Photo"),
    isPreparing,
    isGenerating,
    error,
    generationError,
    hasSavedImage,
    select,
    generate,
    cancelGeneration,
    // Removing a new photo on a recipe without a saved image is just going back to nothing.
    remove: () => reset(hasSavedImage ? { kind: "remove" } : { kind: "unchanged" }),
    undo: () => reset({ kind: "unchanged" }),
  };
};
