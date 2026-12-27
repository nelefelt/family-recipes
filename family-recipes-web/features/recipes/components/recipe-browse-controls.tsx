"use client";

import { Heart, Search, X } from "lucide-react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { recipeCategoryLabels } from "@/features/recipes/categories";
import { RecipeFilter } from "@/features/recipes/components/recipe-filter";
import {
  countActiveFilters,
  hasSearchOrFilters,
  type RecipeCreator,
  type RecipeSearchCriteria,
} from "@/features/recipes/search/recipe-search";

// Favourites are not built yet. A tap on Favoriter says so instead of silently doing nothing. A fixed toast id
// shows the message once, however often it is tapped.
const showFavoritesComingSoon = () =>
  toast.info("Favoriter kommer snart", {
    id: "coming-soon-favorites",
    description: "Snart kan du spara dina favoritrecept här.",
  });

type RecipeBrowseControlsProps = {
  criteria: RecipeSearchCriteria;
  onChange: (criteria: RecipeSearchCriteria) => void;
  creators: readonly RecipeCreator[];
  // Null while the recipes load.
  resultCount: number | null;
};

// Search, the filter button, the chips of the filters in use and the Recept/Favoriter switch on the start
// page. With nothing searched or chosen, only the search field, the filter button and the switch show.
export const RecipeBrowseControls = ({ criteria, onChange, creators, resultCount }: RecipeBrowseControlsProps) => (
  <div className="flex flex-col gap-3">
    {/* One row of chips for both layouts: under the search field on a phone, under the whole row from sm. */}
    <div className="flex flex-col gap-3 sm:grid sm:grid-cols-[minmax(0,1fr)_16rem] sm:items-center">
      <div className="flex items-center gap-2 sm:gap-2.5">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Sök recept</span>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-muted-foreground"
          />
          <input
            type="search"
            placeholder="Sök recept eller ingrediens"
            autoComplete="off"
            enterKeyHint="search"
            value={criteria.text}
            onChange={(event) => onChange({ ...criteria, text: event.target.value })}
            // 16px text, so iOS does not zoom in. White on Warm White, like the cards below it.
            className="h-12 w-full rounded-full border border-border bg-card pr-4 pl-11 text-base text-foreground shadow-sm shadow-foreground/[0.03] outline-none transition-[border-color,box-shadow] placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 [&::-webkit-search-cancel-button]:hidden"
          />
        </label>
        <RecipeFilter
          criteria={criteria}
          onChange={onChange}
          creators={creators}
          resultCount={resultCount ?? 0}
        />
      </div>

      <ActiveFilters
        criteria={criteria}
        onChange={onChange}
        creators={creators}
        className="sm:order-last sm:col-span-2"
      />

      <div
        role="group"
        aria-label="Visa"
        className="grid h-12 shrink-0 grid-cols-2 rounded-full bg-surface p-1 ring-1 ring-border/60"
      >
        <SegmentButton isActive>Recept</SegmentButton>
        <SegmentButton isActive={false} onClick={showFavoritesComingSoon}>
          <Heart aria-hidden="true" className="size-4" />
          Favoriter
        </SegmentButton>
      </div>
    </div>

    {/* Read out when it changes, so a screen reader hears what each keystroke or chip did. */}
    <p aria-live="polite" aria-atomic="true" className="px-1 pt-1 text-sm text-muted-foreground empty:hidden">
      {resultCount !== null && hasSearchOrFilters(criteria) ? `${resultCount} recept` : ""}
    </p>
  </div>
);

type ActiveFiltersProps = Omit<RecipeBrowseControlsProps, "resultCount"> & { className: string };

// One chip per chosen filter, each with its own ×, and Rensa alla last. Only there while a filter is chosen.
// On a phone the row scrolls sideways under the search field; from sm and up it wraps under the whole row.
const ActiveFilters = ({ criteria, onChange, creators, className }: ActiveFiltersProps) => {
  if (countActiveFilters(criteria) === 0) {
    return null;
  }

  const chips = [
    ...criteria.categories.map((category) => ({
      key: `category-${category}`,
      label: recipeCategoryLabels[category],
      remove: () => onChange({ ...criteria, categories: criteria.categories.filter((chosen) => chosen !== category) }),
    })),
    ...criteria.createdBy.flatMap((id) => {
      const creator = creators.find((known) => known.id === id);
      return creator
        ? [
            {
              key: `created-by-${id}`,
              label: creator.name,
              remove: () => onChange({ ...criteria, createdBy: criteria.createdBy.filter((chosen) => chosen !== id) }),
            },
          ]
        : [];
    }),
  ];

  return (
    <ul
      aria-label="Valda filter"
      className={cn(
        "-mx-4 flex items-center gap-1.5 overflow-x-auto px-4 py-1.5 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:py-0",
        className,
      )}
    >
      {chips.map((chip) => (
        <li
          key={chip.key}
          className="inline-flex h-8 shrink-0 items-center gap-0.5 rounded-full bg-secondary pr-1 pl-3 text-[13px] font-medium whitespace-nowrap text-primary"
        >
          {chip.label}
          <button
            type="button"
            aria-label={`Ta bort ${chip.label}`}
            onClick={chip.remove}
            className="relative flex size-6 cursor-pointer items-center justify-center rounded-full outline-none before:absolute before:-inset-2.5 before:content-[''] hover:bg-primary/10 focus-visible:ring-3 focus-visible:ring-ring/40"
          >
            <X aria-hidden="true" className="size-3.5" />
          </button>
        </li>
      ))}
      <li className="shrink-0">
        <button
          type="button"
          onClick={() => onChange({ ...criteria, categories: [], createdBy: [] })}
          className="relative h-8 cursor-pointer rounded-full px-2 text-[13px] font-semibold whitespace-nowrap text-primary outline-none before:absolute before:inset-x-0 before:-inset-y-1.5 before:content-[''] focus-visible:ring-3 focus-visible:ring-ring/40"
        >
          Rensa alla
        </button>
      </li>
    </ul>
  );
};

type SegmentButtonProps = { isActive: boolean; onClick?: () => void; children: ReactNode };

const SegmentButton = ({ isActive, onClick, children }: SegmentButtonProps) => (
  <button
    type="button"
    aria-pressed={isActive}
    onClick={onClick}
    className={cn(
      "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full text-[15px] font-semibold outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/40",
      isActive ? "bg-card text-primary shadow-sm" : "text-muted-foreground hover:text-foreground",
    )}
  >
    {children}
  </button>
);
