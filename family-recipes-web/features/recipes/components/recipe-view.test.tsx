import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RecipeCard } from "@/features/recipes/components/recipe-card";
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
  imageOrigin: null,
  version: "AAAAAAAAB9E=",
};

describe("RecipeView", () => {
  it("lists the categories as plain labels in the order of the list", () => {
    render(<RecipeView recipe={{ ...recipe, categories: ["MainCourse", "Fish"] }} />);

    const categories = screen.getByRole("list", { name: "Kategorier" });
    expect(within(categories).getAllByRole("listitem").map((item) => item.textContent)).toEqual(["Fisk", "Huvudrätt"]);
    expect(within(categories).queryByRole("button")).not.toBeInTheDocument();
  });

  it("says an AI-generated image is AI-generated, on the recipe page but not on its card", () => {
    const withAiImage: RecipeResponse = {
      ...recipe,
      imageUrl: "https://storage.test/recipe-images/recipes/1/a.webp?sig=x",
      imageOrigin: "AiGenerated",
    };

    const { unmount } = render(<RecipeView recipe={withAiImage} />);
    expect(screen.getByText("AI-genererad")).toBeInTheDocument();
    unmount();

    render(<RecipeCard recipe={withAiImage} />);
    expect(screen.queryByText("AI-genererad")).not.toBeInTheDocument();
  });

  it("shows no label on a photo", () => {
    render(
      <RecipeView
        recipe={{ ...recipe, imageUrl: "https://storage.test/recipe-images/recipes/1/p.webp", imageOrigin: "Photo" }}
      />,
    );

    expect(screen.queryByText("AI-genererad")).not.toBeInTheDocument();
  });

  it("shows no category list for a recipe without categories", () => {
    render(<RecipeView recipe={recipe} />);

    expect(screen.queryByRole("list", { name: "Kategorier" })).not.toBeInTheDocument();
  });
});
