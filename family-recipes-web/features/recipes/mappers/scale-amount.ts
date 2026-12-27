import { formatIngredientLine } from "@/features/recipes/mappers/ingredient-line";
import { formatStoredIngredient, toIngredientFormValues } from "@/features/recipes/mappers/to-recipe-form-values";
import type { RecipeResponse } from "@/features/recipes/types/recipe";

// Ingredient scaling is a view-only calculation (ADR 0009). Every amount is worked out from the stored amount
// and portions, never from an earlier rounded value, and nothing here is ever saved.

type StoredIngredient = RecipeResponse["ingredients"][number];

// Rounded so a cook can measure it without the proportions noticeably changing: two significant digits
// (0,19 · 1,1 · 38), so a small amount is never off by more than about 5 %, and from 100 upwards to the
// nearest 5 (315 g).
export const roundScaledAmount = (value: number): number => {
  if (value >= 100) {
    return Math.round(value / 5) * 5;
  }

  const decimals = Math.max(0, 1 - Math.floor(Math.log10(value)));
  const factor = 10 ** decimals;

  // Math.round rounds a half up, as a person would: 0,495 is 0,5. toFixed alone would give 0,49, because the
  // binary 0.495 is really 0.49499…. toFixed then drops floating-point noise such as 0.30000000000000004.
  return Number((Math.round(value * factor) / factor).toFixed(decimals));
};

// 1.5 → "1,5", 2 → "2": a Swedish decimal comma and no trailing zeros.
const formatNumber = (value: number) => String(value).replace(".", ",");

// The amount to show for the chosen portions. At the recipe's own portions it is the stored amount, exactly.
export const formatScaledAmount = (amount: number, recipePortions: number, chosenPortions: number): string =>
  chosenPortions === recipePortions
    ? formatNumber(amount)
    : formatNumber(roundScaledAmount((amount * chosenPortions) / recipePortions));

// The ingredient as one line, "750 g köttfärs". A line without a stored amount stays exactly as written.
export const formatScaledIngredient = (
  ingredient: StoredIngredient,
  recipePortions: number,
  chosenPortions: number,
): string => {
  if (ingredient.amount === null || chosenPortions === recipePortions) {
    return formatStoredIngredient(ingredient);
  }

  return formatIngredientLine({
    ...toIngredientFormValues(ingredient),
    amount: formatScaledAmount(ingredient.amount, recipePortions, chosenPortions),
  });
};

const digit = /[\d¼½¾⅓⅔⅛]/;

// True when a line without a stored amount still has a number in its text, such as "2–3 msk" or
// "saften av 1/2 citron": that number is not scaled, so the page says so. Only looks, never parses.
export const hasUnscaledNumbers = (ingredients: StoredIngredient[]): boolean =>
  ingredients.some(
    (ingredient) => ingredient.amount === null && digit.test(`${ingredient.unit ?? ""} ${ingredient.name}`),
  );
