import { expect, test, type Locator } from "@playwright/test";

// The E2E host answers with a fixed 1536 × 1024 image instead of OpenAI (E2ERecipeImageGenerator), so this
// costs nothing. The rest is real: the API's WebP step, the upload on save and Blob Storage.

const expectLoadedImage = async (image: Locator, width: number) => {
  await expect(image).toBeVisible();
  await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBe(width);
};

test("creates an AI image for a new recipe, labels it on the recipe page only, and drops the label for a photo", async ({
  page,
}) => {
  const title = `E2E-AI-bild ${Date.now()}`;

  await page.goto("/recipes/new");
  await page.getByRole("button", { name: "Skapa bild med AI" }).click();
  await expect(page.getByText("Fyll i titel och ingredienser först.")).toBeVisible();

  await page.getByLabel("Titel", { exact: true }).fill(title);
  await page.getByLabel("Ingrediens 1", { exact: true }).fill("1 kg högrev");
  await page.getByRole("button", { name: "Skapa bild med AI" }).click();

  // The form stays usable while the image is made.
  await expect(page.getByRole("status")).toHaveText("Skapar en bild av rätten …");
  await page.getByLabel("Steg 1", { exact: true }).fill("Bryn köttet");

  await expectLoadedImage(page.getByRole("img", { name: "Den nya bilden" }), 1536);
  await expect(page.getByText("AI-genererad")).toBeVisible();
  await page.getByRole("button", { name: "Spara", exact: true }).click();
  await expect(page.getByText("Receptet har skapats")).toBeVisible();

  // The card has the image but no label.
  const card = page.getByRole("link", { name: title });
  await expectLoadedImage(card.getByRole("img", { name: title }), 1536);
  await expect(card.getByText("AI-genererad")).toHaveCount(0);

  await card.click();
  await expectLoadedImage(page.getByRole("img", { name: title }), 1536);
  await expect(page.getByText("AI-genererad")).toBeVisible();

  // A photo in its place removes the label.
  await page.goto(`${page.url()}/edit`);
  await page.locator('input[type="file"]').setInputFiles({
    name: "foto.png",
    mimeType: "image/png",
    buffer: await createPhoto(page),
  });
  await expect(page.getByText("AI-genererad")).toHaveCount(0);
  await page.getByRole("button", { name: "Spara", exact: true }).click();
  await expect(page.getByText("Receptet har uppdaterats")).toBeVisible();
  await expectLoadedImage(page.getByRole("img", { name: title }), 800);
  await expect(page.getByText("AI-genererad")).toHaveCount(0);
});

test("Avbryt stops the generation and leaves the field empty", async ({ page }) => {
  await page.goto("/recipes/new");
  await page.getByLabel("Titel", { exact: true }).fill(`E2E-avbryt ${Date.now()}`);
  await page.getByLabel("Ingrediens 1", { exact: true }).fill("Pasta");
  await page.getByRole("button", { name: "Skapa bild med AI" }).click();

  await page.getByRole("button", { name: "Avbryt" }).click();

  await expect(page.getByRole("button", { name: "Skapa bild med AI" })).toBeEnabled();
  // Longer than the fake generator takes, so a late answer would have arrived by now.
  await page.waitForTimeout(1000);
  await expect(page.getByRole("img", { name: "Den nya bilden" })).toHaveCount(0);
});

const createPhoto = async (page: import("@playwright/test").Page): Promise<Buffer> => {
  const dataUrl = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 800;
    canvas.height = 600;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#344d3d";
    context.fillRect(0, 0, 800, 600);
    return canvas.toDataURL("image/png");
  });

  return Buffer.from(dataUrl.split(",")[1], "base64");
};
