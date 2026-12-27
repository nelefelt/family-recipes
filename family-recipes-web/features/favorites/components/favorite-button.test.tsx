import { screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiBaseUrl } from "@/features/auth/lib/auth-config";
import { FavoriteButton } from "@/features/favorites/components/favorite-button";
import { deferred, serveFavoritesApi } from "@/test/fake-favorites-api";
import { renderWithProviders } from "@/test/render-with-providers";
import { server } from "@/test/server";

const { toastError } = vi.hoisted(() => ({ toastError: vi.fn() }));

vi.mock("sonner", () => ({ toast: { error: toastError } }));

const renderHearts = () =>
  renderWithProviders(
    <>
      <FavoriteButton recipeId={1} recipeTitle="Ugnsbakad lax" variant="card" />
      <FavoriteButton recipeId={2} recipeTitle="Kladdkaka" variant="card" />
    </>,
  );

const heart = (title: string) => screen.getByRole("button", { name: `Favorit: ${title}` });

// Every request has answered and the list has been fetched again.
const settled = async (queryClient: ReturnType<typeof renderHearts>["queryClient"]) =>
  waitFor(() => {
    expect(queryClient.isMutating()).toBe(0);
    expect(queryClient.isFetching()).toBe(0);
  });

describe("FavoriteButton", () => {
  beforeEach(() => {
    toastError.mockClear();
  });

  it("shows no heart until the favourites have loaded, then the right state", async () => {
    const gate = deferred();
    server.use(
      http.get(`${apiBaseUrl}/api/users/me/favorites`, async () => {
        await gate.promise;
        return HttpResponse.json([2]);
      }),
    );
    renderHearts();

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    gate.resolve();

    expect(await screen.findByRole("button", { name: "Favorit: Kladdkaka" })).toHaveAttribute("aria-pressed", "true");
    expect(heart("Ugnsbakad lax")).toHaveAttribute("aria-pressed", "false");
  });

  it("changes at once, and keeps the change when the server agrees", async () => {
    const api = serveFavoritesApi();
    const { user, queryClient } = renderHearts();
    await screen.findByRole("button", { name: "Favorit: Ugnsbakad lax" });

    await user.click(heart("Ugnsbakad lax"));

    expect(heart("Ugnsbakad lax")).toHaveAttribute("aria-pressed", "true");
    await settled(queryClient);
    expect(heart("Ugnsbakad lax")).toHaveAttribute("aria-pressed", "true");
    expect([...api.stored]).toEqual([1]);
    expect(toastError).not.toHaveBeenCalled();
  });

  it("sends quick repeated taps on one heart one at a time, in order, so the last tap wins", async () => {
    const api = serveFavoritesApi();
    const firstAnswer = deferred();
    api.queueOutcome({ until: firstAnswer.promise });
    const { user, queryClient } = renderHearts();
    await screen.findByRole("button", { name: "Favorit: Ugnsbakad lax" });

    await user.click(heart("Ugnsbakad lax"));
    await user.click(heart("Ugnsbakad lax"));
    await user.click(heart("Ugnsbakad lax"));
    expect(heart("Ugnsbakad lax")).toHaveAttribute("aria-pressed", "true");
    firstAnswer.resolve();

    await settled(queryClient);
    expect(api.writes).toEqual(["PUT 1", "DELETE 1", "PUT 1"]);
    expect(api.mostAtOnce).toBe(1);
    expect(heart("Ugnsbakad lax")).toHaveAttribute("aria-pressed", "true");
    expect([...api.stored]).toEqual([1]);
  });

  it("keeps taps on different recipes made at the same time", async () => {
    const api = serveFavoritesApi([2]);
    const { user, queryClient } = renderHearts();
    await screen.findByRole("button", { name: "Favorit: Ugnsbakad lax" });

    await user.click(heart("Ugnsbakad lax"));
    await user.click(heart("Kladdkaka"));

    await settled(queryClient);
    expect(heart("Ugnsbakad lax")).toHaveAttribute("aria-pressed", "true");
    expect(heart("Kladdkaka")).toHaveAttribute("aria-pressed", "false");
    expect([...api.stored]).toEqual([1]);
  });

  it("undoes only the recipe whose request failed, and says so", async () => {
    const api = serveFavoritesApi();
    const failure = deferred();
    api.queueOutcome({ status: 500, until: failure.promise });
    const { user, queryClient } = renderHearts();
    await screen.findByRole("button", { name: "Favorit: Ugnsbakad lax" });

    await user.click(heart("Ugnsbakad lax"));
    await user.click(heart("Kladdkaka"));
    failure.resolve();

    await settled(queryClient);
    expect(heart("Ugnsbakad lax")).toHaveAttribute("aria-pressed", "false");
    expect(heart("Kladdkaka")).toHaveAttribute("aria-pressed", "true");
    expect(toastError).toHaveBeenCalledOnce();
    expect(toastError).toHaveBeenCalledWith("Favoriten kunde inte sparas. Försök igen.", expect.anything());
  });

  it("lets a later tap on the same heart win over an older request that fails", async () => {
    const api = serveFavoritesApi();
    const failure = deferred();
    api.queueOutcome({ status: 500, until: failure.promise });
    const { user, queryClient } = renderHearts();
    await screen.findByRole("button", { name: "Favorit: Ugnsbakad lax" });

    await user.click(heart("Ugnsbakad lax"));
    await user.click(heart("Ugnsbakad lax"));
    await user.click(heart("Ugnsbakad lax"));
    failure.resolve();

    await settled(queryClient);
    expect(api.writes).toEqual(["PUT 1", "DELETE 1", "PUT 1"]);
    expect(heart("Ugnsbakad lax")).toHaveAttribute("aria-pressed", "true");
    expect([...api.stored]).toEqual([1]);
    expect(toastError).not.toHaveBeenCalled();
  });

  it("says when the recipe no longer exists", async () => {
    const api = serveFavoritesApi();
    api.queueOutcome({ status: 404 });
    const { user, queryClient } = renderHearts();
    await screen.findByRole("button", { name: "Favorit: Ugnsbakad lax" });

    await user.click(heart("Ugnsbakad lax"));

    await settled(queryClient);
    expect(heart("Ugnsbakad lax")).toHaveAttribute("aria-pressed", "false");
    expect(toastError).toHaveBeenCalledWith("Receptet finns inte längre.", expect.anything());
  });

  it("says nothing when unmarking a recipe that no longer exists", async () => {
    const api = serveFavoritesApi([1]);
    api.queueOutcome({ status: 404 });
    const { user, queryClient } = renderHearts();
    await screen.findByRole("button", { name: "Favorit: Ugnsbakad lax" });

    await user.click(heart("Ugnsbakad lax"));

    await settled(queryClient);
    expect(toastError).not.toHaveBeenCalled();
  });

  it("names the heart after the recipe on a card and plainly on the recipe page", async () => {
    serveFavoritesApi();
    renderWithProviders(<FavoriteButton recipeId={1} recipeTitle="Ugnsbakad lax" variant="page" />);

    expect(await screen.findByRole("button", { name: "Favorit" })).toHaveAttribute("aria-pressed", "false");
  });
});
