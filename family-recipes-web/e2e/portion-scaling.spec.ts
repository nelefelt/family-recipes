import { expect, test, type Page } from "@playwright/test";

// Portions and scaling (ADR 0009): the chosen portions live in the URL and only change what the page shows.

const createRecipeWithPortions = async (page: Page, title: string) => {
  await page.goto("/recipes/new");
  await page.getByLabel("Titel", { exact: true }).fill(title);
  await page.getByLabel("Räcker till", { exact: true }).fill("4");
  await page.getByLabel("Ingrediens 1", { exact: true }).fill("500 g köttfärs");
  await page.getByLabel("Steg 1", { exact: true }).fill("Rulla och stek");
  await page.getByRole("button", { name: "Spara", exact: true }).click();
  await expect(page.getByText("Receptet har skapats")).toBeVisible();
  await page.getByRole("link", { name: title }).click();
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
};

test("scales the ingredients, keeps the choice over a reload and never changes the saved recipe", async ({ page }) => {
  const title = `E2E-köttbullar ${Date.now()}`;
  await createRecipeWithPortions(page, title);

  const portions = page.getByRole("group", { name: "Portioner" });
  await expect(portions).toContainText("4 portioner");
  await expect(page.getByText("500 g köttfärs", { exact: true })).toBeVisible();

  await portions.getByRole("button", { name: "Fler portioner" }).click();
  await portions.getByRole("button", { name: "Fler portioner" }).click();
  await expect(page.getByText("750 g köttfärs", { exact: true })).toBeVisible();
  await expect(page.getByText("Omräknat från 4", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\?portions=6$/);

  // A phone that slept mid-cooking may reload the page: the choice is still there.
  await page.reload();
  await expect(page.getByText("750 g köttfärs", { exact: true })).toBeVisible();

  // The form always holds the recipe as written.
  await page.getByRole("link", { name: "Redigera" }).click();
  await expect(page.getByLabel("Räcker till", { exact: true })).toHaveValue("4");
  await expect(page.getByLabel("Ingrediens 1", { exact: true })).toHaveValue("500 g köttfärs");
  await page.goBack();

  await expect(page.getByText("750 g köttfärs", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Återställ" }).click();
  await expect(page.getByText("500 g köttfärs", { exact: true })).toBeVisible();
  await expect(page.getByText("Omräknat från 4", { exact: true })).toBeHidden();
  await expect(page).not.toHaveURL(/portions=/);
});

test("fits the picker and its 44px buttons on a 320px wide phone", async ({ page }) => {
  await createRecipeWithPortions(page, `E2E-smal skärm ${Date.now()}`);
  await page.setViewportSize({ width: 320, height: 640 });

  for (const name of ["Färre portioner", "Fler portioner"]) {
    const box = await page.getByRole("button", { name }).boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(box!.x + box!.width).toBeLessThanOrEqual(320);
  }
});
