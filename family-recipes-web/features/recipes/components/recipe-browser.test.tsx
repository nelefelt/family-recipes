import { act, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiBaseUrl } from "@/features/auth/lib/auth-config";
import { RecipeBrowser } from "@/features/recipes/components/recipe-browser";
import type { RecipeResponse } from "@/features/recipes/types/recipe";
import { deferred, serveFavoritesApi } from "@/test/fake-favorites-api";
import { renderWithProviders } from "@/test/render-with-providers";
import { server } from "@/test/server";

const { toastShow, toastError } = vi.hoisted(() => ({ toastShow: vi.fn(), toastError: vi.fn() }));

vi.mock("sonner", () => ({ toast: Object.assign(toastShow, { error: toastError }) }));

type UndoToast = { action: { label: string; onClick: () => void } };

// The real useSearchParams needs the Next.js router. This reads the same URL the hook writes to.
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const recipe = (
  id: number,
  title: string,
  categories: RecipeResponse["categories"],
  [createdByUserId, createdByUserName]: [number, string],
  ingredients: string[] = [],
): RecipeResponse => ({
  id,
  title,
  description: null,
  portions: null,
  instructions: "Gör så här.",
  createdByUserId,
  createdByUserName,
  createdAt: `2026-12-${String(10 + id)}T12:00:00Z`,
  updatedAt: `2026-12-${String(10 + id)}T12:00:00Z`,
  version: "AAAAAAAAB9E=",
  ingredients: ingredients.map((name, index) => ({ id: index + 1, name, amount: null, unit: null })),
  categories,
  imageUrl: null,
  imageOrigin: null,
});

const anna: [number, string] = [1, "Anna"];
const erik: [number, string] = [2, "Erik"];

const familyRecipes = [
  recipe(1, "Ugnsbakad lax", ["Fish", "MainCourse"], erik, ["Lax", "Citron"]),
  recipe(2, "Räkpasta", ["Shellfish", "MainCourse"], anna, ["Räkor", "Pasta"]),
  recipe(3, "Kladdkaka", ["Dessert", "Baking"], anna, ["Choklad"]),
  recipe(4, "Pepparkakor", [], erik, ["Ingefära"]),
];

const serveRecipes = (recipes: RecipeResponse[]) =>
  server.use(http.get(`${apiBaseUrl}/api/recipes`, () => HttpResponse.json(recipes)));

const renderBrowser = () => renderWithProviders(<RecipeBrowser heading={<h1>Recept</h1>} />);

const cardTitles = () =>
  screen.queryAllByRole("heading", { level: 3 }).map((heading) => heading.textContent);

