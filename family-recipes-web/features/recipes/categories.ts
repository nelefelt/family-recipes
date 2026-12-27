import type { components } from "@/lib/api/generated/schema";

// The API's fixed list (ADR 0006). The API owns the names; the web app owns the Swedish labels, the two
// groups and the order they are shown in.
export type RecipeCategory = components["schemas"]["RecipeCategory"];

// A Record over the generated type: a category the API adds without a label here fails the build.
export const recipeCategoryLabels: Record<RecipeCategory, string> = {
  Meat: "Kött",
  Poultry: "Fågel",
  Fish: "Fisk",
  Shellfish: "Skaldjur",
  Vegetarian: "Vegetariskt",
  Breakfast: "Frukost",
  Starter: "Förrätt",
  MainCourse: "Huvudrätt",
  Dessert: "Dessert",
  Snack: "Mellanmål & snacks",
  Baking: "Bakverk",
  Side: "Tillbehör",
  Drink: "Dryck",
};

export type RecipeCategoryGroupId = "mainIngredient" | "dishType";

export type RecipeCategoryGroup = {
  id: RecipeCategoryGroupId;
  label: string;
  categories: readonly RecipeCategory[];
};

// Main ingredient and Dish type in GLOSSARY.md, in display order. Every category is in exactly one group.
export const recipeCategoryGroups: readonly RecipeCategoryGroup[] = [
  { id: "mainIngredient", label: "Råvara", categories: ["Meat", "Poultry", "Fish", "Shellfish", "Vegetarian"] },
  {
    id: "dishType",
    label: "Typ av rätt",
    categories: ["Breakfast", "Starter", "MainCourse", "Dessert", "Snack", "Baking", "Side", "Drink"],
  },
];

// Every category in display order: Råvara first, then Typ av rätt.
export const recipeCategories: readonly RecipeCategory[] = recipeCategoryGroups.flatMap((group) => group.categories);

export const isRecipeCategory = (value: string): value is RecipeCategory =>
  (recipeCategories as readonly string[]).includes(value);

// The same categories, each once, in display order. A toggled chip then always lands in the same place,
// so the form compares equal to how it opened when a choice is undone.
export const sortRecipeCategories = (categories: readonly RecipeCategory[]): RecipeCategory[] =>
  recipeCategories.filter((category) => categories.includes(category));
