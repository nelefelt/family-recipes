import { screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiBaseUrl } from "@/features/auth/lib/auth-config";
import { CreateRecipeForm } from "@/features/recipes/components/create-recipe-form";
import type { RecipeImportResponse } from "@/features/recipes/types/recipe";
import { renderWithProviders } from "@/test/render-with-providers";
import { server } from "@/test/server";

const { routerReplace } = vi.hoisted(() => ({ routerReplace: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: routerReplace }),
}));

// jsdom cannot decode or draw images. The resize itself is covered by the Playwright test.
vi.mock("@/features/recipes/lib/prepare-recipe-image", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/recipes/lib/prepare-recipe-image")>()),
  prepareRecipeImage: async () => new Blob(["resized"], { type: "image/jpeg" }),
}));

const imagesImportUrl = `${apiBaseUrl}/api/recipe-imports/images`;
const linkImportUrl = `${apiBaseUrl}/api/recipe-imports/link`;
const recipesUrl = `${apiBaseUrl}/api/recipes`;

const pancakes: RecipeImportResponse = {
  title: "Pannkakor",
  description: null,
  portions: null,
  ingredients: [
    { name: "Vetemjöl", amount: 2.5, unit: "dl" },
    { name: "Salt, efter smak", amount: null, unit: null },
  ],
  instructions: "Vispa ihop allt.\nStek i smör.",
  warnings: ["Fyll i mängden mjölk."],
  categories: [],
};

const openImport = async (user: UserEvent) => {
  await user.click(screen.getByRole("button", { name: "Fyll i från bild eller länk" }));
  return screen.findByRole("dialog");
};

const photo = (name: string) => new File(["photo"], name, { type: "image/jpeg" });

const importLink = async (user: UserEvent, url = "https://example.com/pannkakor") => {
  const dialog = await openImport(user);
  await user.type(within(dialog).getByLabelText("Länk till receptet"), url);
  await user.click(within(dialog).getByRole("button", { name: "Hämta recept" }));
};

