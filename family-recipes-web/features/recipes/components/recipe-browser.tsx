"use client";

import { useCallback, useMemo, type ReactNode } from "react";
import { toast } from "sonner";
import { useFavorites } from "@/features/favorites/hooks/use-favorites";
import { useSetFavorite } from "@/features/favorites/hooks/use-set-favorite";
import { RecipeBrowseControls } from "@/features/recipes/components/recipe-browse-controls";
import { RecipeList } from "@/features/recipes/components/recipe-list";
import { useRecipes } from "@/features/recipes/hooks/use-recipes";
import { useRecipeSearchCriteria } from "@/features/recipes/hooks/use-recipe-search-criteria";
import {
  emptyRecipeSearchCriteria,
  listRecipeCreators,
  recipesInView,
  searchRecipes,
  withKnownCreators,
} from "@/features/recipes/search/recipe-search";
import type { RecipeResponse } from "@/features/recipes/types/recipe";
import { toastTitleMaxLength, truncateText } from "@/lib/truncate-text";

// The start page's list with its Recept/Favoriter switch, search and filters. The criteria live in the URL; the
// matching runs here, in the browser, over the recipes and favourites already fetched.
export const RecipeBrowser = ({ heading }: { heading: ReactNode }) => {
  const { criteria: urlCriteria, setCriteria } = useRecipeSearchCriteria();
  const { data: recipes } = useRecipes();
  const favorites = useFavorites();
  const setFavoriteMutation = useSetFavorite();
  // From every recipe, whichever view is chosen, so nobody disappears from the filter when the view changes.
  const creators = useMemo(() => listRecipeCreators(recipes ?? []), [recipes]);
  // Until the recipes are here nobody is known, so family members from the URL are kept until then.
  const criteria = recipes ? withKnownCreators(urlCriteria, creators) : urlCriteria;
  const isFavoritesView = criteria.view === "favorites";
  const favoriteIds = favorites.data;
  // The Favoriter view waits for the favourites as well, so it never flashes "Inga favoriter än".
  const viewRecipes = useMemo(() => {
    if (!recipes || (isFavoritesView && !favoriteIds)) return null;
    return recipesInView(recipes, criteria.view, favoriteIds ?? []);
  }, [recipes, isFavoritesView, criteria.view, favoriteIds]);
  const results = useMemo(() => (viewRecipes ? searchRecipes(viewRecipes, criteria) : null), [viewRecipes, criteria]);

  // In the Favoriter view an unmarked recipe leaves the list at once. Ångra marks it again through the same
  // queue as every heart, so it works even before the first request has finished.
  const { mutate: setFavorite } = setFavoriteMutation;
  const offerUndo = useCallback(
    (recipe: RecipeResponse) =>
      toast("Borttagen från favoriter", {
        id: `favorite-removed-${recipe.id}`,
        description: truncateText(recipe.title, toastTitleMaxLength),
        duration: 6000,
        action: { label: "Ångra", onClick: () => setFavorite({ recipeId: recipe.id, isFavorite: true }) },
      }),
    [setFavorite],
  );

  return (
    <>
      <div className="flex flex-col gap-5">
        {heading}
        <RecipeBrowseControls
          criteria={criteria}
          onChange={setCriteria}
          creators={creators}
          resultCount={results?.length ?? null}
        />
      </div>

      <RecipeList
        view={criteria.view}
        results={results}
        hasFavorites={(viewRecipes?.length ?? 0) > 0}
        favoritesError={isFavoritesView ? favorites.error : null}
        onRetryFavorites={() => void favorites.refetch()}
        isRetryingFavorites={favorites.isRefetching}
        onUnfavorite={isFavoritesView ? offerUndo : undefined}
        // Keeps the view: "Rensa sökning och filter" clears what narrows the list, not which list it is.
        onClearSearch={() => setCriteria({ ...emptyRecipeSearchCriteria, view: criteria.view })}
        onShowAllRecipes={() => setCriteria(emptyRecipeSearchCriteria)}
      />
    </>
  );
};
