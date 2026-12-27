"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useState } from "react";
import { parsePortions } from "@/features/recipes/portions";

const portionsParam = "portions";

// The portions chosen on the recipe page, kept in the URL (?portions=6, ADR 0009): they survive a reload on a
// phone that slept mid-cooking, and a plain link to the recipe always shows it as written. Each change
// replaces the history entry, so the back button still leads back to the list.
//
// Like the search criteria, the choice also lives in state, so a tap shows at once; when the URL changes some
// other way, such as by the back button, the state follows it. An invalid value, or any value on a recipe that
// does not say how many portions it makes, shows the recipe as written.
export const useChosenPortions = (recipePortions: number | null) => {
  const searchParams = useSearchParams();
  const fromUrl = parsePortions(searchParams.get(portionsParam));
  const [chosenState, setChosenState] = useState(fromUrl);
  const [syncedFromUrl, setSyncedFromUrl] = useState(fromUrl);

  if (fromUrl !== syncedFromUrl) {
    setSyncedFromUrl(fromUrl);
    setChosenState(fromUrl);
  }

  const setChosen = useCallback(
    (next: number) => {
      const params = new URLSearchParams(window.location.search);

      if (next === recipePortions) {
        params.delete(portionsParam);
      } else {
        params.set(portionsParam, String(next));
      }

      setChosenState(next === recipePortions ? null : next);
      const query = params.toString();
      // Next.js keeps useSearchParams in step with replaceState, without a request or a scroll to the top.
      window.history.replaceState(null, "", query ? `?${query}` : window.location.pathname);
    },
    [recipePortions],
  );

  return { chosen: recipePortions === null ? null : (chosenState ?? recipePortions), setChosen };
};