describe("RecipeBrowser", () => {
  beforeEach(() => {
    toastShow.mockClear();
    toastError.mockClear();
    window.history.replaceState(null, "", "/");
    serveFavoritesApi();
  });

  it("narrows the list as the user types, shows the count and keeps the text in the URL", async () => {
    serveRecipes(familyRecipes);
    const { user } = renderBrowser();
    await screen.findByText("Ugnsbakad lax");

    await user.type(screen.getByRole("searchbox", { name: "Sök recept" }), "lax");

    expect(cardTitles()).toEqual(["Ugnsbakad lax"]);
    expect(screen.getByText("1 recept")).toBeInTheDocument();
    expect(window.location.search).toBe("?q=lax");
  });

  it("filters from the sheet: either choice within a group, and the chosen filters show as chips", async () => {
    serveRecipes(familyRecipes);
    const { user } = renderBrowser();
    await screen.findByText("Ugnsbakad lax");

    await user.click(screen.getByRole("button", { name: "Filter" }));
    const sheet = screen.getByRole("dialog", { name: "Filter" });
    await user.click(within(sheet).getByRole("button", { name: "Fisk" }));
    await user.click(within(sheet).getByRole("button", { name: "Skaldjur" }));

    expect(within(sheet).getByRole("button", { name: "Fisk" })).toHaveAttribute("aria-pressed", "true");
    await user.click(within(sheet).getByRole("button", { name: "Visa 2 recept" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(cardTitles()).toEqual(["Räkpasta", "Ugnsbakad lax"]);
    expect(screen.getByRole("button", { name: "Filter, 2 valda" })).toBeInTheDocument();
    expect(window.location.search).toBe("?category=Fish&category=Shellfish");

    const chosen = screen.getByRole("list", { name: "Valda filter" });
    await user.click(within(chosen).getByRole("button", { name: "Ta bort Fisk" }));
    expect(cardTitles()).toEqual(["Räkpasta"]);

    await user.click(within(chosen).getByRole("button", { name: "Rensa alla" }));
    expect(cardTitles()).toHaveLength(4);
    expect(screen.queryByRole("list", { name: "Valda filter" })).not.toBeInTheDocument();
    expect(window.location.search).toBe("");
  });

  it("narrows across groups and family members, who are listed from every recipe", async () => {
    serveRecipes(familyRecipes);
    const { user } = renderBrowser();
    await screen.findByText("Ugnsbakad lax");

    await user.click(screen.getByRole("button", { name: "Filter" }));
    const sheet = screen.getByRole("dialog", { name: "Filter" });
    await user.click(within(sheet).getByRole("button", { name: "Huvudrätt" }));
    await user.click(within(sheet).getByRole("button", { name: "Anna" }));

    expect(within(sheet).getByRole("button", { name: "Visa 1 recept" })).toBeInTheDocument();
    // Erik has no recipe left in the list, and is still there to choose.
    const createdBy = within(sheet).getByRole("group", { name: "Skapad av" });
    expect(within(createdBy).getAllByRole("button").map((chip) => chip.textContent)).toEqual(["Anna", "Erik"]);
  });

  it("starts from the URL and leaves out what it does not know", async () => {
    window.history.replaceState(null, "", "/?category=Dessert&category=Lunch&createdBy=999&sort=new");
    serveRecipes(familyRecipes);
    renderBrowser();

    expect(await screen.findByText("Kladdkaka")).toBeInTheDocument();
    expect(cardTitles()).toEqual(["Kladdkaka"]);
    const chosen = screen.getByRole("list", { name: "Valda filter" });
    expect(within(chosen).getAllByRole("listitem").map((chip) => chip.textContent)).toEqual(["Dessert", "Rensa alla"]);
  });

  it("hides Skapad av while only one family member has recipes", async () => {
    serveRecipes([familyRecipes[1], familyRecipes[2]]);
    const { user } = renderBrowser();
    await screen.findByText("Räkpasta");

    await user.click(screen.getByRole("button", { name: "Filter" }));

    expect(within(screen.getByRole("dialog")).queryByRole("group", { name: "Skapad av" })).not.toBeInTheDocument();
  });

  it("says when nothing matches and clears both the search and the filters", async () => {
    window.history.replaceState(null, "", "/?category=Vegetarian");
    serveRecipes(familyRecipes);
    const { user } = renderBrowser();
    await user.type(screen.getByRole("searchbox", { name: "Sök recept" }), "pasta");

    expect(await screen.findByRole("heading", { name: "Inga recept matchar" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Rensa sökning och filter" }));

    expect(cardTitles()).toHaveLength(4);
    expect(screen.getByRole("searchbox", { name: "Sök recept" })).toHaveValue("");
    expect(window.location.search).toBe("");
  });

  it("opens a popover with the count instead of a sheet from sm and up", async () => {
    const narrowMatchMedia = window.matchMedia;
    window.matchMedia = (query: string) => ({ ...narrowMatchMedia(query), matches: true });
    serveRecipes(familyRecipes);
    const { user } = renderBrowser();
    await screen.findByText("Ugnsbakad lax");

    await user.click(screen.getByRole("button", { name: "Filter" }));
    const popover = await screen.findByRole("dialog", { name: "Filter" });
    await user.click(within(popover).getByRole("button", { name: "Bakverk" }));

    expect(within(popover).getByText("1 recept")).toBeInTheDocument();
    expect(within(popover).queryByRole("button", { name: /^Visa/ })).not.toBeInTheDocument();
    expect(cardTitles()).toEqual(["Kladdkaka"]);
  });

  it("switches to Favoriter and keeps the search, which then applies within the favourites", async () => {
    serveRecipes(familyRecipes);
    serveFavoritesApi([1, 3]);
    const { user } = renderBrowser();
    await screen.findByText("Ugnsbakad lax");
    await user.type(screen.getByRole("searchbox", { name: "Sök recept" }), "a");

    await user.click(screen.getByRole("button", { name: "Favoriter" }));

    expect(screen.getByRole("button", { name: "Favoriter" })).toHaveAttribute("aria-pressed", "true");
    expect(cardTitles()).toEqual(["Kladdkaka", "Ugnsbakad lax"]);
    expect(screen.getByRole("searchbox", { name: "Sök recept" })).toHaveValue("a");
    expect(window.location.search).toBe("?view=favorites&q=a");

    await user.click(screen.getByRole("button", { name: "Recept" }));
    expect(cardTitles()).toHaveLength(4);
    expect(window.location.search).toBe("?q=a");
  });

  it("marks a recipe from its card without opening it", async () => {
    serveRecipes(familyRecipes);
    const api = serveFavoritesApi();
    const { user } = renderBrowser();
    await screen.findByText("Ugnsbakad lax");

    await user.click(screen.getByRole("button", { name: "Favorit: Kladdkaka" }));

    expect(screen.getByRole("button", { name: "Favorit: Kladdkaka" })).toHaveAttribute("aria-pressed", "true");
    expect(window.location.pathname).toBe("/");
    await waitFor(() => expect([...api.stored]).toEqual([3]));
  });

  it("shows Inga favoriter än, and Visa alla recept goes to every recipe without search or filters", async () => {
    window.history.replaceState(null, "", "/?view=favorites&q=lax&category=Fish");
    serveRecipes(familyRecipes);
    const { user } = renderBrowser();

    expect(await screen.findByRole("heading", { name: "Inga favoriter än" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Visa alla recept" }));

    expect(cardTitles()).toHaveLength(4);
    expect(screen.getByRole("button", { name: "Recept" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("searchbox", { name: "Sök recept" })).toHaveValue("");
    expect(window.location.search).toBe("");
  });

  it("says when no favourite matches, and clearing keeps the Favoriter view", async () => {
    window.history.replaceState(null, "", "/?view=favorites&category=Dessert");
    serveRecipes(familyRecipes);
    serveFavoritesApi([1]);
    const { user } = renderBrowser();

    expect(await screen.findByRole("heading", { name: "Inga favoriter matchar" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Rensa sökning och filter" }));

    expect(cardTitles()).toEqual(["Ugnsbakad lax"]);
    expect(window.location.search).toBe("?view=favorites");
  });

  it("takes an unmarked recipe out of Favoriter at once, and Ångra brings it back before the removal has answered", async () => {
    window.history.replaceState(null, "", "/?view=favorites");
    serveRecipes(familyRecipes);
    const api = serveFavoritesApi([1, 3]);
    const removal = deferred();
    api.queueOutcome({ until: removal.promise });
    const { user, queryClient } = renderBrowser();
    await screen.findByText("Kladdkaka");

    await user.click(screen.getByRole("button", { name: "Favorit: Kladdkaka" }));

    expect(cardTitles()).toEqual(["Ugnsbakad lax"]);
    expect(screen.getByRole("link", { name: "Ugnsbakad lax" })).toHaveFocus();
    expect(toastShow).toHaveBeenCalledWith(
      "Borttagen från favoriter",
      expect.objectContaining({ description: "Kladdkaka", duration: 6000 }),
    );

    const [, undoToast] = toastShow.mock.calls[0] as [string, UndoToast];
    expect(undoToast.action.label).toBe("Ångra");
    act(() => undoToast.action.onClick());
    // Back at once, while the removal is still waiting for its answer.
    await waitFor(() => expect(cardTitles()).toEqual(["Kladdkaka", "Ugnsbakad lax"]));
    expect(api.writes).toEqual(["DELETE 3"]);

    removal.resolve();
    await waitFor(() => {
      expect(queryClient.isMutating()).toBe(0);
      expect(queryClient.isFetching()).toBe(0);
    });
    expect(api.writes).toEqual(["DELETE 3", "PUT 3"]);
    expect(cardTitles()).toEqual(["Kladdkaka", "Ugnsbakad lax"]);
    expect([...api.stored].sort()).toEqual([1, 3]);
  });

  it("shows no Ångra when a recipe is unmarked in the Recept view", async () => {
    serveRecipes(familyRecipes);
    serveFavoritesApi([3]);
    const { user } = renderBrowser();
    await screen.findByText("Kladdkaka");

    await user.click(screen.getByRole("button", { name: "Favorit: Kladdkaka" }));

    expect(cardTitles()).toHaveLength(4);
    expect(toastShow).not.toHaveBeenCalled();
  });

  it("offers to try again when the favourites cannot be fetched", async () => {
    window.history.replaceState(null, "", "/?view=favorites");
    serveRecipes(familyRecipes);
    server.use(
      http.get(`${apiBaseUrl}/api/users/me/favorites`, () => new HttpResponse(null, { status: 500 }), { once: true }),
    );
    const { user } = renderBrowser();

    expect(await screen.findByText("Favoriterna kunde inte hämtas. Försök igen.")).toBeInTheDocument();
    serveFavoritesApi([2]);
    await user.click(screen.getByRole("button", { name: "Försök igen" }));

    expect(await screen.findByText("Räkpasta")).toBeInTheDocument();
  });
});
