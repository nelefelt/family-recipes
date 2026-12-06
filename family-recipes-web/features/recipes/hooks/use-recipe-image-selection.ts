"use client";

import { useEffect, useRef, useState } from "react";
import { prepareRecipeImage, RecipeImageReadError } from "@/features/recipes/lib/prepare-recipe-image";

// What Save should do with the image. The change is only applied on Save (ADR 0001).
export type RecipeImageChange =
  | { kind: "unchanged" }
  | { kind: "set"; image: Blob; previewUrl: string }
  | { kind: "remove" };

export interface RecipeImageSelection {
  change: RecipeImageChange;
  // The image the user sees in the form: the new one, the saved one, or none.
  previewUrl: string | null;
  isPreparing: boolean;
  error: string | null;
  hasSavedImage: boolean;
  select: (file: File) => void;
  remove: () => void;
  // Back to the saved image. Only meaningful when there is a change.
  undo: () => void;
}

// Kept outside the form, because the edit form is remounted after a reload and must not lose the photo.
export const useRecipeImageSelection = (savedImageUrl: string | null): RecipeImageSelection => {
  const [change, setChange] = useState<RecipeImageChange>({ kind: "unchanged" });
  const [isPreparing, setIsPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Ignores a slow earlier selection that finishes after a newer one.
  const selectionId = useRef(0);

  // Frees the preview's memory when it is replaced or the form closes.
  useEffect(() => {
    if (change.kind !== "set") {
      return;
    }

    return () => URL.revokeObjectURL(change.previewUrl);
  }, [change]);

  const select = (file: File) => {
    const id = ++selectionId.current;
    setIsPreparing(true);
    setError(null);

    prepareRecipeImage(file)
      .then((image) => {
        if (id === selectionId.current) {
          setChange({ kind: "set", image, previewUrl: URL.createObjectURL(image) });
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

  const reset = (next: RecipeImageChange) => {
    selectionId.current++;
    setIsPreparing(false);
    setError(null);
    setChange(next);
  };

  const hasSavedImage = savedImageUrl !== null;

  return {
    change,
    previewUrl: change.kind === "set" ? change.previewUrl : change.kind === "remove" ? null : savedImageUrl,
    isPreparing,
    error,
    hasSavedImage,
    select,
    // Removing a new photo on a recipe without a saved image is just going back to nothing.
    remove: () => reset(hasSavedImage ? { kind: "remove" } : { kind: "unchanged" }),
    undo: () => reset({ kind: "unchanged" }),
  };
};
