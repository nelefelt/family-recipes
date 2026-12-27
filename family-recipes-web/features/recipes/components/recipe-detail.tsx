"use client";

import { ArrowLeft, CircleAlert } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { FavoriteButton } from "@/features/favorites/components/favorite-button";
import { RecipeRequestError } from "@/features/recipes/api/recipe-request-error";
import { DeleteRecipeButton, EditRecipeLink } from "@/features/recipes/components/recipe-actions";
import { RecipeView } from "@/features/recipes/components/recipe-view";
import { useChosenPortions } from "@/features/recipes/hooks/use-chosen-portions";
import { useRecipe } from "@/features/recipes/hooks/use-recipe";
import { getListReturnHref, requestListScrollRestore } from "@/features/recipes/lib/recipe-list-return";
import { parseRecipeSearchParams } from "@/features/recipes/search/recipe-search";
import { useCurrentUser } from "@/features/users/hooks/use-current-user";

// Where "Alla recept" leads is set before this page opens and does not change while it is open.
const subscribeToNothing = () => () => {};

interface RecipeDetailProps {
  recipeId: number;
}

export const RecipeDetail = ({ recipeId }: RecipeDetailProps) => {
  const { data: recipe, error, isPending, isRefetching, refetch } = useRecipe(recipeId);
  const { data: currentUser } = useCurrentUser();
  const { chosen: chosenPortions, setChosen: setChosenPortions } = useChosenPortions(recipe?.portions ?? null);
  const isOwner = recipe !== undefined && currentUser?.id === recipe.createdByUserId;
  // sessionStorage is only in the browser, so the server and the first render use the unfiltered list.
  const listHref = useSyncExternalStore(
    subscribeToNothing,
    () => getListReturnHref(recipeId),
    () => "/",
  );
  // Named after the list it leads back to.
  const listLabel =
    parseRecipeSearchParams(new URL(listHref, "http://localhost").searchParams).view === "favorites"
      ? "Favoriter"
      : "Alla recept";

  let content: ReactNode;

  if (isPending) {
    content = (
      <div aria-busy="true" className="flex flex-col gap-4">
        <span className="sr-only">Laddar recept...</span>
        <div aria-hidden="true" className="flex flex-col gap-3">
          <div className="h-10 w-2/3 animate-pulse rounded-lg bg-muted" />
          <div className="h-4 w-full animate-pulse rounded-lg bg-muted" />
          <div className="h-3 w-1/3 animate-pulse rounded-lg bg-muted" />
        </div>
        <div aria-hidden="true" className="h-48 animate-pulse rounded-3xl bg-card ring-1 ring-border/50" />
        <div aria-hidden="true" className="h-56 animate-pulse rounded-3xl bg-card ring-1 ring-border/50" />
      </div>
    );
  } else if (error instanceof RecipeRequestError && error.status === 404) {
    content = (
      <div className="flex flex-col items-start gap-3 rounded-3xl bg-card px-6 py-10 shadow-sm ring-1 ring-border/50">
        <h1 className="font-heading text-3xl font-medium tracking-tight text-foreground">Receptet finns inte</h1>
        <p className="text-sm text-muted-foreground">Det kan ha tagits bort, eller så är länken fel.</p>
        <Button asChild className="h-11 rounded-xl px-4">
          <Link href="/">Till recepten</Link>
        </Button>
      </div>
    );
  } else if (error || recipe === undefined) {
    content = (
      <div
        role="alert"
        className="flex flex-col items-start gap-3 rounded-2xl border border-destructive/15 bg-destructive-surface px-4 py-4 text-sm text-destructive"
      >
        <p className="flex items-start gap-2.5">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {error?.message ?? "Receptet kunde inte hämtas. Försök igen."}
        </p>
        <Button
          type="button"
          variant="outline"
          onClick={() => void refetch()}
          disabled={isRefetching}
          className="h-10 rounded-xl px-4"
        >
          Försök igen
        </Button>
      </div>
    );
  } else {
    content = (
      <>
        <RecipeView recipe={recipe} chosenPortions={chosenPortions} onPortionsChange={setChosenPortions} />
        {isOwner ? <DeleteRecipeButton recipeId={recipe.id} recipeTitle={recipe.title} /> : null}
      </>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex h-11 items-center justify-between gap-3">
        {/* Back to the list with the search and filters it had, and its scroll position. */}
        <Link
          href={listHref}
          scroll={false}
          onClick={() => requestListScrollRestore(recipeId)}
          className="-ml-2.5 inline-flex h-11 items-center gap-1.5 rounded-full pr-3 pl-2.5 text-sm font-medium text-foreground outline-none transition-colors hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/40"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {listLabel}
        </Link>
        {recipe ? (
          <div className="flex items-center gap-2">
            {/* For everyone. Editing stays with the recipe's creator. */}
            <FavoriteButton recipeId={recipe.id} recipeTitle={recipe.title} variant="page" />
            {isOwner ? <EditRecipeLink recipeId={recipe.id} /> : null}
          </div>
        ) : null}
      </div>
      {content}
    </div>
  );
};
