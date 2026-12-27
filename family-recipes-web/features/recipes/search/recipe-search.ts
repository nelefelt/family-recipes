import {
  isRecipeCategory,
  recipeCategoryGroups,
  sortRecipeCategories,
  type RecipeCategory,
} from "@/features/recipes/categories";
import type { RecipeResponse } from "@/features/recipes/types/recipe";

// Search and filtering of the recipe list, in the browser over the recipes already fetched. Plain functions
// with no React, so the same rules could move behind the API without the UI changing.

// Which recipes the list starts from: all of them, or only the signed-in member's favourites. Search and
// filters then apply within it.
export type RecipeView = "recipes" | "favorites";

export type RecipeSearchCriteria = {
  view: RecipeView;
  // As typed. Words are split on whitespace when matching.
  text: string;
  categories: RecipeCategory[];
  // Family member ids, as RecipeResponse.createdByUserId.
  createdBy: number[];
};

export type RecipeCreator = { id: number; name: string };

export const emptyRecipeSearchCriteria: RecipeSearchCriteria = {
  view: "recipes",
  text: "",
  categories: [],
  createdBy: [],
};

// The recipes a view starts from, before search and filters. Favourites keep the order of the recipes passed,
// and an id whose recipe is gone, such as one just deleted, is simply left out.
export const recipesInView = (
  recipes: readonly RecipeResponse[],
  view: RecipeView,
  favoriteRecipeIds: readonly number[],
): RecipeResponse[] => {
  if (view === "recipes") {
    return [...recipes];
  }

  const favorites = new Set(favoriteRecipeIds);
  return recipes.filter((recipe) => favorites.has(recipe.id));
};

// Swedish rules: å, ä and ö are letters of their own, so "rak" does not find "räkor".
const normalize = (text: string) => text.normalize("NFC").toLocaleLowerCase("sv-SE");

const searchWords = (text: string) => normalize(text).split(/\s+/).filter((word) => word.length > 0);

const containsAll = (haystack: string, words: string[]) => words.every((word) => haystack.includes(word));

// The family members who wrote at least one recipe, in Swedish alphabetical order (Å, Ä, Ö last). Pass the
// unfiltered list, so nobody disappears from the filter while it is in use.
export const listRecipeCreators = (recipes: readonly RecipeResponse[]): RecipeCreator[] => {
  const creators = new Map<number, string>();

  for (const recipe of recipes) {
    creators.set(recipe.createdByUserId, recipe.createdByUserName);
  }

  const collator = new Intl.Collator("sv-SE");

  return [...creators]
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => collator.compare(a.name, b.name) || a.id - b.id);
};

// Text: every word must be in the title or in an ingredient's name, as part of a word, case ignored.
// Categories: any of the chosen ones within a group, and every group with a choice. Family members: any of the
// chosen ones. Everything chosen narrows the list further.
//
// Order: newest first. With text, recipes whose title holds every word come first, newest first within each.
export const searchRecipes = (
  recipes: readonly RecipeResponse[],
  criteria: RecipeSearchCriteria,
): RecipeResponse[] => {
  const words = searchWords(criteria.text);
  const chosenGroups = recipeCategoryGroups
    .map((group) => group.categories.filter((category) => criteria.categories.includes(category)))
    .filter((chosen) => chosen.length > 0);

  const matches = recipes.filter((recipe) => {
    if (criteria.createdBy.length > 0 && !criteria.createdBy.includes(recipe.createdByUserId)) {
      return false;
    }

    if (!chosenGroups.every((chosen) => chosen.some((category) => recipe.categories.includes(category)))) {
      return false;
    }

    if (words.length === 0) {
      return true;
    }

    const title = normalize(recipe.title);
    return words.every(
      (word) => title.includes(word) || recipe.ingredients.some((ingredient) => normalize(ingredient.name).includes(word)),
    );
  });

  const newestFirst = (a: RecipeResponse, b: RecipeResponse) =>
    Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id - a.id;

  if (words.length === 0) {
    return matches.sort(newestFirst);
  }

  const titleRank = (recipe: RecipeResponse) => (containsAll(normalize(recipe.title), words) ? 0 : 1);
  return matches.sort((a, b) => titleRank(a) - titleRank(b) || newestFirst(a, b));
};

export const countActiveFilters = (criteria: RecipeSearchCriteria) =>
  criteria.categories.length + criteria.createdBy.length;

export const hasSearchOrFilters = (criteria: RecipeSearchCriteria) =>
  searchWords(criteria.text).length > 0 || countActiveFilters(criteria) > 0;

// Drops chosen family members who have no recipes, such as an id from an old link, so no invisible filter
// empties the list.
export const withKnownCreators = (
  criteria: RecipeSearchCriteria,
  creators: readonly RecipeCreator[],
): RecipeSearchCriteria => {
  const createdBy = criteria.createdBy.filter((id) => creators.some((creator) => creator.id === id));

  return createdBy.length === criteria.createdBy.length ? criteria : { ...criteria, createdBy };
};

// The URL: /?view=favorites&q=lax&category=Fish&category=MainCourse&createdBy=3. English category names, ids for
// people, and no view for the default list of all recipes. Anything unknown or malformed is left out, never an
// error.
export const parseRecipeSearchParams = (params: URLSearchParams): RecipeSearchCriteria => ({
  view: params.get("view") === "favorites" ? "favorites" : "recipes",
  text: params.get("q") ?? "",
  categories: sortRecipeCategories(params.getAll("category").filter(isRecipeCategory)),
  createdBy: [
    ...new Set(
      params
        .getAll("createdBy")
        .filter((value) => /^[1-9]\d{0,9}$/.test(value))
        .map(Number),
    ),
  ],
});

export const toRecipeSearchParams = (criteria: RecipeSearchCriteria): URLSearchParams => {
  const params = new URLSearchParams();

  if (criteria.view === "favorites") {
    params.set("view", "favorites");
  }

  if (criteria.text.trim() !== "") {
    params.set("q", criteria.text);
  }

  for (const category of sortRecipeCategories(criteria.categories)) {
    params.append("category", category);
  }

  for (const id of criteria.createdBy) {
    params.append("createdBy", String(id));
  }

  return params;
};

export const toggleValue = <T>(values: readonly T[], value: T): T[] =>
  values.includes(value) ? values.filter((existing) => existing !== value) : [...values, value];
