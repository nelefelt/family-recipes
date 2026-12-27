// Favourites are personal, so their cache entry carries the signed-in account. A new sign-in can then never read
// the entry of the account before it, even if the cache were not cleared on sign-out.
export const favoriteKeys = {
  all: ["favorites"] as const,
  forAccount: (homeAccountId: string | undefined) => ["favorites", homeAccountId] as const,
};

// Every favourite mutation carries this key, so the app can tell whether any is still running.
export const favoriteMutationKey = ["favorite"] as const;
