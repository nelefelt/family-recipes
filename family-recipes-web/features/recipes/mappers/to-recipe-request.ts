import { parseAmount } from "@/features/recipes/mappers/amount";
import { removeEmptyInstructionSteps } from "@/features/recipes/mappers/instruction-steps";
import type { RecipeFormValues } from "@/features/recipes/schemas/recipe-form-schema";
import type { CreateRecipeRequest, UpdateRecipeRequest } from "@/features/recipes/types/recipe";

export function toCreateRecipeRequest(values: RecipeFormValues): CreateRecipeRequest {
  return toRecipeRequest(values);
}

export function toUpdateRecipeRequest(values: RecipeFormValues, version: string): UpdateRecipeRequest {
  return { ...toRecipeRequest(values), version };
}

function toRecipeRequest(values: RecipeFormValues) {
  return {
    title: values.title.trim(),
    description: toNullableText(values.description),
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
