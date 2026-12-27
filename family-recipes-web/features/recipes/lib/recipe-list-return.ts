// Brings "Alla recept" on a recipe page back to the list as it was left: the same search, the same filters,
// the same scroll position. Kept in sessionStorage, so it is per tab and gone when the tab closes.
//
// A recipe opened any other way, such as from a shared link, has nothing stored for it, and "Alla recept"
// leads to the unfiltered start page.

const storageKey = "recipe-list-return";

type ListReturn = {
  recipeId: number;
  // The list's path and query, such as /?category=Fish.
  href: string;
  scrollY: number;
  // Set by "Alla recept", taken by the list once it has drawn its recipes.
  restoreScroll: boolean;
};

const read = (): ListReturn | null => {
  try {
    const stored = window.sessionStorage.getItem(storageKey);
    return stored ? (JSON.parse(stored) as ListReturn) : null;
  } catch {
    return null;
  }
};

const write = (value: ListReturn) => {
  try {
    window.sessionStorage.setItem(storageKey, JSON.stringify(value));
  } catch {
    // Storage can be full or blocked. "Alla recept" then leads to the unfiltered list, which is fine.
  }
};

const currentHref = () => `${window.location.pathname}${window.location.search}`;

// When a recipe card is opened from the list.
export const rememberListPosition = (recipeId: number) =>
  write({ recipeId, href: currentHref(), scrollY: window.scrollY, restoreScroll: false });

// Where "Alla recept" on this recipe's page leads. Only a path on this site is ever returned.
export const getListReturnHref = (recipeId: number) => {
  const stored = read();
  return stored?.recipeId === recipeId && stored.href.startsWith("/") && !stored.href.startsWith("//")
    ? stored.href
    : "/";
};

// When "Alla recept" is followed: the list should put the scroll position back.
export const requestListScrollRestore = (recipeId: number) => {
  const stored = read();

  if (stored?.recipeId === recipeId) {
    write({ ...stored, restoreScroll: true });
  }
};

// The scroll position to put back, once, if this list is the one "Alla recept" led to.
export const takeListScrollRestore = (): number | null => {
  const stored = read();

  if (!stored?.restoreScroll) {
    return null;
  }

  write({ ...stored, restoreScroll: false });
  return stored.href === currentHref() ? stored.scrollY : null;
};
