"use client";

import { Heart, Search } from "lucide-react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { cn } from "cn";

// Search and the Recept/Favoriter switch on the start page. Neither is built yet. Until they are, the search
// field is read-only, so no keyboard opens for nothing, and a tap on it or on Favoriter says the feature is on
// its way instead of silently doing nothing. A fixed toast id shows the message once, however often it is tapped.
const showComingSoon = (feature: "search" | "favorites") =>
  toast.info(feature === "search" ? "Sökningen kommer snart" : "Favoriter kommer snart", {
    id: `coming-soon-${feature}`,
    description:
      feature === "search"
        ? "Till dess hittar du alla recept i listan nedan."
        : "Snart kan du spara dina favoritrecept här.",
  });

export const RecipeBrowseControls = () => (
  <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
    <label className="relative flex-1">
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
        readOnly
        aria-describedby="recipe-search-status"
        onClick={() => showComingSoon("search")}
        onKeyDown={(event) => {
          // Typing or Enter, not Tab or Shift on the way past.
          if (event.key.length === 1 || event.key === "Enter") showComingSoon("search");
        }}
        // 16px text, so iOS does not zoom in. White on Warm White, like the cards below it.
        className="h-12 w-full rounded-full border border-border bg-card pr-4 pl-11 text-base text-foreground shadow-sm shadow-foreground/[0.03] outline-none transition-[border-color,box-shadow] placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/15 [&::-webkit-search-cancel-button]:hidden"
      />
    </label>
    {/* Outside the label, so it describes the field without becoming part of its name. */}
    <span id="recipe-search-status" className="sr-only">
      Kommer snart
    </span>

    <div
      role="group"
      aria-label="Visa"
      className="grid h-12 shrink-0 grid-cols-2 rounded-full bg-surface p-1 ring-1 ring-border/60 sm:w-64"
    >
      <SegmentButton isActive>Recept</SegmentButton>
      <SegmentButton isActive={false} onClick={() => showComingSoon("favorites")}>
        <Heart aria-hidden="true" className="size-4" />
        Favoriter
      </SegmentButton>
    </div>
  </div>
);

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
