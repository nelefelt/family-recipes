"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { isRetryableImageError } from "@/features/recipes/api/recipe-image";
import { RecipeRequestError } from "@/features/recipes/api/recipe-request-error";
import { ImageSaveFailedActions } from "@/features/recipes/components/image-save-failed-actions";
import { RecipeForm } from "@/features/recipes/components/recipe-form";
import { RecipeFormPageHeader, SaveRecipeButton } from "@/features/recipes/components/recipe-form-page-header";
import { RecipeImageField } from "@/features/recipes/components/recipe-image-field";
import { useCreateRecipe } from "@/features/recipes/hooks/use-create-recipe";
import { useRecipeImageSelection } from "@/features/recipes/hooks/use-recipe-image-selection";
import { useSaveRecipeImage } from "@/features/recipes/hooks/use-save-recipe-image";
import { toCreateRecipeRequest } from "@/features/recipes/mappers/to-recipe-request";
import { createEmptyRecipeFormValues } from "@/features/recipes/schemas/recipe-form-default-values";
import type { RecipeFormValues } from "@/features/recipes/schemas/recipe-form-schema";
import type { RecipeResponse } from "@/features/recipes/types/recipe";
import { toastTitleMaxLength, truncateText } from "@/lib/truncate-text";

const formId = "create-recipe-form";

const createIdempotencyKey = () => crypto.randomUUID();

export const CreateRecipeForm = () => {
  const router = useRouter();
  const createRecipeMutation = useCreateRecipe();
  const saveImageMutation = useSaveRecipeImage();
  const imageSelection = useRecipeImageSelection(null);
  // One key per opened form. Retries after an error reuse it, so a save that reached the server before
  // the error returns the same recipe instead of creating a duplicate.
  const [idempotencyKey, setIdempotencyKey] = useState(createIdempotencyKey);
  // Set once the recipe is saved and only its image is left. The form is then locked: the recipe exists.
  const [savedRecipe, setSavedRecipe] = useState<RecipeResponse | null>(null);
  // Kept across a retry, so the message and the actions stay while the retry runs.
  const [imageError, setImageError] = useState<Error | null>(null);

  const finish = (recipe: RecipeResponse, withoutImage = false) => {
    toast.success("Receptet har skapats", {
      description: withoutImage
        ? `"${truncateText(recipe.title, toastTitleMaxLength)}" sparades utan bild.`
        : `"${truncateText(recipe.title, toastTitleMaxLength)}" finns nu bland familjens recept.`,
    });
    router.replace("/");
  };

  const saveImage = (recipe: RecipeResponse) => {
    const { change } = imageSelection;

    if (change.kind !== "set") {
      return;
    }

    saveImageMutation.mutate(
      { recipeId: recipe.id, version: recipe.version, change },
      { onSuccess: (recipeWithImage) => finish(recipeWithImage), onError: setImageError },
    );
  };

  const handleSubmit = (values: RecipeFormValues) => {
    createRecipeMutation.mutate(
      { request: toCreateRecipeRequest(values), idempotencyKey },
      {
        onSuccess: (recipe) => {
          // Text first, then the image with the version the save returned (ADR 0001).
          if (imageSelection.change.kind === "set") {
            setSavedRecipe(recipe);
            saveImage(recipe);
            return;
          }

          finish(recipe);
        },
        onError: (error) => {
          // 422: the key was already used with other content. A new key lets the next save go through.
          if (error instanceof RecipeRequestError && error.status === 422) {
            setIdempotencyKey(createIdempotencyKey());
          }
        },
      },
    );
  };

  const isSaving = createRecipeMutation.isPending || saveImageMutation.isPending;

  return (
    <>
      <RecipeFormPageHeader
        title="Nytt recept"
        backHref="/"
        backLabel="Tillbaka till recept"
        action={
          <SaveRecipeButton
            formId={formId}
            isPending={isSaving}
            // Stays disabled once the recipe is saved, also while the app goes back to the start page.
            disabled={savedRecipe !== null || createRecipeMutation.isSuccess}
          />
        }
      />
      <RecipeForm
        id={formId}
        defaultValues={createEmptyRecipeFormValues()}
        disabled={savedRecipe !== null}
        imageField={<RecipeImageField selection={imageSelection} disabled={isSaving || savedRecipe !== null} />}
        errorMessage={
          savedRecipe !== null && imageError !== null
            ? `Receptet är sparat, men bilden kunde inte sparas. ${imageError.message}`
            : createRecipeMutation.error?.message
        }
        errorAction={
          savedRecipe !== null && imageError !== null ? (
            <ImageSaveFailedActions
              canRetry={isRetryableImageError(imageError)}
              isRetrying={saveImageMutation.isPending}
              onRetry={() => saveImage(savedRecipe)}
              onSkip={() => finish(savedRecipe, true)}
            />
          ) : undefined
        }
        onSubmit={handleSubmit}
      />
    </>
  );
};
