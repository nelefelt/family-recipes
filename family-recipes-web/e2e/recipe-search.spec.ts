import { expect, test, type APIRequest, type Page } from "@playwright/test";
import type { components } from "../lib/api/generated/schema";
import { e2eApiUrl, testUsers } from "./support/test-users";

type CreateRecipeRequest = components["schemas"]["CreateRecipeRequest"];
type RecipeResponse = components["schemas"]["RecipeResponse"];

// Every run searches for its own word, so recipes from other tests and runs never show up.
const seedRecipes = async (playwright: { request: APIRequest }, word: string) => {
  const api = await playwright.request.newContext({ baseURL: e2eApiUrl, extraHTTPHeaders: testUsers.anna });
  const create = async (title: string, categories: CreateRecipeRequest["categories"]) => {
    const body: CreateRecipeRequest = {
      title: `${word} ${title}`,
      description: null,
      instructions: "Laga maten.",
      ingredients: [{ name: "Salt", amount: null, unit: null }],
      categories,
    };
    const response = await api.post("/api/recipes", { data: body });
    expect(response.ok()).toBe(true);
    return (await response.json()) as RecipeResponse;
  };

  const salmon = await create("ugnsbakad lax", ["Fish", "MainCourse"]);
  await create("räkpasta", ["Shellfish", "MainCourse"]);
  await create("kladdkaka", ["Dessert", "Baking"]);
  await api.dispose();
  return { salmon };
};

const recipeCards = (page: Page) => page.getByRole("main").getByRole("heading", { level: 3 });

test("searches, filters in the popover and comes back to the same list from a recipe", async ({ page, playwright }) => {
  const word = `Sökord${Date.now()}`;
  const { salmon } = await seedRecipes(playwright, word);

  await page.goto("/");
  await page.getByRole("searchbox", { name: "Sök recept" }).fill(word.toLowerCase());
  await expect(recipeCards(page)).toHaveCount(3);

  await page.getByRole("button", { name: "Filter" }).click();
  const popover = page.getByRole("dialog", { name: "Filter" });
  await popover.getByRole("button", { name: "Fisk", exact: true }).click();
  await expect(popover.getByText("1 recept")).toBeVisible();
  await page.keyboard.press("Escape");

  await expect(recipeCards(page)).toHaveText([salmon.title]);
  await expect(page).toHaveURL(/category=Fish/);

  await page.getByRole("link", { name: salmon.title }).click();
  const categories = page.getByRole("list", { name: "Kategorier" });
  await expect(categories.getByRole("listitem")).toHaveText(["Fisk", "Huvudrätt"]);

  await page.getByRole("link", { name: "Alla recept" }).click();
  await expect(page.getByRole("searchbox", { name: "Sök recept" })).toHaveValue(word.toLowerCase());
  await expect(recipeCards(page)).toHaveText([salmon.title]);
  await expect(page.getByRole("button", { name: "Filter, 1 valda" })).toBeVisible();
});

test.describe("on a small phone", () => {
  test.use({ viewport: { width: 320, height: 568 }, hasTouch: true });

  test("filters in a bottom sheet that fits the screen", async ({ page, playwright }) => {
    const word = `Sökord${Date.now()}`;
    await seedRecipes(playwright, word);

    await page.goto(`/?q=${word}`);
    await expect(recipeCards(page)).toHaveCount(3);

    await page.getByRole("button", { name: "Filter" }).click();
    const sheet = page.getByRole("dialog", { name: "Filter" });
    await sheet.getByRole("button", { name: "Skaldjur" }).click();
    await sheet.getByRole("button", { name: "Dessert" }).click();
    await expect(sheet.getByRole("button", { name: "Visa 0 recept" })).toBeVisible();
    await sheet.getByRole("button", { name: "Dessert" }).click();

    const box = await sheet.boundingBox();
    expect(box && box.y >= 0 && box.y + box.height <= 568).toBe(true);

    // The last chip sits below the fold of the sheet and must still be reachable.
    await sheet.getByRole("button", { name: "Dryck" }).scrollIntoViewIfNeeded();
    await expect(sheet.getByRole("button", { name: "Dryck" })).toBeInViewport();
    await expect(sheet.getByRole("button", { name: "Visa 1 recept" })).toBeInViewport();

    await sheet.getByRole("button", { name: "Visa 1 recept" }).click();
    await expect(recipeCards(page)).toHaveText([`${word} räkpasta`]);
    await expect(sheet).toBeHidden();

    await page.getByRole("button", { name: "Rensa alla" }).click();
    await expect(recipeCards(page)).toHaveCount(3);
  });

  test("goes to the whole list from a recipe opened by a link", async ({ page, playwright }) => {
    const { salmon } = await seedRecipes(playwright, `Sökord${Date.now()}`);

    await page.goto(`/recipes/${salmon.id}`);
    await page.getByRole("link", { name: "Alla recept" }).click();

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("searchbox", { name: "Sök recept" })).toHaveValue("");
  });
});
