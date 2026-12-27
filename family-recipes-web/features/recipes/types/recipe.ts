import type { components } from "@/lib/api/generated/schema";

export type CreateRecipeRequest = components["schemas"]["CreateRecipeRequest"];

export type UpdateRecipeRequest = components["schemas"]["UpdateRecipeRequest"];

export type RecipeResponse = components["schemas"]["RecipeResponse"];

export type RecipeImportResponse = components["schemas"]["RecipeImportResponse"];

// The schema also allows null, which means "no image" on a recipe. A stored image always has an origin.
export type RecipeImageOrigin = NonNullable<components["schemas"]["RecipeImageOrigin"]>;
