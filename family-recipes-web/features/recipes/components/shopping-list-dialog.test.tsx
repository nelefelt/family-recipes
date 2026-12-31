import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RecipeView } from "@/features/recipes/components/recipe-view";
import type { RecipeResponse } from "@/features/recipes/types/recipe";

const recipe: RecipeResponse = {
  id: 1,
  title: "Köttfärssås",
  description: null,
  portions: 4,
  instructions: "Fräs och koka.",
  createdByUserId: 1,
  createdByUserName: "Anna",
  createdAt: "2026-12-01T12:00:00Z",
  updatedAt: "2026-12-01T12:00:00Z",
  ingredients: [
    { id: 1, name: "köttfärs", amount: 500, unit: "g" },
    { id: 2, name: "gul lök", amount: 2, unit: "st" },
    { id: 3, name: "Salt", amount: null, unit: null },
  ],
  categories: [],
  imageUrl: null,
  imageOrigin: null,
  version: "AAAAAAAAB9E=",
};

const openShoppingList = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole("button", { name: "Inköpslista" }));
  return screen.getByRole("dialog", { name: "Inköpslista" });
};

describe("ShoppingListButton", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("starts with every ingredient checked, those without an amount too", async () => {
    const user = userEvent.setup();
    render(<RecipeView recipe={recipe} />);

    const dialog = await openShoppingList(user);

    const boxes = within(dialog).getAllByRole("checkbox");
    expect(boxes).toHaveLength(3);
    expect(boxes.every((box) => (box as HTMLInputElement).checked)).toBe(true);
  });

  it("copies the checked ingredients, one per line with the amount first", async () => {
    const user = userEvent.setup();
    render(<RecipeView recipe={recipe} />);
    const dialog = await openShoppingList(user);

    // A tap on the text, not the box, unchecks the row.
    await user.click(within(dialog).getByText("2 st gul lök"));
    await user.click(within(dialog).getByRole("button", { name: "Kopiera inköpslista" }));

    expect(await navigator.clipboard.readText()).toBe("500 g köttfärs\nSalt");
    expect(within(dialog).getByRole("button", { name: "Kopierat" })).toBeInTheDocument();
    expect(within(dialog).getByText("Inköpslistan är kopierad.")).toBeInTheDocument();
  });

  it("lists the amounts for the chosen portions", async () => {
    const user = userEvent.setup();
    render(<RecipeView recipe={recipe} chosenPortions={8} onPortionsChange={() => {}} />);
    const dialog = await openShoppingList(user);

    expect(within(dialog).getByText("8 portioner", { exact: false })).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Kopiera inköpslista" }));

    expect(await navigator.clipboard.readText()).toBe("1000 g köttfärs\n4 st gul lök\nSalt");
  });

  it("unchecks and checks everything, and asks for one ingredient when none is checked", async () => {
    const user = userEvent.setup();
    render(<RecipeView recipe={recipe} />);
    const dialog = await openShoppingList(user);

    await user.click(within(dialog).getByRole("button", { name: "Avmarkera alla" }));

    expect(
      within(dialog)
        .getAllByRole("checkbox")
        .some((box) => (box as HTMLInputElement).checked),
    ).toBe(false);
    expect(within(dialog).getByText("Markera minst en ingrediens.")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Kopiera inköpslista" })).toBeDisabled();

    await user.click(within(dialog).getByRole("button", { name: "Markera alla" }));

    expect(
      within(dialog)
        .getAllByRole("checkbox")
        .every((box) => (box as HTMLInputElement).checked),
    ).toBe(true);
  });

  it("checks everything again when the list is opened anew", async () => {
    const user = userEvent.setup();
    render(<RecipeView recipe={recipe} />);
    let dialog = await openShoppingList(user);
    await user.click(within(dialog).getByText("Salt"));
    await user.click(within(dialog).getByRole("button", { name: "Stäng" }));

    dialog = await openShoppingList(user);

    expect(
      within(dialog)
        .getAllByRole("checkbox")
        .every((box) => (box as HTMLInputElement).checked),
    ).toBe(true);
  });

  it("says so when copying fails", async () => {
    const user = userEvent.setup();
    render(<RecipeView recipe={recipe} />);
    const dialog = await openShoppingList(user);
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("denied"));

    await user.click(within(dialog).getByRole("button", { name: "Kopiera inköpslista" }));

    expect(within(dialog).getByText("Det gick inte att kopiera. Försök igen.")).toBeInTheDocument();
  });

  it("offers the share sheet only where the browser has one", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<RecipeView recipe={recipe} />);
    let dialog = await openShoppingList(user);
    expect(within(dialog).queryByRole("button", { name: "Dela" })).not.toBeInTheDocument();
    unmount();

    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { share }));
    render(<RecipeView recipe={recipe} />);
    dialog = await openShoppingList(user);
    await user.click(within(dialog).getByRole("button", { name: "Dela" }));

    expect(share).toHaveBeenCalledWith({
      title: "Inköpslista: Köttfärssås",
      text: "500 g köttfärs\n2 st gul lök\nSalt",
    });
  });

  it("has no shopping list for a recipe without ingredients", () => {
    render(<RecipeView recipe={{ ...recipe, ingredients: [] }} />);

    expect(screen.queryByRole("button", { name: "Inköpslista" })).not.toBeInTheDocument();
  });
});
