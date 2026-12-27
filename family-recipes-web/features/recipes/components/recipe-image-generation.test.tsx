import { screen, waitFor } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiBaseUrl } from "@/features/auth/lib/auth-config";
import { CreateRecipeForm } from "@/features/recipes/components/create-recipe-form";
import { EditRecipeForm } from "@/features/recipes/components/edit-recipe-form";
import type { GenerateRecipeImageRequest } from "@/features/recipes/api/generate-recipe-image";
import type { RecipeResponse } from "@/features/recipes/types/recipe";
import { renderWithProviders } from "@/test/render-with-providers";
import { server } from "@/test/server";

const { routerReplace, prepareRecipeImage } = vi.hoisted(() => ({
  routerReplace: vi.fn(),
  prepareRecipeImage: vi.fn(async () => new Blob(["resized"], { type: "image/jpeg" })),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: routerReplace }),
}));

vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));

vi.mock("@/features/recipes/lib/prepare-recipe-image", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/recipes/lib/prepare-recipe-image")>()),
  prepareRecipeImage,
}));

const recipeId = 7;
const recipesUrl = `${apiBaseUrl}/api/recipes`;
const recipeUrl = `${recipesUrl}/${recipeId}`;
const imageUrl = `${recipeUrl}/image`;
const generateUrl = `${apiBaseUrl}/api/recipe-images/generate`;
const currentUser = { id: 1, name: "Test" };

const savedRecipe: RecipeResponse = {
  id: recipeId,
  title: "Kalops",
  description: null,
  portions: null,
  instructions: "Bryn köttet",
  createdByUserId: currentUser.id,
  createdByUserName: currentUser.name,
  createdAt: "2026-01-01T12:00:00Z",
  updatedAt: "2026-01-01T12:00:00Z",
  ingredients: [{ id: 1, name: "Högrev", amount: 1, unit: "kg" }],
  categories: [],
  imageUrl: null,
  imageOrigin: null,
  version: "AAAAAAAAB9E=",
};

const withAiImage: RecipeResponse = {
  ...savedRecipe,
  imageUrl: "https://storage.test/recipe-images/recipes/7/ai.webp?sig=x",
  imageOrigin: "AiGenerated",
};

const withPhoto: RecipeResponse = {
  ...savedRecipe,
  imageUrl: "https://storage.test/recipe-images/recipes/7/photo.webp?sig=x",
  imageOrigin: "Photo",
};

const generatedImage = () =>
  new HttpResponse(new Blob(["webp"], { type: "image/webp" }), { headers: { "Content-Type": "image/webp" } });

// Holds the generation until the test lets it go, and remembers whether the browser gave up on it.
const holdGeneration = () => {
  let release: () => void = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  const state = { aborted: false, requests: 0, release };
  server.use(
    http.post(generateUrl, async ({ request }) => {
      state.requests += 1;
      request.signal.addEventListener("abort", () => (state.aborted = true));
      await released;
      return generatedImage();
    }),
  );
  return state;
};

const renderEdit = (stored: RecipeResponse, onImage: () => void = () => {}) => {
  server.use(
    http.put(`${apiBaseUrl}/api/users/me`, () => HttpResponse.json(currentUser)),
    http.get(recipeUrl, () => HttpResponse.json(stored)),
    http.put(recipeUrl, () => HttpResponse.json({ ...stored, version: "AAAAAAAAB9I=" })),
    http.all(imageUrl, () => {
      onImage();
      return HttpResponse.json(stored);
    }),
  );
  return renderWithProviders(<EditRecipeForm recipeId={recipeId} />);
};

const fillNewRecipe = async (user: UserEvent) => {
  await user.type(screen.getByLabelText("Titel"), "Kalops");
  await user.type(screen.getByLabelText("Ingrediens 1"), "1 kg högrev");
  await user.type(screen.getByLabelText("Steg 1"), "Bryn köttet");
};

