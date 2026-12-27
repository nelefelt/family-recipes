import { screen, waitFor } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiBaseUrl } from "@/features/auth/lib/auth-config";
import { CreateRecipeForm } from "@/features/recipes/components/create-recipe-form";
import { EditRecipeForm } from "@/features/recipes/components/edit-recipe-form";
import type { RecipeResponse } from "@/features/recipes/types/recipe";
import { renderWithProviders } from "@/test/render-with-providers";
import { server } from "@/test/server";

const { routerReplace, toastSuccess } = vi.hoisted(() => ({ routerReplace: vi.fn(), toastSuccess: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: routerReplace }),
}));

vi.mock("sonner", () => ({ toast: { success: toastSuccess } }));

// jsdom cannot decode or draw images. The resize itself is covered by the Playwright test.
vi.mock("@/features/recipes/lib/prepare-recipe-image", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/recipes/lib/prepare-recipe-image")>()),
  prepareRecipeImage: async () => new Blob(["resized"], { type: "image/jpeg" }),
}));

const recipeId = 7;
const recipesUrl = `${apiBaseUrl}/api/recipes`;
const recipeUrl = `${recipesUrl}/${recipeId}`;
const imageUrl = `${recipeUrl}/image`;
const currentUser = { id: 1, name: "Test" };

const savedRecipe: RecipeResponse = {
  id: recipeId,
  title: "Lasagne",
  description: null,
  portions: null,
  instructions: "Koka pastan",
  createdByUserId: currentUser.id,
  createdByUserName: currentUser.name,
  createdAt: "2026-01-01T12:00:00Z",
  updatedAt: "2026-01-01T12:00:00Z",
  ingredients: [{ id: 1, name: "Pasta", amount: null, unit: null }],
  categories: [],
  imageUrl: null,
  imageOrigin: null,
  version: "AAAAAAAAB9E=",
};

const afterTextSave: RecipeResponse = { ...savedRecipe, version: "AAAAAAAAB9I=" };
const withImage: RecipeResponse = {
  ...afterTextSave,
  imageUrl: "https://storage.test/recipe-images/recipes/7/a.webp?sig=x",
  version: "AAAAAAAAB9M=",
};

const photo = new File(["photo"], "photo.jpg", { type: "image/jpeg" });

const chooseImage = async (user: UserEvent, container: HTMLElement) => {
  const input = container.querySelector<HTMLInputElement>('input[type="file"]');
  if (input === null) throw new Error("No file input.");
  await user.upload(input, photo);
};

const fillNewRecipe = async (user: UserEvent) => {
  await user.type(screen.getByLabelText("Titel"), "Lasagne");
  await user.type(screen.getByLabelText("Ingrediens 1"), "Pasta");
  await user.type(screen.getByLabelText("Steg 1"), "Koka pastan");
};

