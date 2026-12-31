"use client";

import { Check, Copy, Share, ShoppingBasket } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

export interface ShoppingListItem {
  id: number;
  // The ingredient as the recipe page shows it, already scaled to the chosen portions.
  text: string;
}

interface ShoppingListButtonProps {
  recipeTitle: string;
  items: ShoppingListItem[];
  // The portions the list is for, or null when the recipe does not say.
  portions: number | null;
}

// Opens the shopping list: every ingredient checked, uncheck what is already at home, then copy the rest.
// Nothing is stored: the checks start over each time the list opens.
export const ShoppingListButton = ({ recipeTitle, items, portions }: ShoppingListButtonProps) => {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        onClick={() => setOpen(true)}
        className="-my-1 h-11 rounded-full px-4 text-sm font-semibold"
      >
        <ShoppingBasket aria-hidden="true" />
        Inköpslista
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        {/* The list scrolls on its own, so the title and the buttons stay in view with a long recipe. */}
        <DialogContent className="gap-4 overflow-hidden">
          <ShoppingList recipeTitle={recipeTitle} items={items} portions={portions} />
        </DialogContent>
      </Dialog>
    </>
  );
};

type CopyState = "idle" | "copied" | "failed";

// Mounted only while the dialog is open, so every opening starts with all ingredients checked.
const ShoppingList = ({ recipeTitle, items, portions }: ShoppingListButtonProps) => {
  const [unchecked, setUnchecked] = useState<ReadonlySet<number>>(() => new Set());
  const [copyState, setCopyState] = useState<CopyState>("idle");
  const canShare = useCanShare();

  const chosen = items.filter((item) => !unchecked.has(item.id));
  const text = chosen.map((item) => item.text).join("\n");
  const noneChosen = chosen.length === 0;

  useEffect(() => {
    if (copyState !== "copied") return;
    const timeout = window.setTimeout(() => setCopyState("idle"), 2000);
    return () => window.clearTimeout(timeout);
  }, [copyState]);

  const toggle = (id: number) => {
    setCopyState("idle");
    setUnchecked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    setCopyState("idle");
    setUnchecked(noneChosen ? new Set() : new Set(items.map((item) => item.id)));
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
  };

  const share = async () => {
    try {
      await navigator.share({ title: `Inköpslista: ${recipeTitle}`, text });
    } catch {
      // Closing the share sheet rejects too, and is no error to show.
    }
  };

  return (
    <>
      <div className="flex flex-col gap-1">
        <DialogTitle>Inköpslista</DialogTitle>
        <DialogDescription>
          {portions === null ? recipeTitle : `${recipeTitle} · ${portions} portioner`}
        </DialogDescription>
      </div>

      <div className="-mx-5 flex min-h-0 flex-1 flex-col overflow-y-auto border-y border-border/60 px-5 sm:-mx-6 sm:px-6">
        <div className="flex justify-end pt-2">
          <Button type="button" variant="link" onClick={toggleAll} className="-mr-2 h-11 px-2 text-sm font-semibold">
            {noneChosen ? "Markera alla" : "Avmarkera alla"}
          </Button>
        </div>
        <ul className="flex flex-col pb-2">
          {items.map((item) => {
            const checked = !unchecked.has(item.id);
            return (
              <li key={item.id} className="border-b border-border/60 last:border-b-0">
                {/* The whole row is the label, so a tap anywhere on it checks or unchecks. */}
                <label className="flex min-h-12 cursor-pointer items-center gap-3 py-2.5 text-base leading-6">
                  {/* A native checkbox, drawn by hand: the browser's own box cannot take rounded corners. */}
                  <span className="relative flex size-5 shrink-0">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggle(item.id)}
                      className="peer size-5 cursor-pointer appearance-none rounded-[5px] border-2 border-muted-foreground/60 bg-card transition-colors checked:border-primary checked:bg-primary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                    />
                    <Check
                      aria-hidden="true"
                      strokeWidth={3}
                      className="pointer-events-none absolute inset-0 m-auto size-3.5 text-primary-foreground opacity-0 peer-checked:opacity-100"
                    />
                  </span>
                  <span
                    className={
                      checked
                        ? "min-w-0 wrap-anywhere text-foreground"
                        : "min-w-0 wrap-anywhere text-muted-foreground line-through"
                    }
                  >
                    {item.text}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="flex shrink-0 flex-col gap-2">
        <p aria-live="polite" className="text-sm text-muted-foreground">
          {noneChosen
            ? "Markera minst en ingrediens."
            : copyState === "copied"
              ? "Inköpslistan är kopierad."
              : copyState === "failed"
                ? "Det gick inte att kopiera. Försök igen."
                : ""}
        </p>
        <Button type="button" onClick={copy} disabled={noneChosen} className="h-12 w-full rounded-full text-base">
          {copyState === "copied" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          {copyState === "copied" ? "Kopierat" : "Kopiera inköpslista"}
        </Button>
        {canShare ? (
          <Button
            type="button"
            variant="secondary"
            onClick={share}
            disabled={noneChosen}
            className="h-12 w-full rounded-full text-base"
          >
            <Share aria-hidden="true" />
            Dela
          </Button>
        ) : null}
      </div>
    </>
  );
};

// The phone's share sheet, where the browser has one. The server has no navigator, so it says no.
function useCanShare(): boolean {
  return useSyncExternalStore(subscribeToNothing, () => typeof navigator.share === "function", () => false);
}

const subscribeToNothing = () => () => {};
