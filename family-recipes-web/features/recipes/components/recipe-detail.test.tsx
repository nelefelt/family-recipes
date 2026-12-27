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

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));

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
});
