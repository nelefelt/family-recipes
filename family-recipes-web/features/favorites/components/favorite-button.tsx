"use client";

import { Heart } from "lucide-react";
import { useState, type MouseEvent } from "react";
import { cn } from "cn";
import { useFavorites } from "@/features/favorites/hooks/use-favorites";
import { useSetFavorite } from "@/features/favorites/hooks/use-set-favorite";

type FavoriteButtonProps = {
  recipeId: number;
  recipeTitle: string;
  // card: 40px on the card's photo. page: 44px in the recipe page's top bar, beside Redigera.
  variant: "card" | "page";
  // Called after a tap that unmarks the recipe, such as to offer Ångra in the Favoriter view.
  onUnfavorite?: () => void;
};

// The heart that marks a recipe as the signed-in member's own favourite. Outline when it is not one, filled in
// Deep Forest when it is. It shows nothing until the favourites have loaded: an empty heart would claim "not a
// favourite" before anyone knows.
export const FavoriteButton = ({ recipeId, recipeTitle, variant, onUnfavorite }: FavoriteButtonProps) => {
  const { data: favoriteIds } = useFavorites();
  const setFavoriteMutation = useSetFavorite();
  // Counts this button's taps. The heart is keyed by it, so the short zoom plays again on each tap, and not
  // when a list of hearts first appears.
  const [tapCount, setTapCount] = useState(0);

  if (favoriteIds === undefined) {
    return null;
  }

  const isFavorite = favoriteIds.includes(recipeId);

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    // On a card the button sits beside the card's link, not inside it. This keeps a tap from ever opening the
    // recipe, even if that changes.
    event.preventDefault();
    event.stopPropagation();

    setTapCount((count) => count + 1);
    setFavoriteMutation.mutate({ recipeId, isFavorite: !isFavorite });

    if (isFavorite) {
      onUnfavorite?.();
    }
  };

  return (
    <button
      type="button"
      aria-pressed={isFavorite}
      // The name stays the same and aria-pressed says whether it is on, so a screen reader hears "pressed".
      aria-label={variant === "card" ? `Favorit: ${recipeTitle}` : "Favorit"}
      onClick={handleClick}
      className={cn(
        "relative flex shrink-0 cursor-pointer items-center justify-center rounded-full text-primary shadow-sm outline-none transition-[background-color,scale] focus-visible:ring-3 focus-visible:ring-ring/40 active:scale-95 motion-reduce:transition-none",
        variant === "card"
          ? // White over the photo, slightly see-through, so the heart shows on light and dark photos alike.
            // The pseudo-element widens the touch target to 48px around the 40px button.
            "size-10 bg-card/95 before:absolute before:-inset-1 before:content-[''] hover:bg-card"
          : "size-11 bg-card ring-1 ring-border/70 hover:bg-secondary",
      )}
    >
      <Heart
        key={tapCount}
        aria-hidden="true"
        className={cn(
          "size-5",
          isFavorite ? "fill-current" : "fill-transparent",
          tapCount > 0 && "motion-safe:animate-in motion-safe:zoom-in-75 motion-safe:duration-150",
        )}
      />
    </button>
  );
};
