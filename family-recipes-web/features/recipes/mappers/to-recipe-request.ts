import type { GenerateRecipeImageRequest } from "@/features/recipes/api/generate-recipe-image";
import { parseAmount } from "@/features/recipes/mappers/amount";
import { removeEmptyInstructionSteps } from "@/features/recipes/mappers/instruction-steps";
import { parsePortions } from "@/features/recipes/portions";
import type { RecipeFormValues } from "@/features/recipes/schemas/recipe-form-schema";
import type { CreateRecipeRequest, UpdateRecipeRequest } from "@/features/recipes/types/recipe";

export function toCreateRecipeRequest(values: RecipeFormValues): CreateRecipeRequest {
  return toRecipeRequest(values);
}

export function toUpdateRecipeRequest(values: RecipeFormValues, version: string): UpdateRecipeRequest {
  return { ...toRecipeRequest(values), version };
}

// What the image is made from: the form as it is right now, saved or not. Null until there is a title and an
// ingredient, which the image cannot do without.
export function toGenerateRecipeImageRequest(values: RecipeFormValues): GenerateRecipeImageRequest | null {
  const { title, ingredients, instructions } = toRecipeRequest(values);
  const named = ingredients.filter((ingredient) => ingredient.name !== "");

  if (title === "" || named.length === 0) {
    return null;
  }

  return { title, ingredients: named, instructions: instructions.trim() === "" ? null : instructions };
}

function toRecipeRequest(values: RecipeFormValues) {
  return {
    title: values.title.trim(),
    description: toNullableText(values.description),
    // Empty is null: the recipe does not say how many portions it makes.
    portions: parsePortions(values.portions),
    instructions: removeEmptyInstructionSteps(values.instructions),
    ingredients: values.ingredients.map((ingredient) => ({
      name: ingredient.name.trim(),
      amount: toNullableAmount(ingredient.amount),
      unit: toNullableText(ingredient.unit),
    })),
    // Always sent, also when empty: on an update, leaving it out would keep the categories the recipe had.
    categories: values.categories,
  };
}

function toNullableText(value: string): string | null {
  const trimmedValue = value.trim();

  return trimmedValue === "" ? null : trimmedValue;
}

function toNullableAmount(value: string): number | null {
  const trimmedValue = value.trim();

  return trimmedValue === "" ? null : parseAmount(trimmedValue);
}
