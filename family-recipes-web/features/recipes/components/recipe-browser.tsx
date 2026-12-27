"use client";

import { useMemo, type ReactNode } from "react";
import { RecipeBrowseControls } from "@/features/recipes/components/recipe-browse-controls";
import { RecipeList } from "@/features/recipes/components/recipe-list";
import { useRecipes } from "@/features/recipes/hooks/use-recipes";
import { useRecipeSearchCriteria } from "@/features/recipes/hooks/use-recipe-search-criteria";
import {
  emptyRecipeSearchCriteria,
  listRecipeCreators,
  searchRecipes,
  withKnownCreators,
} from "@/features/recipes/search/recipe-search";

// The start page's list with its search and filters. The criteria live in the URL; the matching runs here,
// in the browser, over the recipes already fetched.
export const RecipeBrowser = ({ heading }: { heading: ReactNode }) => {
  const { criteria: urlCriteria, setCriteria } = useRecipeSearchCriteria();
  const { data: recipes } = useRecipes();
  const creators = useMemo(() => listRecipeCreators(recipes ?? []), [recipes]);
  // Until the recipes are here nobody is known, so family members from the URL are kept until then.
  const criteria = recipes ? withKnownCreators(urlCriteria, creators) : urlCriteria;
  const results = useMemo(() => (recipes ? searchRecipes(recipes, criteria) : null), [recipes, criteria]);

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

      <RecipeList results={results} onClearSearch={() => setCriteria(emptyRecipeSearchCriteria)} />
    </>
  );
};
