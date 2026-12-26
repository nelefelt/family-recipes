import { expect, test, type Locator, type Page } from "@playwright/test";

// A real 2400 × 1600 JPEG, drawn in the browser so the test needs no fixture file. Larger than the
// 1600 px the app stores, so the test also proves that the photo was shrunk on the way.
const createPhoto = async (page: Page): Promise<Buffer> => {
  const dataUrl = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 2400;
    canvas.height = 1600;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#c2410c";
    context.fillRect(0, 0, 1200, 1600);
    context.fillStyle = "#344d3d";
    context.fillRect(1200, 0, 1200, 1600);
    return canvas.toDataURL("image/jpeg", 0.9);
  });

  return Buffer.from(dataUrl.split(",")[1], "base64");
};

// Waits until the image has really been downloaded and decoded, not just put in the page.
const expectLoadedImage = async (image: Locator, width: number) => {
  await expect(image).toBeVisible();
  await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBe(width);
};

test("adds a photo to a new recipe, shows it on the card and the recipe, and removes it", async ({ page }) => {
  const title = `E2E-bild ${Date.now()}`;

  await page.goto("/recipes/new");
  const photo = await createPhoto(page);

  await page.getByLabel("Titel", { exact: true }).fill(title);
  await page.getByLabel("Ingrediens 1", { exact: true }).fill("Pasta");
  await page.getByLabel("Steg 1", { exact: true }).fill("Koka pastan");
  await page.locator('input[type="file"]').setInputFiles({ name: "foto.jpg", mimeType: "image/jpeg", buffer: photo });

  // The preview is the browser's resized copy, so it is already 1600 px wide before anything is uploaded.
  await expectLoadedImage(page.getByRole("img", { name: "Den nya bilden" }), 1600);
  await page.getByRole("button", { name: "Spara", exact: true }).click();
  await expect(page.getByText("Receptet har skapats")).toBeVisible();

  // The card loads the stored WebP straight from Blob Storage through its signed link.
  const card = page.getByRole("link", { name: title });
  await expectLoadedImage(card.getByRole("img", { name: title }), 1600);

  await card.click();
  await expectLoadedImage(page.getByRole("img", { name: title }), 1600);

  // Removing only takes effect on save, and the recipe page then has no image.
  await page.goto(`${page.url()}/edit`);
  await page.getByRole("button", { name: "Ta bort bild" }).click();
  await page.getByRole("button", { name: "Spara", exact: true }).click();
  await expect(page.getByText("Receptet har uppdaterats")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await expect(page.getByRole("img", { name: title })).toHaveCount(0);
});
