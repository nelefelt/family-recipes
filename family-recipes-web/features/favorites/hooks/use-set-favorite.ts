"use client";

import { useMsal } from "@azure/msal-react";
import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getAccessToken } from "@/features/auth/lib/get-access-token";
import { setFavorite } from "@/features/favorites/api/favorites";
import { favoriteKeys, favoriteMutationKey } from "@/features/favorites/favorite-keys";
import { useFavoritesKey } from "@/features/favorites/hooks/use-favorites";
import { RecipeRequestError } from "@/features/recipes/api/recipe-request-error";
import { recipeKeys } from "@/features/recipes/recipe-keys";

export type SetFavoriteVariables = { recipeId: number; isFavorite: boolean };

type SetFavoriteContext = { sequence: number };

// The latest tap per recipe, shared by every heart that uses the same QueryClient. A WeakMap keyed by the client
// keeps the numbers out of module state that would outlive the client, such as between tests.
const latestTaps = new WeakMap<QueryClient, { next: number; byRecipe: Map<number, number> }>();

const tapsFor = (queryClient: QueryClient) => {
  let taps = latestTaps.get(queryClient);

  if (!taps) {
    taps = { next: 0, byRecipe: new Map() };
    latestTaps.set(queryClient, taps);
  }

  return taps;
};

const withFavorite = (ids: number[] | undefined, recipeId: number, isFavorite: boolean) => {
  if (ids === undefined) return ids;
  const without = ids.filter((id) => id !== recipeId);
  return isFavorite ? [...without, recipeId] : without;
};

// Marks or unmarks a recipe as a favourite. The heart changes at once (an optimistic update), and the request
// follows:
// - Every favourite request shares one scope, so React Query sends them one at a time, in the order they were
//   made, from every heart on the page. The last tap is always the last request.
// - Only the latest tap on a recipe may undo itself. If an older request fails, a later tap on the same recipe is
//   still queued and decides the result, so the older one changes nothing and shows nothing.
// - An undo touches only its own recipe, never the whole list, so taps on other recipes stay.
// - Once no favourite request is left, the list is fetched again, so the cache ends up as the server has it.
export const useSetFavorite = () => {
  const { instance, accounts } = useMsal();
  const queryClient = useQueryClient();
  const queryKey = useFavoritesKey();

  return useMutation<void, Error, SetFavoriteVariables, SetFavoriteContext>({
    mutationKey: favoriteMutationKey,
    scope: { id: "favorites" },
    mutationFn: async ({ recipeId, isFavorite }) => {
      const accessToken = await getAccessToken(instance, accounts);

      return setFavorite(recipeId, isFavorite, accessToken);
    },
    // Runs at the tap, even while earlier requests are still queued, and without awaiting anything: the heart has
    // changed before the click handler returns, so a quick second tap reads the new state.
    onMutate: ({ recipeId, isFavorite }) => {
      const taps = tapsFor(queryClient);
      const sequence = ++taps.next;
      taps.byRecipe.set(recipeId, sequence);

      // A fetch already on its way would answer with the list from before this tap. Cancel it and keep the data,
      // instead of the default, which would put back the data from before that fetch, without this tap.
      void queryClient.cancelQueries({ queryKey }, { revert: false, silent: true });
      queryClient.setQueryData<number[]>(queryKey, (ids) => withFavorite(ids, recipeId, isFavorite));

      return { sequence };
    },
    onError: (error, { recipeId, isFavorite }, context) => {
      if (context === undefined || tapsFor(queryClient).byRecipe.get(recipeId) !== context.sequence) {
        return;
      }

      const recipeIsGone = error instanceof RecipeRequestError && error.status === 404;

      if (recipeIsGone) {
        // Someone deleted the recipe. Fetching the recipes again takes its card away.
        void queryClient.invalidateQueries({ queryKey: recipeKeys.all });
      }

      // Unmarking a recipe that no longer exists already reached its goal: nothing to undo or report.
      if (recipeIsGone && !isFavorite) {
        return;
      }

      queryClient.setQueryData<number[]>(queryKey, (ids) => withFavorite(ids, recipeId, !isFavorite));
      toast.error(error.message, { id: `favorite-error-${recipeId}` });
    },
    onSettled: async () => {
      // This mutation still counts itself until onSettled has finished.
      if (queryClient.isMutating({ mutationKey: favoriteMutationKey }) === 1) {
        await queryClient.invalidateQueries({ queryKey: favoriteKeys.all });
      }
    },
  });
};
