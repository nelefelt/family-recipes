import { describe, expect, it } from "vitest";
import { recipeCategories, recipeCategoryGroups, recipeCategoryLabels } from "@/features/recipes/categories";
import {
  countActiveFilters,
  emptyRecipeSearchCriteria,
  hasSearchOrFilters,
  listRecipeCreators,
  parseRecipeSearchParams,
  recipesInView,
  searchRecipes,
  toRecipeSearchParams,
  withKnownCreators,
  type RecipeSearchCriteria,
} from "@/features/recipes/search/recipe-search";
import type { RecipeResponse } from "@/features/recipes/types/recipe";

let nextId = 1;

const recipe = (
  title: string,
  options: {
    ingredients?: string[];
    categories?: RecipeResponse["categories"];
    by?: [number, string];
    createdAt?: string;
  } = {},
): RecipeResponse => {
  const id = nextId++;
  const [createdByUserId, createdByUserName] = options.by ?? [1, "Anna"];

  return {
    id,
    title,
    description: null,
    portions: null,
    instructions: "Gör så här.",
    createdByUserId,
    createdByUserName,
    createdAt: options.createdAt ?? `2026-12-${String(id).padStart(2, "0")}T12:00:00Z`,
    updatedAt: "2026-12-27T12:00:00Z",
    ingredients: (options.ingredients ?? []).map((name, index) => ({ id: index + 1, name, amount: null, unit: null })),
    categories: options.categories ?? [],
    imageUrl: null,
    imageOrigin: null,
    version: "AAAAAAAAB9E=",
  };
};

const criteria = (overrides: Partial<RecipeSearchCriteria>): RecipeSearchCriteria => ({
  ...emptyRecipeSearchCriteria,
  ...overrides,
});

const titles = (recipes: RecipeResponse[]) => recipes.map((found) => found.title);

describe("categories", () => {
  it("puts every category in exactly one group, in the order they are listed", () => {
    const grouped = recipeCategoryGroups.flatMap((group) => group.categories);

    expect(grouped).toEqual(recipeCategories);
    expect(new Set(grouped).size).toBe(Object.keys(recipeCategoryLabels).length);
  });
});

describe("searchRecipes text", () => {
  const salmon = recipe("Ugnsbakad laxfilé", { ingredients: ["Citron", "Dill"] });
  const gratin = recipe("Fiskgratäng", { ingredients: ["Lax", "Citron", "Grädde"] });
  const prawns = recipe("Räkpasta", { ingredients: ["Räkor", "Vitlök"] });
  const all = [salmon, gratin, prawns];

  it("returns everything, newest first, without text", () => {
    expect(titles(searchRecipes(all, criteria({ text: "   " })))).toEqual(["Räkpasta", "Fiskgratäng", "Ugnsbakad laxfilé"]);
  });

  it("matches part of a word in the title or an ingredient, whatever the case", () => {
    expect(titles(searchRecipes(all, criteria({ text: "LAX" })))).toEqual(["Ugnsbakad laxfilé", "Fiskgratäng"]);
    expect(titles(searchRecipes(all, criteria({ text: "vitl" })))).toEqual(["Räkpasta"]);
  });

  it("keeps å, ä and ö as letters of their own", () => {
    expect(titles(searchRecipes(all, criteria({ text: "räk" })))).toEqual(["Räkpasta"]);
    expect(searchRecipes(all, criteria({ text: "rak" }))).toEqual([]);
    expect(titles(searchRecipes(all, criteria({ text: "GRÄDDE" })))).toEqual(["Fiskgratäng"]);
  });

  it("matches the same letter whether it is stored composed or decomposed", () => {
    const decomposed = recipe("Laxfile\u0301");

    expect(searchRecipes([decomposed], criteria({ text: "laxfilé" }))).toEqual([decomposed]);
  });

  it("needs every word, in any field, and ignores extra spaces", () => {
    // Neither title holds both words, so newest first.
    expect(titles(searchRecipes(all, criteria({ text: "  lax   citron " })))).toEqual(["Fiskgratäng", "Ugnsbakad laxfilé"]);
    expect(searchRecipes(all, criteria({ text: "lax vitlök" }))).toEqual([]);
  });

  it("puts recipes whose title holds every word first, newest first within each group", () => {
    const older = recipe("Lax med citron", { createdAt: "2026-01-01T00:00:00Z" });
    const newer = recipe("Pasta", { ingredients: ["Lax", "Citron"], createdAt: "2026-06-01T00:00:00Z" });
    const newest = recipe("Citronlax i ugn", { createdAt: "2026-09-01T00:00:00Z" });

    expect(titles(searchRecipes([older, newer, newest], criteria({ text: "lax citron" })))).toEqual([
      "Citronlax i ugn",
      "Lax med citron",
      "Pasta",
    ]);
  });
});

