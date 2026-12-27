import { screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiBaseUrl } from "@/features/auth/lib/auth-config";
import { RecipeDetail } from "@/features/recipes/components/recipe-detail";
import { rememberListPosition } from "@/features/recipes/lib/recipe-list-return";
import type { RecipeResponse } from "@/features/recipes/types/recipe";
import { serveFavoritesApi } from "@/test/fake-favorites-api";
import { renderWithProviders } from "@/test/render-with-providers";
import { server } from "@/test/server";

// The real useSearchParams needs the Next.js router. This reads the same URL replaceState writes to.
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const salmon: RecipeResponse = {
  id: 7,
  title: "Ugnsbakad lax",
  description: null,
  portions: null,
  instructions: "Baka laxen.",
  createdByUserId: 2,
  createdByUserName: "Erik",
  createdAt: "2026-12-20T12:00:00Z",
  updatedAt: "2026-12-20T12:00:00Z",
  version: "AAAAAAAAB9E=",
  ingredients: [],
  categories: [],
  imageUrl: null,
  imageOrigin: null,
};

describe("RecipeDetail", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    window.history.replaceState(null, "", "/");
    server.use(
      http.get(`${apiBaseUrl}/api/recipes/${salmon.id}`, () => HttpResponse.json(salmon)),
      http.put(`${apiBaseUrl}/api/users/me`, () => HttpResponse.json({ id: 1, name: "Anna" })),
    );
  });

  it("shows the heart to everyone, and Redigera only to the creator", async () => {
    serveFavoritesApi([salmon.id]);
    renderWithProviders(<RecipeDetail recipeId={salmon.id} />);

    expect(await screen.findByRole("button", { name: "Favorit" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("link", { name: "Redigera" })).not.toBeInTheDocument();
  });

  it("names the way back after the list it came from", async () => {
    serveFavoritesApi();
    window.history.replaceState(null, "", "/?view=favorites&q=lax");
    rememberListPosition(salmon.id);
    window.history.replaceState(null, "", `/recipes/${salmon.id}`);
    renderWithProviders(<RecipeDetail recipeId={salmon.id} />);

    const back = await screen.findByRole("link", { name: "Favoriter" });
    expect(back).toHaveAttribute("href", "/?view=favorites&q=lax");
  });

  it("leads back to Alla recept from a shared link", async () => {
    serveFavoritesApi();
    renderWithProviders(<RecipeDetail recipeId={salmon.id} />);

    expect(await screen.findByRole("link", { name: "Alla recept" })).toHaveAttribute("href", "/");
  });

  it("scales from ?portions= in the URL, keeps it in the URL and removes it on Återställ", async () => {
    serveFavoritesApi();
    const meatballs: RecipeResponse = {
      ...salmon,
      title: "Köttbullar",
      portions: 4,
      ingredients: [{ id: 1, name: "köttfärs", amount: 500, unit: "g" }],
    };
    server.use(http.get(`${apiBaseUrl}/api/recipes/${salmon.id}`, () => HttpResponse.json(meatballs)));
    window.history.replaceState(null, "", `/recipes/${salmon.id}?portions=6`);
    const historyLength = window.history.length;
    const { user } = renderWithProviders(<RecipeDetail recipeId={salmon.id} />);

    expect(await screen.findByText("750 g köttfärs")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Fler portioner" }));
    expect(screen.getByText("875 g köttfärs")).toBeInTheDocument();
    expect(window.location.search).toBe("?portions=7");
    expect(window.history.length).toBe(historyLength);

    await user.click(screen.getByRole("button", { name: "Återställ" }));
    expect(screen.getByText("500 g köttfärs")).toBeInTheDocument();
    expect(window.location.search).toBe("");
  });

  it.each(["0", "100", "abc", "1,5"])("ignores ?portions=%s and shows the recipe as written", async (value) => {
    serveFavoritesApi();
    const meatballs: RecipeResponse = {
      ...salmon,
      portions: 4,
      ingredients: [{ id: 1, name: "köttfärs", amount: 500, unit: "g" }],
    };
    server.use(http.get(`${apiBaseUrl}/api/recipes/${salmon.id}`, () => HttpResponse.json(meatballs)));
    window.history.replaceState(null, "", `/recipes/${salmon.id}?portions=${value}`);
    renderWithProviders(<RecipeDetail recipeId={salmon.id} />);

    expect(await screen.findByText("500 g köttfärs")).toBeInTheDocument();
    expect(screen.queryByText(/Omräknat från/)).not.toBeInTheDocument();
  });

  it("ignores ?portions= on a recipe that does not say how many portions it makes", async () => {
    serveFavoritesApi();
    server.use(
      http.get(`${apiBaseUrl}/api/recipes/${salmon.id}`, () =>
        HttpResponse.json({ ...salmon, ingredients: [{ id: 1, name: "lax", amount: 600, unit: "g" }] }),
      ),
    );
    window.history.replaceState(null, "", `/recipes/${salmon.id}?portions=8`);
    renderWithProviders(<RecipeDetail recipeId={salmon.id} />);

    expect(await screen.findByText("600 g lax")).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Portioner" })).not.toBeInTheDocument();
  });
});
