// Amounts as people write them in Swedish recipes: "2", "1,5", "0.5", "1/2", "1 1/2" and "½".
// The API stores two decimals and needs at least 0.01, so the parsed value is rounded to match.

const unicodeFractions: Record<string, number> = {
  "¼": 1 / 4,
  "½": 1 / 2,
  "¾": 3 / 4,
  "⅓": 1 / 3,
  "⅔": 2 / 3,
  "⅛": 1 / 8,
};

const decimalPattern = /^\d+(?:[.,]\d+)?$/;
const fractionPattern = /^(\d+)\/(\d+)$/;
const mixedNumberPattern = /^(\d+)\s+(\d+)\/(\d+)$/;
const unicodeFractionPattern = /^(\d+)?\s*([¼½¾⅓⅔⅛])$/;

const roundToCents = (value: number) => Math.round(value * 100) / 100;

const toFraction = (numerator: string, denominator: string) => {
  const divisor = Number(denominator);

  return divisor === 0 ? null : Number(numerator) / divisor;
};

const parseUnrounded = (value: string): number | null => {
  if (decimalPattern.test(value)) {
    return Number(value.replace(",", "."));
  }

  const fraction = fractionPattern.exec(value);
  if (fraction) {
    return toFraction(fraction[1], fraction[2]);
  }

  const mixedNumber = mixedNumberPattern.exec(value);
  if (mixedNumber) {
    const part = toFraction(mixedNumber[2], mixedNumber[3]);
    return part === null ? null : Number(mixedNumber[1]) + part;
  }

  const unicodeFraction = unicodeFractionPattern.exec(value);
  if (unicodeFraction) {
    return Number(unicodeFraction[1] ?? 0) + unicodeFractions[unicodeFraction[2]];
  }

  return null;
};

// The amount as a number, or null when the text is not an amount the API accepts.
export const parseAmount = (value: string): number | null => {
  const parsed = parseUnrounded(value.trim().replace(/\s+/g, " "));

  if (parsed === null || !Number.isFinite(parsed)) {
    return null;
  }

  const rounded = roundToCents(parsed);

  return rounded >= 0.01 ? rounded : null;
};
