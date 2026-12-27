import { parseAmount } from "@/features/recipes/mappers/amount";
import type { RecipeFormValues } from "@/features/recipes/schemas/recipe-form-schema";

// One ingredient written as one line, "2 dl vitt vin", read into the amount, unit and name the API stores.
// It only splits what it is sure of. Anything else, such as "2-3 msk tomatpuré" or "saften av 1/2 citron",
// is kept whole as the name: nothing is lost, and no amount or unit is guessed.

export type IngredientValues = RecipeFormValues["ingredients"][number];

// Units written in Swedish recipes. Compared in lower case and without a trailing full stop ("st.").
const knownUnits = new Set([
  "mg", "g", "gr", "hg", "kg",
  "ml", "cl", "dl", "l", "liter",
  "krm", "tsk", "msk", "kkp", "kopp", "koppar",
  "st", "stycken", "styck",
  "nypa", "nypor", "näve", "nävar", "skvätt", "skvättar",
  "klyfta", "klyftor", "skiva", "skivor", "bit", "bitar", "kvist", "kvistar", "knippe", "knippen",
  "blad", "droppe", "droppar", "tärning", "tärningar",
  "burk", "burkar", "paket", "förp", "förpackning", "förpackningar", "påse", "påsar", "flaska", "flaskor",
  "cm",
]);

const isKnownUnit = (word: string) => knownUnits.has(word.toLocaleLowerCase("sv").replace(/\.$/, ""));

// Amounts at the start of the line, most specific first. Each must be followed by a space or the end.
const amountPatterns = [
  /^\d+\s+\d+\/\d+(?=\s|$)/, // 1 1/2
  /^\d*\s?[¼½¾⅓⅔⅛](?=\s|$)/, // ½, 1½, 1 ½
  /^\d+\/\d+(?=\s|$)/, // 1/2
  /^\d+(?:[.,]\d+)?(?=\s|$)/, // 2, 1,5, 0.5
];

// "500g mjöl": a number written together with a known unit.
const amountWithUnitPattern = /^(\d+(?:[.,]\d+)?)([a-zåäö]+\.?)(?=\s|$)/i;

const asName = (text: string): IngredientValues => ({ amount: "", unit: "", name: text });

export const parseIngredientLine = (line: string): IngredientValues => {
  const text = line.trim().replace(/\s+/g, " ");

  let amount = "";
  let unit = "";
  let rest = text;

  const glued = amountWithUnitPattern.exec(text);
  if (glued && isKnownUnit(glued[2]) && parseAmount(glued[1]) !== null) {
    amount = glued[1];
    unit = glued[2];
    rest = text.slice(glued[0].length).trim();
  } else {
    const match = amountPatterns.map((pattern) => pattern.exec(text)).find((result) => result !== null);

    if (!match || parseAmount(match[0]) === null) {
      return asName(text);
    }

    amount = match[0];
    rest = text.slice(match[0].length).trim();

    // "2 1/2dl" or "2 3 ägg": another number straight after the amount makes the split uncertain.
    if (/^[\d¼½¾⅓⅔⅛]/.test(rest)) {
      return asName(text);
    }

    const [firstWord = "", ...otherWords] = rest.split(" ");
    if (isKnownUnit(firstWord)) {
      unit = firstWord;
      rest = otherWords.join(" ");
    }
  }

  // "2 dl" on its own has no name to keep the amount for, so the line stays as written.
  return rest === "" ? asName(text) : { amount, unit, name: rest };
};

export const formatIngredientLine = ({ amount, unit, name }: IngredientValues) =>
  [amount, unit, name]
    .map((part) => part.trim())
    .filter((part) => part !== "")
    .join(" ");

// A line in the editor. `source` holds the values it was opened with, so an ingredient that is not
// edited keeps them exactly, even when the stored unit is one the parser would not recognise.
export type IngredientLine = {
  id: string;
  text: string;
  source?: IngredientValues;
};

export const toIngredientValues = ({ text, source }: IngredientLine): IngredientValues =>
  source && text.trim() === formatIngredientLine(source) ? source : parseIngredientLine(text);
