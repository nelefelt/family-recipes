import { describe, expect, it } from "vitest";
import {
  formatIngredientLine,
  parseIngredientLine,
  toIngredientValues,
} from "@/features/recipes/mappers/ingredient-line";

describe("parseIngredientLine", () => {
  it.each([
    ["2 dl vitt vin", { amount: "2", unit: "dl", name: "vitt vin" }],
    ["1 1/2 msk smör", { amount: "1 1/2", unit: "msk", name: "smör" }],
    ["½ tsk salt", { amount: "½", unit: "tsk", name: "salt" }],
    ["1,5 kg potatis", { amount: "1,5", unit: "kg", name: "potatis" }],
    ["3 klyftor vitlök", { amount: "3", unit: "klyftor", name: "vitlök" }],
    ["4 potatisar", { amount: "4", unit: "", name: "potatisar" }],
    ["1 liten purjolök", { amount: "1", unit: "", name: "liten purjolök" }],
    ["500g mjöl", { amount: "500", unit: "g", name: "mjöl" }],
    ["500 gr mjöl", { amount: "500", unit: "gr", name: "mjöl" }],
    ["2 St. ägg", { amount: "2", unit: "St.", name: "ägg" }],
    ["  2   dl   mjölk ", { amount: "2", unit: "dl", name: "mjölk" }],
  ])("splits %j", (line, expected) => {
    expect(parseIngredientLine(line)).toEqual(expected);
  });

  it.each([
    "saften av 1/2 citron",
    "2-3 msk tomatpuré",
    "2–3 msk tomatpuré",
    "Salt och peppar",
    "2 1/2dl grädde",
    "2 dl",
    "0 g socker",
    "1/0 dl mjölk",
    "500xy mjöl",
  ])("keeps %j whole as the name", (line) => {
    expect(parseIngredientLine(line)).toEqual({ amount: "", unit: "", name: line });
  });
});

describe("formatIngredientLine", () => {
  it("joins the parts that are filled in", () => {
    expect(formatIngredientLine({ amount: "1,5", unit: "dl", name: "grädde" })).toBe("1,5 dl grädde");
    expect(formatIngredientLine({ amount: "", unit: "", name: "Salt och peppar" })).toBe("Salt och peppar");
    expect(formatIngredientLine({ amount: "", unit: "2–3 msk", name: "Tomatpuré" })).toBe("2–3 msk Tomatpuré");
  });
});

describe("toIngredientValues", () => {
  it("keeps an unedited ingredient exactly as stored, also with a unit the parser does not know", () => {
    const source = { amount: "1", unit: "liten bunt", name: "Färsk rosmarin" };

    expect(toIngredientValues({ id: "a", text: "1 liten bunt Färsk rosmarin", source })).toBe(source);
  });

  it("reads an edited ingredient from its text", () => {
    const source = { amount: "1", unit: "liten bunt", name: "Färsk rosmarin" };

    expect(toIngredientValues({ id: "a", text: "2 kvistar rosmarin", source })).toEqual({
      amount: "2",
      unit: "kvistar",
      name: "rosmarin",
    });
  });

  it("gives every line the same text back that it was opened with", () => {
    const stored = [
      { amount: "4", unit: "st", name: "Kycklinglår med klubba" },
      { amount: "", unit: "", name: "Salt och peppar" },
      { amount: "1", unit: "skvätt", name: "Kycklingfond" },
    ];

    for (const source of stored) {
      const line = { id: "a", text: formatIngredientLine(source), source };
      expect(toIngredientValues(line)).toBe(source);
    }
  });
});
