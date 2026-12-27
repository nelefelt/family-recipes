import { sortRecipeCategories } from "@/features/recipes/categories";
import { createEmptyIngredient } from "@/features/recipes/schemas/recipe-form-default-values";
import type { RecipeFormValues } from "@/features/recipes/schemas/recipe-form-schema";
import type { RecipeImportResponse } from "@/features/recipes/types/recipe";

// An imported recipe as form values. Amounts use a decimal comma, as the user would type them.
export function importToFormValues(recipe: RecipeImportResponse): RecipeFormValues {
  const ingredients = recipe.ingredients.map((ingredient) => ({
    amount: ingredient.amount === null ? "" : String(ingredient.amount).replace(".", ","),
    unit: ingredient.unit ?? "",
    name: ingredient.name,
  }));

  return {
    title: recipe.title,
    description: recipe.description ?? "",
    portions: String(recipe.portions ?? ""),
    instructions: recipe.instructions,
    // The form needs at least one row to type into.
    ingredients: ingredients.length > 0 ? ingredients : [createEmptyIngredient()],
    // Preselected suggestions: the user changes them like any other choice before saving.
    categories: sortRecipeCategories(recipe.categories),
  };
}
