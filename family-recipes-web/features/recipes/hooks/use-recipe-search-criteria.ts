"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useState } from "react";
import {
  parseRecipeSearchParams,
  toRecipeSearchParams,
  type RecipeSearchCriteria,
} from "@/features/recipes/search/recipe-search";

const toQuery = (criteria: RecipeSearchCriteria) => toRecipeSearchParams(criteria).toString();

// The search text and filters, kept in the URL so they survive opening a recipe, going back and reloading.
// Each change replaces the history entry instead of adding one, so typing does not fill the back button.
//
// The criteria also live in state, so the search field answers each key at once. When the URL changes some
// other way, such as by the back button, the state follows it.
export const useRecipeSearchCriteria = () => {
  const searchParams = useSearchParams();
  const query = searchParams.toString();
  const [criteria, setCriteriaState] = useState(() => parseRecipeSearchParams(searchParams));
  const [syncedQuery, setSyncedQuery] = useState(query);

  if (query !== syncedQuery) {
    setSyncedQuery(query);
    const fromUrl = parseRecipeSearchParams(searchParams);

    if (toQuery(fromUrl) !== toQuery(criteria)) {
      setCriteriaState(fromUrl);
    }
  }

  const setCriteria = useCallback((next: RecipeSearchCriteria) => {
    setCriteriaState(next);
    const nextQuery = toQuery(next);
    // Next.js keeps useSearchParams in step with replaceState, without a request or a scroll to the top.
    window.history.replaceState(null, "", nextQuery ? `?${nextQuery}` : window.location.pathname);
  }, []);

  return { criteria, setCriteria };
};