describe("searchRecipes filters", () => {
  const fishSoup = recipe("Fisksoppa", { categories: ["Fish", "Shellfish", "MainCourse"], by: [2, "Erik"] });
  const prawnPasta = recipe("Räkpasta", { categories: ["Shellfish", "MainCourse"], by: [1, "Anna"] });
  const salmonStarter = recipe("Laxtartar", { categories: ["Fish", "Starter"], by: [1, "Anna"] });
  const brownie = recipe("Kladdkaka", { categories: ["Dessert", "Baking"], by: [3, "Maja"] });
  const plain = recipe("Okategoriserad", { by: [1, "Anna"] });
  const all = [fishSoup, prawnPasta, salmonStarter, brownie, plain];

  it("widens within a group", () => {
    expect(titles(searchRecipes(all, criteria({ categories: ["Fish", "Shellfish"] })))).toEqual([
      "Laxtartar",
      "Räkpasta",
      "Fisksoppa",
    ]);
  });

  it("narrows across groups, family members and text", () => {
    expect(titles(searchRecipes(all, criteria({ categories: ["Fish", "MainCourse"] })))).toEqual(["Fisksoppa"]);
    expect(titles(searchRecipes(all, criteria({ categories: ["Shellfish"], createdBy: [1] })))).toEqual(["Räkpasta"]);
    expect(titles(searchRecipes(all, criteria({ categories: ["Fish"], text: "tartar" })))).toEqual(["Laxtartar"]);
  });

  it("widens within family members", () => {
    expect(titles(searchRecipes(all, criteria({ createdBy: [2, 3] })))).toEqual(["Kladdkaka", "Fisksoppa"]);
  });

  it("leaves out recipes without categories once a category is chosen, but finds them by text", () => {
    expect(searchRecipes(all, criteria({ categories: ["Vegetarian"] }))).toEqual([]);
    expect(titles(searchRecipes(all, criteria({ text: "okategori" })))).toEqual(["Okategoriserad"]);
  });
});

describe("listRecipeCreators", () => {
  it("lists each family member with a recipe once, in Swedish order", () => {
    const recipes = [
      recipe("A", { by: [4, "Östen"] }),
      recipe("B", { by: [5, "Åsa"] }),
      recipe("C", { by: [6, "Ärla"] }),
      recipe("D", { by: [1, "anna"] }),
      recipe("E", { by: [4, "Östen"] }),
      recipe("F", { by: [7, "Zelda"] }),
    ];

    expect(listRecipeCreators(recipes).map((creator) => creator.name)).toEqual(["anna", "Zelda", "Åsa", "Ärla", "Östen"]);
  });

  it("keeps two family members with the same name apart", () => {
    const recipes = [recipe("A", { by: [2, "Anna"] }), recipe("B", { by: [1, "Anna"] })];

    expect(listRecipeCreators(recipes)).toEqual([
      { id: 1, name: "Anna" },
      { id: 2, name: "Anna" },
    ]);
  });
});

