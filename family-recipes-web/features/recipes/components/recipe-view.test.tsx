import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RecipeView } from "@/features/recipes/components/recipe-view";
import type { RecipeResponse } from "@/features/recipes/types/recipe";

const recipe: RecipeResponse = {
  id: 1,
  title: "Ugnsbakad lax",
  description: null,
  instructions: "Baka laxen.",
  createdByUserId: 1,
  createdByUserName: "Anna",
  createdAt: "2026-12-01T12:00:00Z",
  updatedAt: "2026-12-01T12:00:00Z",
  ingredients: [{ id: 1, name: "Lax", amount: null, unit: null }],
  categories: [],
  imageUrl: null,
  version: "AAAAAAAAB9E=",
};

describe("RecipeView", () => {
  it("lists the categories as plain labels in the order of the list", () => {
    render(<RecipeView recipe={{ ...recipe, categories: ["MainCourse", "Fish"] }} />);

    const categories = screen.getByRole("list", { name: "Kategorier" });
    expect(within(categories).getAllByRole("listitem").map((item) => item.textContent)).toEqual(["Fisk", "Huvudrätt"]);
    expect(within(categories).queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows no category list for a recipe without categories", () => {
    render(<RecipeView recipe={recipe} />);

    expect(screen.queryByRole("list", { name: "Kategorier" })).not.toBeInTheDocument();
  });
});
