import { sortRecipeCategories } from "@/features/recipes/categories";
import { removeEmptyInstructionSteps } from "@/features/recipes/mappers/instruction-steps";
import type { RecipeFormValues } from "@/features/recipes/schemas/recipe-form-schema";
import { formatIngredientLine, type IngredientValues } from "@/features/recipes/mappers/ingredient-line";
import type { RecipeResponse } from "@/features/recipes/types/recipe";

type StoredIngredient = RecipeResponse["ingredients"][number];

// A stored amount as the user writes it: "1,5", not "1.5".
export const toIngredientFormValues = (ingredient: StoredIngredient): IngredientValues => ({
  amount: ingredient.amount === null ? "" : String(ingredient.amount).replace(".", ","),
  unit: ingredient.unit ?? "",
  name: ingredient.name,
});

// "500 g fryst torskfilé": the same line the recipe form shows, so the recipe reads the same in both places.
export const formatStoredIngredient = (ingredient: StoredIngredient) =>
  formatIngredientLine(toIngredientFormValues(ingredient));

export function toRecipeFormValues(recipe: RecipeResponse): RecipeFormValues {
  return {
    title: recipe.title,
    description: recipe.description ?? "",
    // The stored portions, never a number chosen on the recipe page (ADR 0009).
    portions: String(recipe.portions ?? ""),
    instructions: removeEmptyInstructionSteps(recipe.instructions),
    ingredients: recipe.ingredients.map(toIngredientFormValues),
    categories: sortRecipeCategories(recipe.categories),
  };
}