describe("URL parameters", () => {
  it("reads search text, categories and family members", () => {
    const params = new URLSearchParams("q=lax citron&category=MainCourse&category=Fish&createdBy=3&createdBy=12");

    expect(parseRecipeSearchParams(params)).toEqual({
      view: "recipes",
      text: "lax citron",
      categories: ["Fish", "MainCourse"],
      createdBy: [3, 12],
    });
  });

  it("leaves out unknown and malformed values instead of failing", () => {
    const params = new URLSearchParams(
      "category=Lunch&category=fish&category=&category=Fish&category=Fish&createdBy=0&createdBy=-1&createdBy=abc&createdBy=2.5&createdBy=99999999999&createdBy=7&createdBy=7&sort=new",
    );

    expect(parseRecipeSearchParams(params)).toEqual({
      view: "recipes",
      text: "",
      categories: ["Fish"],
      createdBy: [7],
    });
    expect(parseRecipeSearchParams(new URLSearchParams("view=xyz")).view).toBe("recipes");
    expect(parseRecipeSearchParams(new URLSearchParams(""))).toEqual(emptyRecipeSearchCriteria);
  });

  it("writes the same criteria back, and nothing for an empty search", () => {
    const written = criteria({ text: "lax", categories: ["MainCourse", "Fish"], createdBy: [3] });

    expect(toRecipeSearchParams(written).toString()).toBe("q=lax&category=Fish&category=MainCourse&createdBy=3");
    expect(parseRecipeSearchParams(toRecipeSearchParams(written))).toEqual({ ...written, categories: ["Fish", "MainCourse"] });
    expect(toRecipeSearchParams(criteria({ text: "  " })).toString()).toBe("");
  });

  it("writes the Favoriter view first and leaves the default list of all recipes out", () => {
    const written = criteria({ view: "favorites", text: "lax" });

    expect(toRecipeSearchParams(written).toString()).toBe("view=favorites&q=lax");
    expect(parseRecipeSearchParams(toRecipeSearchParams(written))).toEqual(written);
    expect(toRecipeSearchParams(criteria({ view: "recipes" })).toString()).toBe("");
  });

  it("drops family members who have no recipes", () => {
    const creators = [{ id: 1, name: "Anna" }];

    expect(withKnownCreators(criteria({ createdBy: [1, 42] }), creators).createdBy).toEqual([1]);
  });
});

describe("views", () => {
  it("starts the Favoriter view from the favourites only, in the order of the recipes", () => {
    const salmon = recipe("Lax");
    const cake = recipe("Kladdkaka");
    const soup = recipe("Soppa");

    expect(recipesInView([salmon, cake, soup], "favorites", [soup.id, salmon.id])).toEqual([salmon, soup]);
    expect(recipesInView([salmon, cake, soup], "recipes", [soup.id])).toEqual([salmon, cake, soup]);
  });

  it("leaves out favourite ids whose recipe is gone", () => {
    const salmon = recipe("Lax");

    expect(recipesInView([salmon], "favorites", [salmon.id, 9999])).toEqual([salmon]);
  });

  it("searches and filters within the view", () => {
    const salmon = recipe("Ugnsbakad lax", { categories: ["Fish"] });
    const salmonSoup = recipe("Laxsoppa", { categories: ["Fish"] });
    const cake = recipe("Kladdkaka", { categories: ["Dessert"] });
    const favorites = recipesInView([salmon, salmonSoup, cake], "favorites", [salmonSoup.id, cake.id]);

    expect(searchRecipes(favorites, criteria({ view: "favorites", text: "lax" }))).toEqual([salmonSoup]);
    expect(hasSearchOrFilters(criteria({ view: "favorites" }))).toBe(false);
  });
});

describe("counting", () => {
  it("counts chosen filters but not the text", () => {
    expect(countActiveFilters(criteria({ text: "lax", categories: ["Fish", "Dessert"], createdBy: [1] }))).toBe(3);
    expect(hasSearchOrFilters(criteria({ text: "  " }))).toBe(false);
    expect(hasSearchOrFilters(criteria({ text: "lax" }))).toBe(true);
    expect(hasSearchOrFilters(criteria({ createdBy: [1] }))).toBe(true);
  });
});
