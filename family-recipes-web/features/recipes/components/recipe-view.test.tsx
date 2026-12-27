import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { RecipeCard } from "@/features/recipes/components/recipe-card";
import { RecipeView } from "@/features/recipes/components/recipe-view";
import type { RecipeResponse } from "@/features/recipes/types/recipe";

const recipe: RecipeResponse = {
  id: 1,
  title: "Ugnsbakad lax",
  description: null,
  portions: null,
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

// The portion picker (ADR 0009). The page keeps the chosen portions in the URL; here a small wrapper keeps them.
const meatballs: RecipeResponse = {
  ...recipe,
  title: "Köttbullar",
  portions: 4,
  ingredients: [
    { id: 1, name: "köttfärs", amount: 500, unit: "g" },
    { id: 2, name: "ägg", amount: 1, unit: null },
    { id: 3, name: "kanel", amount: 0.33, unit: "tsk" },
    { id: 4, name: "smör, till stekning", amount: null, unit: "2–3 msk" },
    { id: 5, name: "Salt, efter smak", amount: null, unit: null },
  ],
};

const PickerHarness = ({ shown, start }: { shown: RecipeResponse; start?: number }) => {
  const [portions, setPortions] = useState(start ?? shown.portions);
  return <RecipeView recipe={shown} chosenPortions={portions} onPortionsChange={setPortions} />;
};

const ingredientLines = () =>
  within(screen.getByRole("heading", { name: "Ingredienser" }).closest("section")!)
    .getAllByRole("listitem")
    .map((item) => item.textContent);

const asWritten = ["500 g köttfärs", "1 ägg", "0,33 tsk kanel", "2–3 msk smör, till stekning", "Salt, efter smak"];

describe("RecipeView portions", () => {
  it("shows the recipe as written, with no extra text, at its own portions", () => {
    render(<PickerHarness shown={meatballs} />);

    expect(within(screen.getByRole("group", { name: "Portioner" })).getByText("4")).toBeInTheDocument();
    expect(ingredientLines()).toEqual(asWritten);
    expect(screen.queryByText(/Omräknat från/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Återställ" })).not.toBeInTheDocument();
    expect(screen.queryByText("Mängder i text räknas inte om.")).not.toBeInTheDocument();
  });

  it("scales stored amounts from the original, leaves text as written and goes back exactly on Återställ", async () => {
    const user = userEvent.setup();
    render(<PickerHarness shown={meatballs} />);

    await user.click(screen.getByRole("button", { name: "Fler portioner" }));
    await user.click(screen.getByRole("button", { name: "Fler portioner" }));

    expect(ingredientLines()).toEqual([
      "750 g köttfärs",
      "1,5 ägg",
      "0,5 tsk kanel",
      "2–3 msk smör, till stekning",
      "Salt, efter smak",
    ]);
    expect(screen.getByText("Omräknat från 4")).toBeInTheDocument();
    expect(screen.getByText("Mängder i text räknas inte om.")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Portioner" })).toHaveTextContent("6 portioner, omräknat från 4");

    await user.click(screen.getByRole("button", { name: "Återställ" }));

    expect(ingredientLines()).toEqual(asWritten);
    expect(screen.queryByText(/Omräknat från/)).not.toBeInTheDocument();
    expect(screen.queryByText("Mängder i text räknas inte om.")).not.toBeInTheDocument();
  });

  it("shows no note when every number is a stored amount", async () => {
    const user = userEvent.setup();
    render(<PickerHarness shown={{ ...meatballs, ingredients: meatballs.ingredients.slice(0, 3) }} />);

    await user.click(screen.getByRole("button", { name: "Färre portioner" }));

    expect(screen.getByText("Omräknat från 4")).toBeInTheDocument();
    expect(screen.queryByText("Mängder i text räknas inte om.")).not.toBeInTheDocument();
  });

  it.each([
    [1, "Färre portioner", "Fler portioner"],
    [99, "Fler portioner", "Färre portioner"],
  ])("at %d portions marks %s as unavailable and keeps the number", async (start, inactive, active) => {
    const user = userEvent.setup();
    render(<PickerHarness shown={meatballs} start={start} />);

    const button = screen.getByRole("button", { name: inactive });
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("button", { name: active })).not.toHaveAttribute("aria-disabled");

    await user.click(button);

    expect(within(screen.getByRole("group", { name: "Portioner" })).getByText(String(start))).toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it("shows no picker for a recipe that does not say how many portions it makes", () => {
    render(<PickerHarness shown={recipe} />);

    expect(screen.queryByRole("group", { name: "Portioner" })).not.toBeInTheDocument();
    expect(ingredientLines()).toEqual(["Lax"]);
  });
});
