// How many portions a recipe makes as written (GLOSSARY.md): a whole number from 1 to 99, or nothing.
// The API checks the same limits.
export const minPortions = 1;
export const maxPortions = 99;

// "4" → 4. Anything else, such as "", "0", "100", "1,5" or "4 st", is not a number of portions.
export const parsePortions = (value: string | null | undefined): number | null => {
  const text = value?.trim() ?? "";

  if (!/^\d{1,2}$/.test(text)) {
    return null;
  }

  const portions = Number(text);

  return portions >= minPortions && portions <= maxPortions ? portions : null;
};