describe("recipe images", () => {
  beforeEach(() => {
    routerReplace.mockClear();
    toastSuccess.mockClear();
    URL.createObjectURL = vi.fn(() => "blob:preview");
    URL.revokeObjectURL = vi.fn();
  });

  it("saves a new recipe first, then its image with the version the save returned", async () => {
    const calls: string[] = [];
    let sentVersion: string | null = null;
    let sentContentType: string | null = null;
    server.use(
      http.post(recipesUrl, () => {
        calls.push("create");
        return HttpResponse.json(afterTextSave, { status: 201 });
      }),
      http.put(imageUrl, ({ request }) => {
        calls.push("image");
        sentVersion = request.headers.get("Recipe-Version");
        // jsdom cannot parse the multipart body here. The API integration tests cover its content.
        sentContentType = request.headers.get("Content-Type");
        return HttpResponse.json(withImage);
      }),
    );
    const { user, container } = renderWithProviders(<CreateRecipeForm />);

    await fillNewRecipe(user);
    await chooseImage(user, container);
    expect(await screen.findByRole("img", { name: "Den nya bilden" })).toHaveAttribute("src", "blob:preview");
    expect(screen.getByText("Bilden sparas tillsammans med receptet.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Spara" }));

    await waitFor(() => expect(routerReplace).toHaveBeenCalledWith("/"));
    expect(calls).toEqual(["create", "image"]);
    expect(sentVersion).toBe(afterTextSave.version);
    expect(sentContentType).toMatch(/^multipart\/form-data; boundary=/);
  });

  it("keeps a saved recipe locked when its image fails, and saves the image on retry", async () => {
    let imageAttempts = 0;
    let createCount = 0;
    server.use(
      http.post(recipesUrl, () => {
        createCount += 1;
        return HttpResponse.json(afterTextSave, { status: 201 });
      }),
      http.put(imageUrl, () => {
        imageAttempts += 1;
        return imageAttempts === 1 ? new HttpResponse(null, { status: 503 }) : HttpResponse.json(withImage);
      }),
    );
    const { user, container } = renderWithProviders(<CreateRecipeForm />);

    await fillNewRecipe(user);
    await chooseImage(user, container);
    await user.click(screen.getByRole("button", { name: "Spara" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Receptet är sparat, men bilden kunde inte sparas.");
    expect(screen.getByLabelText("Titel")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Spara" })).toBeDisabled();
    expect(routerReplace).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Försök igen med bilden" }));

    await waitFor(() => expect(routerReplace).toHaveBeenCalledWith("/"));
    expect(imageAttempts).toBe(2);
    // The retry sends only the image. The recipe is not created twice.
    expect(createCount).toBe(1);
  });

  it("lets the user skip a failed image and says the recipe was saved without it", async () => {
    server.use(
      http.post(recipesUrl, () => HttpResponse.json(afterTextSave, { status: 201 })),
      http.put(imageUrl, () => HttpResponse.json({ title: "Invalid recipe image" }, { status: 400 })),
    );
    const { user, container } = renderWithProviders(<CreateRecipeForm />);

    await fillNewRecipe(user);
    await chooseImage(user, container);
    await user.click(screen.getByRole("button", { name: "Spara" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Filen kunde inte användas som bild.");
    // The same file would fail again, so there is nothing to retry.
    expect(screen.queryByRole("button", { name: "Försök igen med bilden" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Hoppa över" }));

    expect(routerReplace).toHaveBeenCalledWith("/");
    expect(toastSuccess).toHaveBeenCalledWith("Receptet har skapats", {
      description: '"Lasagne" sparades utan bild.',
    });
  });

  it("removes the saved image on save, after the text, with the new version", async () => {
    const stored: RecipeResponse = { ...withImage, version: savedRecipe.version };
    let removedWithVersion: string | null = null;
    server.use(
      http.put(`${apiBaseUrl}/api/users/me`, () => HttpResponse.json(currentUser)),
      http.get(recipeUrl, () => HttpResponse.json(stored)),
      http.put(recipeUrl, () => HttpResponse.json({ ...stored, version: afterTextSave.version })),
      http.delete(imageUrl, ({ request }) => {
        removedWithVersion = request.headers.get("Recipe-Version");
        return HttpResponse.json({ ...afterTextSave, imageUrl: null });
      }),
    );
    const { user } = renderWithProviders(<EditRecipeForm recipeId={recipeId} />);

    expect(await screen.findByRole("img", { name: "Receptets bild" })).toHaveAttribute("src", stored.imageUrl);
    await user.click(screen.getByRole("button", { name: "Ta bort bild" }));
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByText("Bilden tas bort när du sparar.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Spara" }));

    await waitFor(() => expect(routerReplace).toHaveBeenCalledWith(`/recipes/${recipeId}`));
    expect(removedWithVersion).toBe(afterTextSave.version);
  });

  it("brings the saved image back with undo, so save leaves the image alone", async () => {
    const stored: RecipeResponse = { ...withImage, version: savedRecipe.version };
    let imageRequests = 0;
    server.use(
      http.put(`${apiBaseUrl}/api/users/me`, () => HttpResponse.json(currentUser)),
      http.get(recipeUrl, () => HttpResponse.json(stored)),
      http.put(recipeUrl, () => HttpResponse.json(stored)),
      http.all(imageUrl, () => {
        imageRequests += 1;
        return HttpResponse.json(stored);
      }),
    );
    const { user } = renderWithProviders(<EditRecipeForm recipeId={recipeId} />);

    await screen.findByRole("img", { name: "Receptets bild" });
    await user.click(screen.getByRole("button", { name: "Ta bort bild" }));
    await user.click(screen.getByRole("button", { name: "Ångra" }));

    expect(screen.getByRole("img", { name: "Receptets bild" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ångra" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Spara" }));

    await waitFor(() => expect(routerReplace).toHaveBeenCalledWith(`/recipes/${recipeId}`));
    expect(imageRequests).toBe(0);
  });

  it("shows a readable error when the browser cannot read the chosen file", async () => {
    const prepare = await import("@/features/recipes/lib/prepare-recipe-image");
    const spy = vi.spyOn(prepare, "prepareRecipeImage").mockRejectedValueOnce(new prepare.RecipeImageReadError());
    const { user, container } = renderWithProviders(<CreateRecipeForm />);

    await chooseImage(user, container);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Bilden kunde inte läsas. Välj en JPEG-, PNG- eller WebP-bild.",
    );
    expect(screen.getByRole("button", { name: /Lägg till bild/ })).toBeEnabled();
    spy.mockRestore();
  });
});
