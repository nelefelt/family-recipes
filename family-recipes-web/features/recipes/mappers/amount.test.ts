import { describe, expect, it } from "vitest";
import { parseAmount } from "@/features/recipes/mappers/amount";

describe("parseAmount", () => {
  it.each([
    ["2", 2],
    ["1,5", 1.5],
    ["0.5", 0.5],
    ["1/2", 0.5],
    ["1 1/2", 1.5],
    ["2  3/4", 2.75],
    ["½", 0.5],
    ["1½", 1.5],
    ["1 ½", 1.5],
    ["⅓", 0.33],
    [" 3 ", 3],
  ])("reads %j as %d", (value, expected) => {
    expect(parseAmount(value)).toBe(expected);
  });

  it.each(["", "abc", "2-3", "2–3", "1/0", "0", "0,001", "-1", "1,5,5"])("rejects %j", (value) => {
    expect(parseAmount(value)).toBeNull();
  });
});
