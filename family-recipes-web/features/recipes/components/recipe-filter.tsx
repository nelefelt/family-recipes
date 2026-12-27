"use client";

import { SlidersHorizontal, X } from "lucide-react";
import { cn } from "cn";
import { Dialog as DialogPrimitive, Popover as PopoverPrimitive } from "radix-ui";
import { forwardRef, useState, type ComponentProps } from "react";
import { recipeCategoryGroups, recipeCategoryLabels, sortRecipeCategories } from "@/features/recipes/categories";
import { CategoryChip, ChipGroup } from "@/features/recipes/components/category-chip";
import {
  countActiveFilters,
  toggleValue,
  type RecipeCreator,
  type RecipeSearchCriteria,
} from "@/features/recipes/search/recipe-search";
import { useMediaQuery } from "@/lib/use-media-query";

type RecipeFilterProps = {
  criteria: RecipeSearchCriteria;
  onChange: (criteria: RecipeSearchCriteria) => void;
  // From the unfiltered list, so nobody disappears while filtering.
  creators: readonly RecipeCreator[];
  // How many recipes the current search and filters show.
  resultCount: number;
};

// The round filter button beside the search field. On a phone it opens a sheet from the bottom, from sm and up
// a popover under the button. Both hold the same chips, and the list behind them updates with every tap.
export const RecipeFilter = (props: RecipeFilterProps) => {
  const isDesktop = useMediaQuery("(min-width: 40rem)");
  const [isOpen, setIsOpen] = useState(false);
  const activeCount = countActiveFilters(props.criteria);

  if (isDesktop) {
    return (
      <PopoverPrimitive.Root open={isOpen} onOpenChange={setIsOpen}>
        <PopoverPrimitive.Trigger asChild>
          <FilterButton activeCount={activeCount} />
        </PopoverPrimitive.Trigger>
        <PopoverPrimitive.Portal>
          <PopoverPrimitive.Content
            align="end"
            sideOffset={8}
            collisionPadding={16}
            aria-label="Filter"
            className="z-50 flex max-h-(--radix-popover-content-available-height) w-[25rem] flex-col overflow-hidden rounded-3xl bg-popover text-popover-foreground shadow-[0_0_0_1px_var(--border),0_12px_32px_rgb(32_38_32/0.14)] outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95"
          >
            <div className="min-h-0 overflow-y-auto p-5">
              <FilterGroups {...props} />
            </div>
            <div className="flex items-center justify-between border-t border-border px-5 py-3">
              <ClearButton {...props} />
              <span className="text-sm text-muted-foreground">{props.resultCount} recept</span>
            </div>
          </PopoverPrimitive.Content>
        </PopoverPrimitive.Portal>
      </PopoverPrimitive.Root>
    );
  }

  return (
    <DialogPrimitive.Root open={isOpen} onOpenChange={setIsOpen}>
      <DialogPrimitive.Trigger asChild>
        <FilterButton activeCount={activeCount} />
      </DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-foreground/40 duration-150 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
        {/* At most 85% of the screen: the chips scroll between a header and a footer that always show. */}
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] flex-col rounded-t-[28px] bg-card text-card-foreground shadow-lg outline-none duration-200 data-open:animate-in data-open:slide-in-from-bottom data-closed:animate-out data-closed:slide-out-to-bottom"
        >
          <div className="px-5 pt-2.5">
            <div aria-hidden="true" className="mx-auto h-1 w-10 rounded-full bg-border" />
            <div className="mt-3.5 flex items-center justify-between">
              <DialogPrimitive.Title className="font-heading text-2xl font-medium tracking-tight text-foreground">
                Filter
              </DialogPrimitive.Title>
              <DialogPrimitive.Close className="relative flex size-9 cursor-pointer items-center justify-center rounded-full bg-surface text-foreground outline-none before:absolute before:-inset-1 before:content-[''] focus-visible:ring-3 focus-visible:ring-ring/40">
                <X aria-hidden="true" className="size-[18px]" />
                <span className="sr-only">Stäng</span>
              </DialogPrimitive.Close>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-5 pb-2">
            <FilterGroups {...props} />
          </div>
          <div className="flex items-center gap-3 px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <ClearButton {...props} />
            <DialogPrimitive.Close className="h-[52px] flex-1 cursor-pointer rounded-full bg-primary text-base font-semibold text-primary-foreground outline-none transition-colors hover:bg-primary-hover focus-visible:ring-3 focus-visible:ring-ring/40">
              Visa {props.resultCount} recept
            </DialogPrimitive.Close>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
};

type FilterButtonProps = ComponentProps<"button"> & { activeCount: number };

// A ref and the rest of the props, so the dialog or popover trigger can open it and give focus back to it.
const FilterButton = forwardRef<HTMLButtonElement, FilterButtonProps>(({ activeCount, className, ...props }, ref) => (
  <button
    ref={ref}
    type="button"
    aria-label={activeCount > 0 ? `Filter, ${activeCount} valda` : "Filter"}
    className={cn(
      "relative flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-full bg-card text-primary shadow-sm shadow-foreground/[0.03] outline-none transition-shadow focus-visible:ring-3 focus-visible:ring-ring/40",
      activeCount > 0 ? "ring-[1.5px] ring-primary" : "ring-1 ring-border",
      className,
    )}
    {...props}
  >
    <SlidersHorizontal aria-hidden="true" className="size-5" />
    {activeCount > 0 ? (
      <span
        aria-hidden="true"
        className="absolute -top-0.5 -right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-primary px-1 text-[11px] font-semibold text-primary-foreground"
      >
        {activeCount}
      </span>
    ) : null}
  </button>
));
FilterButton.displayName = "FilterButton";

const ClearButton = ({ criteria, onChange }: RecipeFilterProps) => (
  // Never disabled: with nothing to clear it is grey and does nothing.
  <button
    type="button"
    onClick={() => onChange({ ...criteria, categories: [], createdBy: [] })}
    className={cn(
      "relative h-12 cursor-pointer rounded-full px-3 text-[15px] font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
      countActiveFilters(criteria) > 0 ? "text-primary" : "text-muted-foreground",
    )}
  >
    Rensa
  </button>
);

const FilterGroups = ({ criteria, onChange, creators }: RecipeFilterProps) => (
  <div className="flex flex-col gap-5">
    {recipeCategoryGroups.map((group) => (
      <ChipGroup key={group.id} id={`recipe-filter-${group.id}`} label={group.label}>
        {group.categories.map((category) => (
          <CategoryChip
            key={category}
            isSelected={criteria.categories.includes(category)}
            onToggle={() =>
              onChange({ ...criteria, categories: sortRecipeCategories(toggleValue(criteria.categories, category)) })
            }
          >
            {recipeCategoryLabels[category]}
          </CategoryChip>
        ))}
      </ChipGroup>
    ))}
    {/* One name filters nothing, so the group only shows when at least two family members have recipes. */}
    {creators.length >= 2 ? (
      <ChipGroup id="recipe-filter-created-by" label="Skapad av">
        {creators.map((creator) => (
          <CategoryChip
            key={creator.id}
            isSelected={criteria.createdBy.includes(creator.id)}
            onToggle={() => onChange({ ...criteria, createdBy: toggleValue(criteria.createdBy, creator.id) })}
          >
            {creator.name}
          </CategoryChip>
        ))}
      </ChipGroup>
    ) : null}
  </div>
);