describe("Recipe import on the new-recipe form", () => {
  let savedRecipes: number;

  beforeEach(() => {
    savedRecipes = 0;
    // jsdom has no object URLs. Each preview needs its own.
    let previews = 0;
    URL.createObjectURL = vi.fn(() => `blob:preview-${++previews}`);
    URL.revokeObjectURL = vi.fn();
    server.use(
      http.post(recipesUrl, () => {
        savedRecipes += 1;
        return new HttpResponse(null, { status: 500 });
      }),
    );
  });

  it("fills the form from a link, shows what to check and saves nothing", async () => {
    let sentUrl: unknown;
    server.use(
      http.post(linkImportUrl, async ({ request }) => {
        sentUrl = ((await request.json()) as { url: string }).url;
        return HttpResponse.json(pancakes);
      }),
    );
    const { user } = renderWithProviders(<CreateRecipeForm />);

    await importLink(user);

    await waitFor(() => expect(screen.getByLabelText("Titel")).toHaveValue("Pannkakor"));
    expect(sentUrl).toBe("https://example.com/pannkakor");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Ingrediens 1")).toHaveValue("2,5 dl Vetemjöl");
    expect(screen.getByLabelText("Ingrediens 2")).toHaveValue("Salt, efter smak");
    expect(screen.getByLabelText("Steg 2")).toHaveValue("Stek i smör.");
    expect(screen.getByRole("heading", { name: "Receptet är importerat" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "1 sak att kontrollera" })).toBeInTheDocument();
    expect(screen.getByText("Fyll i mängden mjölk.")).toBeInTheDocument();
    expect(savedRecipes).toBe(0);
  });

  it("reads a photo without making it the recipe's image", async () => {
    let sentContentType: string | null = null;
    server.use(
      http.post(imagesImportUrl, ({ request }) => {
        // jsdom cannot parse the multipart body here. The API integration tests cover its content.
        sentContentType = request.headers.get("Content-Type");
        return HttpResponse.json({ ...pancakes, warnings: [] });
      }),
    );
    const { user } = renderWithProviders(<CreateRecipeForm />);

    const dialog = await openImport(user);
    await user.upload(screen.getByTestId("recipe-import-photo-input"), photo("recept.jpg"));
    // Choosing a photo only selects it. The user starts the reading.
    expect(within(dialog).getByRole("img", { name: "Sida 1" })).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Läs receptet" }));

    await waitFor(() => expect(screen.getByLabelText("Titel")).toHaveValue("Pannkakor"));
    expect(sentContentType).toMatch(/^multipart\/form-data/);
    expect(screen.getByRole("heading", { name: "Receptet är importerat" })).toBeInTheDocument();
    expect(screen.queryByText(/att kontrollera$/)).not.toBeInTheDocument();
    expect(screen.queryByRole("img", { name: "Den nya bilden" })).not.toBeInTheDocument();
  });

  it("reads a recipe on several photos in one request, in the order chosen", async () => {
    let requests = 0;
    server.use(
      http.post(imagesImportUrl, () => {
        requests += 1;
        return HttpResponse.json(pancakes);
      }),
    );
    const { user } = renderWithProviders(<CreateRecipeForm />);

    const dialog = await openImport(user);
    const input = screen.getByTestId("recipe-import-photo-input");
    await user.upload(input, [photo("sida-1.jpg"), photo("fel.jpg")]);
    await user.click(within(dialog).getByRole("button", { name: "Ta bort sida 2" }));
    await user.upload(input, photo("sida-2.jpg"));

    const pages = within(within(dialog).getByRole("list", { name: "Valda bilder" })).getAllByRole("img");
    expect(pages.map((page) => page.getAttribute("alt"))).toEqual(["Sida 1", "Sida 2"]);
    expect(within(dialog).queryByLabelText("Länk till receptet")).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Läs receptet" }));

    await waitFor(() => expect(screen.getByLabelText("Titel")).toHaveValue("Pannkakor"));
    expect(requests).toBe(1);
  });

  it("keeps at most four photos", async () => {
    const { user } = renderWithProviders(<CreateRecipeForm />);

    const dialog = await openImport(user);
    await user.upload(
      screen.getByTestId("recipe-import-photo-input"),
      ["1", "2", "3", "4", "5"].map((page) => photo(`sida-${page}.jpg`)),
    );

    expect(within(dialog).getAllByRole("img")).toHaveLength(4);
    expect(within(dialog).getByText("Högst fyra bilder. De första fyra är valda.")).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Lägg till bild" })).not.toBeInTheDocument();
  });

  it("explains an unreachable page in the dialog and leaves the form as it was", async () => {
    server.use(
      http.post(linkImportUrl, () =>
        HttpResponse.json({ status: 422, title: "Recipe page unreachable" }, { status: 422 }),
      ),
    );
    const { user } = renderWithProviders(<CreateRecipeForm />);

    await importLink(user);

    const dialog = screen.getByRole("dialog");
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Sidan gick inte att öppna. Ta en skärmbild av receptet och välj den i stället.",
    );
    expect(screen.getByLabelText("Titel")).toHaveValue("");
  });

  it("tells a page without a recipe apart from an outage", async () => {
    server.use(
      http.post(linkImportUrl, () => HttpResponse.json({ status: 422, title: "No recipe found" }, { status: 422 })),
    );
    const { user } = renderWithProviders(<CreateRecipeForm />);

    await importLink(user);

    expect(await within(screen.getByRole("dialog")).findByRole("alert")).toHaveTextContent(
      "Vi hittade inget recept på sidan.",
    );
  });

  it("asks before replacing what the user has typed", async () => {
    server.use(http.post(linkImportUrl, () => HttpResponse.json(pancakes)));
    const { user } = renderWithProviders(<CreateRecipeForm />);
    await user.type(screen.getByLabelText("Titel"), "Mormors pannkakor");
    await user.tab();

    await user.click(screen.getByRole("button", { name: "Fyll i från bild eller länk" }));
    const confirm = await screen.findByRole("alertdialog");
    await user.click(within(confirm).getByRole("button", { name: "Avbryt" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Titel")).toHaveValue("Mormors pannkakor");

    await user.click(screen.getByRole("button", { name: "Fyll i från bild eller länk" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Ersätt" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Länk till receptet"), "https://example.com/pannkakor");
    await user.click(within(dialog).getByRole("button", { name: "Hämta recept" }));

    await waitFor(() => expect(screen.getByLabelText("Titel")).toHaveValue("Pannkakor"));
  });

  it("lets the user cancel while the recipe is read", async () => {
    server.use(
      http.post(linkImportUrl, async () => {
        await delay("infinite");
        return HttpResponse.json(pancakes);
      }),
    );
    const { user } = renderWithProviders(<CreateRecipeForm />);

    await importLink(user);
    expect(await screen.findByText("Läser receptet…")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Avbryt" }));

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("button", { name: "Hämta recept" })).toBeInTheDocument();
    expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Titel")).toHaveValue("");
  });

  it("chooses the categories the import suggests, which the user can still change", async () => {
    server.use(
      http.post(linkImportUrl, () => HttpResponse.json({ ...pancakes, categories: ["Dessert", "Breakfast"] })),
    );
    const { user } = renderWithProviders(<CreateRecipeForm />);

    await importLink(user);

    await waitFor(() => expect(screen.getByRole("button", { name: "Frukost" })).toHaveAttribute("aria-pressed", "true"));
    expect(screen.getByRole("button", { name: "Dessert" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Bakverk" })).toHaveAttribute("aria-pressed", "false");

    await user.click(screen.getByRole("button", { name: "Dessert" }));
    expect(screen.getByRole("button", { name: "Dessert" })).toHaveAttribute("aria-pressed", "false");
  });

  it("fills in the portions the import found", async () => {
    server.use(http.post(linkImportUrl, () => HttpResponse.json({ ...pancakes, portions: 4 })));
    const { user } = renderWithProviders(<CreateRecipeForm />);

    await importLink(user);

    await waitFor(() => expect(screen.getByLabelText("Räcker till")).toHaveValue("4"));
  });
});
