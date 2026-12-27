"use client";

import { ChefHat, CircleAlert, Heart, Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { FavoriteButton } from "@/features/favorites/components/favorite-button";
import { RecipeCard } from "@/features/recipes/components/recipe-card";
import { useRecipes } from "@/features/recipes/hooks/use-recipes";
import { rememberListPosition, takeListScrollRestore } from "@/features/recipes/lib/recipe-list-return";
import type { RecipeView } from "@/features/recipes/search/recipe-search";
import type { RecipeResponse } from "@/features/recipes/types/recipe";

const skeletonCount = 3;
const gridClassName = "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3";

type RecipeListProps = {
  view: RecipeView;
  // The recipes the search and filters let through, in the order to show them. Null while loading.
  results: RecipeResponse[] | null;
  // In the Favoriter view: whether the member has any favourite at all, before search and filters.
  hasFavorites: boolean;
  // Only in the Favoriter view, which cannot show anything without the favourites.
  favoritesError: Error | null;
  onRetryFavorites: () => void;
  isRetryingFavorites: boolean;
  // Only in the Favoriter view, where an unmarked recipe leaves the list.
  onUnfavorite?: (recipe: RecipeResponse) => void;
  onClearSearch: () => void;
  onShowAllRecipes: () => void;
};

// Where focus goes after a recipe leaves the Favoriter view: the card that takes its place, or the empty state.
type FocusAfterRemoval = { recipeId: number | null };

export const RecipeList = ({
  view,
  results,
  hasFavorites,
  favoritesError,
  onRetryFavorites,
  isRetryingFavorites,
  onUnfavorite,
  onClearSearch,
  onShowAllRecipes,
}: RecipeListProps) => {
  const { data: recipes, error, isPending, isRefetching, refetch } = useRecipes();
  const hasResults = results !== null;
  const listRef = useRef<HTMLUListElement>(null);
  const emptyHeadingRef = useRef<HTMLHeadingElement>(null);
  const focusAfterRemoval = useRef<FocusAfterRemoval | null>(null);

  // A removed card takes the focus with it, so a keyboard or screen reader user would land at the top of the
  // page. Once the list has redrawn without it, move focus to the next card, or the previous one if it was the
  // last, or the empty state's heading.
  useEffect(() => {
    const pending = focusAfterRemoval.current;

    if (pending === null) {
      return;
    }

    focusAfterRemoval.current = null;
    const card =
      pending.recipeId === null
        ? null
        : listRef.current?.querySelector<HTMLElement>(`[data-recipe-id="${pending.recipeId}"] a`);
    (card ?? emptyHeadingRef.current)?.focus();
  }, [results]);

  const handleUnfavorite = (recipe: RecipeResponse) => {
    const shown = results ?? [];
    const index = shown.findIndex((candidate) => candidate.id === recipe.id);
    const next = shown[index + 1] ?? shown[index - 1] ?? null;
    focusAfterRemoval.current = { recipeId: next?.id ?? null };
    onUnfavorite?.(recipe);
  };

  // Back from a recipe through "Alla recept": once the cards are drawn, put the scroll position back.
  useLayoutEffect(() => {
    if (!hasResults) {
      return;
    }

    const scrollY = takeListScrollRestore();

    if (scrollY !== null) {
      window.scrollTo(0, scrollY);
    }
  }, [hasResults]);

  if (isPending) {
    return (
      <div aria-busy="true" className={gridClassName}>
        <span className="sr-only">Laddar recept...</span>
        {Array.from({ length: skeletonCount }, (_, index) => (
          <div
            key={index}
            aria-hidden="true"
            className="overflow-hidden rounded-3xl bg-card shadow-sm ring-1 ring-border/50"
          >
            <div className="aspect-[16/9] animate-pulse bg-surface" />
            <div className="flex flex-col gap-3 p-5">
              <div className="h-6 w-2/3 animate-pulse rounded-lg bg-muted" />
              <div className="h-4 w-full animate-pulse rounded-lg bg-muted" />
              <div className="h-3 w-1/2 animate-pulse rounded-lg bg-muted" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (error || favoritesError) {
    return (
      <div
        role="alert"
        className="flex flex-col items-start gap-3 rounded-2xl border border-destructive/15 bg-destructive-surface px-4 py-4 text-sm text-destructive"
      >
        <p className="flex items-start gap-2.5">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {(error ?? favoritesError)?.message}
        </p>
        <Button
          type="button"
          variant="outline"
          onClick={() => (error ? void refetch() : onRetryFavorites())}
          disabled={error ? isRefetching : isRetryingFavorites}
          className="h-10 rounded-xl px-4"
        >
          Försök igen
        </Button>
      </div>
    );
  }

  if (view === "favorites" && results !== null && !hasFavorites) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-3xl bg-card px-6 py-12 text-center shadow-sm ring-1 ring-border/50">
        <div className="flex size-14 items-center justify-center rounded-2xl bg-secondary text-primary">
          <Heart aria-hidden="true" className="size-7" />
        </div>
        <div className="flex flex-col gap-1">
          <h3
            ref={emptyHeadingRef}
            tabIndex={-1}
            className="font-heading text-2xl font-medium tracking-tight text-foreground outline-none"
          >
            Inga favoriter än
          </h3>
          <p className="text-sm text-muted-foreground">Tryck på hjärtat på ett recept så hittar du det här.</p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={onShowAllRecipes}
          className="h-11 rounded-full px-5 text-sm font-semibold text-primary"
        >
          Visa alla recept
        </Button>
      </div>
    );
  }

  if (recipes.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-3xl bg-card px-6 py-12 text-center shadow-sm ring-1 ring-border/50">
        <div className="flex size-14 items-center justify-center rounded-2xl bg-secondary text-primary">
          <ChefHat aria-hidden="true" className="size-7" />
        </div>
        <div className="flex flex-col gap-1">
          <h3 className="font-heading text-2xl font-medium tracking-tight text-foreground">Inga recept än</h3>
          <p className="text-sm text-muted-foreground">Lägg till familjens första recept.</p>
        </div>
        <Button asChild className="h-12 rounded-2xl px-5 text-base font-semibold">
          <Link href="/recipes/new">
            <Plus aria-hidden="true" />
            Nytt recept
          </Link>
        </Button>
      </div>
    );
  }

  if (results !== null && results.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-3xl bg-card px-6 py-10 text-center shadow-sm ring-1 ring-border/50">
        <h3
          ref={emptyHeadingRef}
          tabIndex={-1}
          className="font-heading text-2xl font-medium tracking-tight text-foreground outline-none"
        >
          {view === "favorites" ? "Inga favoriter matchar" : "Inga recept matchar"}
        </h3>
        <Button
          type="button"
          variant="outline"
          onClick={onClearSearch}
          className="h-11 rounded-full px-5 text-sm font-semibold text-primary"
        >
          Rensa sökning och filter
        </Button>
      </div>
    );
  }

  return (
    <ul ref={listRef} className={gridClassName}>
      {(results ?? recipes).map((recipe) => (
        // The heart is the link's sibling, not its child: a button inside a link is invalid HTML, and a tap on
        // the heart must never open the recipe. It sits over the top right corner of the card's photo.
        <li key={recipe.id} data-recipe-id={recipe.id} className="relative">
          <Link
            href={`/recipes/${recipe.id}`}
            onClick={() => rememberListPosition(recipe.id)}
            aria-labelledby={`recipe-title-${recipe.id}`}
            className="group block h-full rounded-3xl outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
          >
            <RecipeCard recipe={recipe} />
          </Link>
          <div className="absolute top-3 right-3">
            <FavoriteButton
              recipeId={recipe.id}
              recipeTitle={recipe.title}
              variant="card"
              onUnfavorite={onUnfavorite ? () => handleUnfavorite(recipe) : undefined}
            />
          </div>
        </li>
      ))}
    </ul>
  );
};
