import { expect, test } from "@playwright/test";

// The name comes from the API, which read it from the test headers and stored it in the database.
test("shows the signed-in user on the start page", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1, name: "Recept" })).toBeVisible();
  await page.getByRole("button", { name: "Konto" }).click();
  await expect(page.getByRole("menu").getByText(/^Anna/)).toBeVisible();
});
