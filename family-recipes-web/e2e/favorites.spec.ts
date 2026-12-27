import { expect, test, type APIRequest, type Page } from "@playwright/test";
import type { components } from "../lib/api/generated/schema";
import { e2eApiUrl, testUsers } from "./support/test-users";

type CreateRecipeRequest = components["schemas"]["CreateRecipeRequest"];
type RecipeResponse = components["schemas"]["RecipeResponse"];

// Every run searches for its own word, so favourites from other tests and runs never show up.
const seedRecipes = async (playwright: { request: APIRequest }, word: string) => {
  const api = await playwright.request.newContext({ baseURL: e2eApiUrl, extraHTTPHeaders: testUsers.anna });
  const create = async (title: string) => {
    const body: CreateRecipeRequest = {
      title: `${word} ${title}`,
      description: null,
      instructions: "Laga maten.",
      ingredients: [{ name: "Salt", amount: null, unit: null }],
      categories: [],
    };
    const response = await api.post("/api/recipes", { data: body });
    expect(response.ok()).toBe(true);
    return (await response.json()) as RecipeResponse;
  };

  const salmon = await create("ugnsbakad lax");
  const cake = await create("kladdkaka");
  await api.dispose();
  return { salmon, cake };
};

const recipeCards = (page: Page) => page.getByRole("main").getByRole("heading", { level: 3 });

test("marks a favourite, finds it under Favoriter after a reload, and undoes a removal", async ({
  page,
  playwright,
}) => {
  const word = `Favorit${Date.now()}`;
  const { salmon, cake } = await seedRecipes(playwright, word);

  await page.goto(`/?q=${word.toLowerCase()}`);
  await expect(recipeCards(page)).toHaveCount(2);

  const salmonHeart = page.getByRole("button", { name: `Favorit: ${salmon.title}` });
  await salmonHeart.click();
  await expect(salmonHeart).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(new RegExp(`\\?q=${word.toLowerCase()}$`));

  await page.getByRole("button", { name: "Favoriter" }).click();
  await expect(recipeCards(page)).toHaveText([salmon.title]);
  await expect(page).toHaveURL(/view=favorites/);

  await page.getByRole("link", { name: salmon.title }).click();
  await expect(page.getByRole("button", { name: "Favorit", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("link", { name: "Favoriter" }).click();
  await expect(recipeCards(page)).toHaveText([salmon.title]);

  // Kept by the API, not the browser: still there after a reload.
  await page.reload();
  await expect(recipeCards(page)).toHaveText([salmon.title]);

  await page.getByRole("button", { name: `Favorit: ${salmon.title}` }).click();
  await expect(page.getByRole("link", { name: salmon.title })).toHaveCount(0);
  // "än" or "matchar", depending on favourites left from other runs. Focus moves there from the removed card.
  await expect(page.getByRole("heading", { name: /^Inga favoriter/ })).toBeFocused();
  await page.getByRole("button", { name: "Ångra" }).click();
  await expect(recipeCards(page)).toHaveText([salmon.title]);

  // Exact: the "Visa alla recept" button in the empty state can still be on its way out after Ångra.
  await page.getByRole("button", { name: "Recept", exact: true }).click();
  await expect(recipeCards(page)).toHaveText([cake.title, salmon.title]);
  await expect(page.getByRole("button", { name: `Favorit: ${cake.title}` })).toHaveAttribute("aria-pressed", "false");
});
