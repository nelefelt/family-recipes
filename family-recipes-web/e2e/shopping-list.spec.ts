import { expect, test } from "@playwright/test";

// The shopping list: every ingredient checked, uncheck what is at home, copy the rest. Nothing is stored.

const ingredients = [
  "500 g köttfärs",
  "2 st gula lökar",
  "2 st vitlöksklyftor",
  "1 burk krossade tomater",
  "2 msk tomatpuré",
  "2 dl grädde",
  "1 tsk oregano",
  "1 st buljongtärning",
  "400 g spaghetti",
  "1 dl riven parmesan",
  "Salt",
  "Svartpeppar",
];

test("copies the checked ingredients for the chosen portions, with the buttons in view on a phone", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const title = `E2E-köttfärssås ${Date.now()}`;

  await page.goto("/recipes/new");
  await page.getByLabel("Titel", { exact: true }).fill(title);
  await page.getByLabel("Räcker till", { exact: true }).fill("4");
  for (const [index, ingredient] of ingredients.entries()) {
    const field = page.getByLabel(`Ingrediens ${index + 1}`, { exact: true });
    await field.fill(ingredient);
    if (index < ingredients.length - 1) await field.press("Enter");
  }
  await page.getByLabel("Steg 1", { exact: true }).fill("Fräs och koka");
  await page.getByRole("button", { name: "Spara", exact: true }).click();
  await expect(page.getByText("Receptet har skapats")).toBeVisible();
  await page.getByRole("link", { name: title }).click();
  await page.setViewportSize({ width: 390, height: 664 });

  await page.getByRole("group", { name: "Portioner" }).getByRole("button", { name: "Fler portioner" }).click();
  await page.getByRole("group", { name: "Portioner" }).getByRole("button", { name: "Fler portioner" }).click();
  await page.screenshot({ path: "test-results/shopping-list/recipe-page.png" });

  await page.getByRole("button", { name: "Inköpslista" }).click();
  const dialog = page.getByRole("dialog", { name: "Inköpslista" });
  await expect(dialog).toContainText("6 portioner");
  await expect(dialog.getByRole("checkbox")).toHaveCount(ingredients.length);

  // A long list scrolls under the buttons, which stay in view.
  const copy = dialog.getByRole("button", { name: "Kopiera inköpslista" });
  await expect(copy).toBeInViewport();
  await page.screenshot({ path: "test-results/shopping-list/sheet.png" });

  // A tap on the text unchecks the row.
  await dialog.getByText("Salt", { exact: true }).click();
  await dialog.getByText("Svartpeppar", { exact: true }).click();
  await expect(dialog.getByRole("checkbox", { name: "Salt" })).not.toBeChecked();
  await expect(copy).toBeInViewport();
  await page.screenshot({ path: "test-results/shopping-list/sheet-unchecked.png" });

  await copy.click();
  await expect(dialog.getByRole("button", { name: "Kopierat" })).toBeVisible();
  await expect(dialog.getByText("Inköpslistan är kopierad.", { exact: true })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  // The system clipboard may turn the line breaks into CRLF, as on Windows.
  expect(copied.split(/\r?\n/)).toEqual([
    "750 g köttfärs",
    "3 st gula lökar",
    "3 st vitlöksklyftor",
    "1,5 burk krossade tomater",
    "3 msk tomatpuré",
    "3 dl grädde",
    "1,5 tsk oregano",
    "1,5 st buljongtärning",
    "600 g spaghetti",
    "1,5 dl riven parmesan",
  ]);
  await page.screenshot({ path: "test-results/shopping-list/copied.png" });
});
