"use client";

import { ChefHat, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";

// After this long the API or its database is most likely waking up, which can take up to a minute.
export const SLOW_START_DELAY_MS = 5000;

export const AppLoadingScreen = () => {
  const [isSlow, setIsSlow] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setIsSlow(true), SLOW_START_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div role="status" className="flex min-h-dvh flex-1 flex-col items-center justify-center gap-5 px-6">
      <div className="flex size-14 items-center justify-center rounded-2xl bg-secondary text-primary">
        <ChefHat aria-hidden="true" className="size-7" />
      </div>
      <Loader2 aria-hidden="true" className="size-5 animate-spin text-muted-foreground" />
      {isSlow ? (
        <p className="max-w-xs text-center text-sm text-muted-foreground">
          Appen startar. Det kan ta upp till en minut.
        </p>
      ) : (
        <span className="sr-only">Laddar...</span>
      )}
    </div>
  );
};
