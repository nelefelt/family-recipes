"use client";

import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { maxPortions, minPortions } from "@/features/recipes/portions";

type PortionPickerProps = {
  // How many portions the recipe makes as written.
  recipePortions: number;
  chosen: number;
  onChange: (portions: number) => void;
};

// 44px round buttons in Soft Sage, like the icon tiles. At 1 and 99 a button is inactive: aria-disabled rather
// than disabled, so it keeps focus after the last tap and a screen reader still finds it and hears it is
// unavailable.
const stepButtonClassName =
  "size-11 rounded-full aria-disabled:cursor-not-allowed aria-disabled:opacity-40 aria-disabled:hover:bg-secondary";

// "− 4 portioner +" in the heading of the ingredients. Changing it only changes what the page shows (ADR 0009).
export const PortionPicker = ({ recipePortions, chosen, onChange }: PortionPickerProps) => {
  const isScaled = chosen !== recipePortions;
  const atMin = chosen <= minPortions;
  const atMax = chosen >= maxPortions;
  const step = (by: number) => {
    const next = chosen + by;
    if (next >= minPortions && next <= maxPortions) onChange(next);
  };

  return (
    <div role="group" aria-label="Portioner" className="flex items-center gap-1">
      <Button
        type="button"
        variant="secondary"
        aria-label="Färre portioner"
        aria-disabled={atMin || undefined}
        onClick={() => step(-1)}
        className={stepButtonClassName}
      >
        <Minus aria-hidden="true" className="size-[18px]" />
      </Button>
      {/* Read out after each tap: "6 portioner, omräknat från 4". */}
      <p aria-live="polite" aria-atomic="true" className="min-w-24 text-center text-base text-foreground tabular-nums">
        <span className="font-semibold">{chosen}</span> portioner
        {isScaled ? <span className="sr-only">, omräknat från {recipePortions}</span> : null}
      </p>
      <Button
        type="button"
        variant="secondary"
        aria-label="Fler portioner"
        aria-disabled={atMax || undefined}
        onClick={() => step(1)}
        className={stepButtonClassName}
      >
        <Plus aria-hidden="true" className="size-[18px]" />
      </Button>
    </div>
  );
};
