import { describe, expect, it } from "vitest";
import {
  formatScaledAmount,
  formatScaledIngredient,
  hasUnscaledNumbers,
  roundScaledAmount,
} from "@/features/recipes/mappers/scale-amount";
import type { RecipeResponse } from "@/features/recipes/types/recipe";

type StoredIngredient = RecipeResponse["ingredients"][number];

const ingredient = (amount: number | null, unit: string | null, name: string, id = 1): StoredIngredient => ({
  id,
  amount,
  unit,
  name,
});

describe("roundScaledAmount", () => {
  it.each([
    [0.1875, 0.19],
    [0.375, 0.38],
    [0.75, 0.75],
    [1.125, 1.1],
    [3.75, 3.8],
    [37.5, 38],
    [99.4, 99],
    [312.5, 315],
    [1250, 1250],
    [0.0025, 0.0025],
    [0.1 + 0.2, 0.3],
    [0.33 * 1.5, 0.5],
  ])("rounds %d to %d", (value, expected) => {
    expect(roundScaledAmount(value)).toBe(expected);
  });

  it("never changes a small amount by more than about 5 %", () => {
    for (let value = 0.01; value < 100; value *= 1.07) {
      expect(Math.abs(roundScaledAmount(value) - value) / value).toBeLessThanOrEqual(0.05);
    }
  });
});

describe("formatScaledAmount", () => {
  it("shows the stored amount exactly at the recipe's own portions", () => {
    expect(formatScaledAmount(0.33, 4, 4)).toBe("0,33");
    expect(formatScaledAmount(1.5, 4, 4)).toBe("1,5");
  });

  it("works from the stored amount and portions, with a decimal comma and no trailing zeros", () => {
    expect(formatScaledAmount(500, 4, 6)).toBe("750");
    expect(formatScaledAmount(1, 4, 6)).toBe("1,5");
    expect(formatScaledAmount(1, 4, 3)).toBe("0,75");
    expect(formatScaledAmount(0.25, 4, 3)).toBe("0,19");
    expect(formatScaledAmount(2, 4, 8)).toBe("4");
  });

  it("rounds once, from the stored amount, not from an amount already rounded for other portions", () => {
    // 0,25 at 4 → 7 is 0,4375. The function takes no earlier result, so it cannot round twice.
    expect(formatScaledAmount(0.25, 4, 7)).toBe("0,44");
  });
});

describe("formatScaledIngredient", () => {
  it("scales the amount and keeps the unit and name as written", () => {
    expect(formatScaledIngredient(ingredient(500, "g", "köttfärs"), 4, 6)).toBe("750 g köttfärs");
    expect(formatScaledIngredient(ingredient(1, null, "ägg"), 4, 3)).toBe("0,75 ägg");
    expect(formatScaledIngredient(ingredient(1, "burk", "krossade tomater"), 4, 8)).toBe("2 burk krossade tomater");
  });

  it("leaves a line without a stored amount exactly as written", () => {
    expect(formatScaledIngredient(ingredient(null, "2–3 msk", "smör"), 4, 8)).toBe("2–3 msk smör");
    expect(formatScaledIngredient(ingredient(null, null, "Salt, efter smak"), 4, 8)).toBe("Salt, efter smak");
  });

  it("shows the stored line at the recipe's own portions", () => {
    expect(formatScaledIngredient(ingredient(0.33, "tsk", "kanel"), 4, 4)).toBe("0,33 tsk kanel");
  });
});

describe("hasUnscaledNumbers", () => {
  it("is true for a line without a stored amount that has a number in its text", () => {
    expect(hasUnscaledNumbers([ingredient(null, "2–3 msk", "smör")])).toBe(true);
    expect(hasUnscaledNumbers([ingredient(null, null, "saften av 1/2 citron")])).toBe(true);
    expect(hasUnscaledNumbers([ingredient(null, null, "½ citron")])).toBe(true);
  });

  it("is false when every number is a stored amount, or a line has no number", () => {
    expect(hasUnscaledNumbers([ingredient(500, "g", "köttfärs"), ingredient(null, null, "Salt, efter smak", 2)])).toBe(
      false,
    );
  });
});
