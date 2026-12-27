import { Check } from "lucide-react";
import { cn } from "cn";
import type { ReactNode } from "react";

type CategoryChipProps = {
  isSelected: boolean;
  onToggle: () => void;
  children: ReactNode;
};

// One choice that can be turned on and off: a category in the recipe form, or a category or family member in
// the filter. White with a Mist edge; selected, Soft Sage with a Deep Forest edge and a check, so the choice
// does not rest on colour alone. 36px tall, with an invisible 44px tap area (the gap between rows is 8px).
export const CategoryChip = ({ isSelected, onToggle, children }: CategoryChipProps) => (
  <button
    type="button"
    aria-pressed={isSelected}
    onClick={onToggle}
    className={cn(
      "relative inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-sm font-medium whitespace-nowrap outline-none transition-colors",
      "before:absolute before:inset-x-0 before:-inset-y-1 before:content-['']",
      "focus-visible:ring-3 focus-visible:ring-ring/40",
      isSelected
        ? "bg-secondary text-primary shadow-[inset_0_0_0_1.5px_var(--primary)]"
        : "bg-card text-foreground shadow-[inset_0_0_0_1px_var(--border)] hover:bg-surface",
    )}
  >
    {isSelected ? <Check aria-hidden="true" className="size-3.5" strokeWidth={2.5} /> : null}
    {children}
  </button>
);

type ChipGroupProps = {
  id: string;
  label: string;
  children: ReactNode;
};

// A small grey heading over a wrapping row of chips, named by that heading for screen readers.
export const ChipGroup = ({ id, label, children }: ChipGroupProps) => (
  <div role="group" aria-labelledby={id} className="flex flex-col gap-2.5">
    <p id={id} className="text-[13px] font-semibold text-muted-foreground">
      {label}
    </p>
    <div className="flex flex-wrap gap-2">{children}</div>
  </div>
);