describe("AI-generated recipe images", () => {
  let appended: [string, unknown][];

  beforeEach(() => {
    routerReplace.mockClear();
    prepareRecipeImage.mockClear();
    URL.createObjectURL = vi.fn(() => "blob:preview");
    URL.revokeObjectURL = vi.fn();
    // jsdom cannot parse a multipart body in the handler, so the form fields are read as they are added.
    appended = [];
    const append = FormData.prototype.append;
    vi.spyOn(FormData.prototype, "append").mockImplementation(function (this: FormData, ...args: unknown[]) {
      appended.push([args[0] as string, args[1]]);
      return (append as (...a: unknown[]) => void).apply(this, args);
    });
  });

  afterEach(() => vi.restoreAllMocks());

  it("asks for a title and an ingredient first, without sending anything", async () => {
    let requests = 0;
    server.use(
      http.post(generateUrl, () => {
        requests += 1;
        return generatedImage();
      }),
    );
    const { user } = renderWithProviders(<CreateRecipeForm />);

    await user.click(screen.getByRole("button", { name: "Skapa bild med AI" }));

    expect(screen.getByRole("alert")).toHaveTextContent("Fyll i titel och ingredienser först.");
    expect(requests).toBe(0);
  });

  it("makes the image from the form as it is, and saves it as AI-generated without shrinking it again", async () => {
    let sent: GenerateRecipeImageRequest | null = null;
    const calls: string[] = [];
    server.use(
      http.post(generateUrl, async ({ request }) => {
        sent = (await request.json()) as GenerateRecipeImageRequest;
        return generatedImage();
      }),
      http.post(recipesUrl, () => {
        calls.push("create");
        return HttpResponse.json(savedRecipe, { status: 201 });
      }),
      http.put(imageUrl, () => {
        calls.push("image");
        return HttpResponse.json(withAiImage);
      }),
    );
    const { user } = renderWithProviders(<CreateRecipeForm />);

    await fillNewRecipe(user);
    await user.click(screen.getByRole("button", { name: "Skapa bild med AI" }));

    expect(await screen.findByRole("img", { name: "Den nya bilden" })).toHaveAttribute("src", "blob:preview");
    expect(screen.getByText("AI-genererad")).toBeInTheDocument();
    expect(sent).toEqual({
      title: "Kalops",
      ingredients: [{ name: "högrev", amount: 1, unit: "kg" }],
      instructions: "Bryn köttet",
    });

    await user.click(screen.getByRole("button", { name: "Spara" }));

    await waitFor(() => expect(routerReplace).toHaveBeenCalledWith("/"));
    expect(calls).toEqual(["create", "image"]);
    expect(appended).toContainEqual(["origin", "AiGenerated"]);
    expect(prepareRecipeImage).not.toHaveBeenCalled();
  });

  it("lets the user keep writing while the image is made", async () => {
    const generation = holdGeneration();
    const { user } = renderWithProviders(<CreateRecipeForm />);

    await fillNewRecipe(user);
    await user.click(screen.getByRole("button", { name: "Skapa bild med AI" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Skapar en bild av rätten …");
    expect(screen.getByText(/Du kan fortsätta skriva/)).toBeInTheDocument();
    await user.type(screen.getByLabelText("Titel"), " med lagerblad");
    expect(screen.getByLabelText("Titel")).toHaveValue("Kalops med lagerblad");

    generation.release();
    expect(await screen.findByRole("img", { name: "Den nya bilden" })).toBeInTheDocument();
  });

  it("stops the request on Avbryt, and a late answer never shows up", async () => {
    const generation = holdGeneration();
    const { user } = renderWithProviders(<CreateRecipeForm />);

    await fillNewRecipe(user);
    await user.click(screen.getByRole("button", { name: "Skapa bild med AI" }));
    await user.click(await screen.findByRole("button", { name: "Avbryt" }));

    await waitFor(() => expect(generation.aborted).toBe(true));
    generation.release();
    await delay(20);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Skapa bild med AI" })).toBeEnabled();
  });

  it("keeps the saved image when a new AI image fails", async () => {
    let imageRequests = 0;
    server.use(
      http.post(generateUrl, () =>
        HttpResponse.json({ title: "Recipe image generation paused" }, { status: 503 }),
      ),
    );
    const { user } = renderEdit(withAiImage, () => (imageRequests += 1));

    await user.click(await screen.findByRole("button", { name: "Ny bild" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("AI-bilder är pausade resten av månaden.");
    expect(screen.getByRole("img", { name: "Receptets bild" })).toHaveAttribute("src", withAiImage.imageUrl);
    expect(screen.getByText("AI-genererad")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Spara" }));

    await waitFor(() => expect(routerReplace).toHaveBeenCalledWith(`/recipes/${recipeId}`));
    expect(imageRequests).toBe(0);
  });

  it("saves without the new image when saved during generation, and keeps the saved one", async () => {
    let imageRequests = 0;
    const generation = holdGeneration();
    const { user } = renderEdit(withAiImage, () => (imageRequests += 1));

    await user.click(await screen.findByRole("button", { name: "Ny bild" }));
    await screen.findByRole("status");
    await user.click(screen.getByRole("button", { name: "Spara" }));

    await waitFor(() => expect(routerReplace).toHaveBeenCalledWith(`/recipes/${recipeId}`));
    expect(generation.aborted).toBe(true);
    generation.release();
    await delay(20);
    expect(imageRequests).toBe(0);
    expect(screen.getByRole("img", { name: "Receptets bild" })).toHaveAttribute("src", withAiImage.imageUrl);
  });

  it("stops the generation when the user leaves the form", async () => {
    const generation = holdGeneration();
    const { user, unmount } = renderWithProviders(<CreateRecipeForm />);

    await fillNewRecipe(user);
    await user.click(screen.getByRole("button", { name: "Skapa bild med AI" }));
    await screen.findByRole("status");
    unmount();

    await waitFor(() => expect(generation.aborted).toBe(true));
    generation.release();
  });

  it("offers no AI image next to a photo", async () => {
    renderEdit(withPhoto);

    expect(await screen.findByRole("img", { name: "Receptets bild" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ny bild" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Skapa bild med AI" })).not.toBeInTheDocument();
    expect(screen.queryByText("AI-genererad")).not.toBeInTheDocument();
  });

  it("saves a photo that replaces an AI image as a photo", async () => {
    const { user, container } = renderEdit(withAiImage);

    await screen.findByRole("img", { name: "Receptets bild" });
    const input = container.querySelector<HTMLInputElement>('input[type="file"]');
    await user.upload(input!, new File(["photo"], "photo.jpg", { type: "image/jpeg" }));
    await screen.findByRole("img", { name: "Den nya bilden" });

    expect(screen.queryByText("AI-genererad")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Spara" }));

    await waitFor(() => expect(routerReplace).toHaveBeenCalled());
    expect(appended).toContainEqual(["origin", "Photo"]);
  });

  it.each([
    [422, "Recipe image refused", "Det gick inte att skapa en bild av det här receptet."],
    [429, "Recipe image limit reached", "Du har skapat många bilder den senaste timmen. Försök igen om en stund."],
    [503, "Recipe image generation unavailable", "Det gick inte att skapa en bild just nu. Försök igen om en stund."],
    [504, "Recipe image generation timed out", "Det gick inte att skapa en bild just nu. Försök igen om en stund."],
  ])("says what went wrong on %i", async (status, title, message) => {
    server.use(http.post(generateUrl, () => HttpResponse.json({ title }, { status })));
    const { user } = renderWithProviders(<CreateRecipeForm />);

    await fillNewRecipe(user);
    await user.click(screen.getByRole("button", { name: "Skapa bild med AI" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });
});
