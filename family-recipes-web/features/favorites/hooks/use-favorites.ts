"use client";

import { useMsal } from "@azure/msal-react";
import { useQuery } from "@tanstack/react-query";
import { getAccessToken } from "@/features/auth/lib/get-access-token";
import { getFavorites } from "@/features/favorites/api/favorites";
import { favoriteKeys } from "@/features/favorites/favorite-keys";

// The cache key of the signed-in account's favourites.
export const useFavoritesKey = () => {
  const { instance, accounts } = useMsal();
  const account = instance.getActiveAccount() ?? accounts[0];

  return favoriteKeys.forAccount(account?.homeAccountId);
};

// The ids of the signed-in member's favourite recipes. The heart on a card, the heart on the recipe page and the
// Favoriter view all read this one entry, so they can never disagree.
export const useFavorites = () => {
  const { instance, accounts } = useMsal();
  const queryKey = useFavoritesKey();

  return useQuery({
    queryKey,
    queryFn: async () => {
      const accessToken = await getAccessToken(instance, accounts);

      return getFavorites(accessToken);
    },
  });
};
