"use client";

import { useMsal } from "@azure/msal-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { getAccessToken } from "@/features/auth/lib/get-access-token";
import { removeRecipeImage, setRecipeImage } from "@/features/recipes/api/recipe-image";
import { recipeKeys } from "@/features/recipes/recipe-keys";
import type { RecipeImageChange } from "@/features/recipes/hooks/use-recipe-image-selection";

interface SaveRecipeImageVariables {
  recipeId: number;
  // The version returned by the save just before, so the image change is checked against it.
  version: string;
  change: Exclude<RecipeImageChange, { kind: "unchanged" }>;
}

export const useSaveRecipeImage = () => {
  const { instance, accounts } = useMsal();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ recipeId, version, change }: SaveRecipeImageVariables) => {
      const accessToken = await getAccessToken(instance, accounts);

      return change.kind === "set"
        ? setRecipeImage(recipeId, version, change.image, change.origin, accessToken)
        : removeRecipeImage(recipeId, version, accessToken);
    },
    onSuccess: async (recipe) => {
      queryClient.setQueryData(recipeKeys.detail(recipe.id), recipe);
      await queryClient.invalidateQueries({ queryKey: recipeKeys.all, exact: true });
    },
  });
};
