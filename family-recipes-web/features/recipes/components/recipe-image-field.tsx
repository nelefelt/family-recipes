"use client";

import { ImageIcon, ImagePlus, Loader2, RefreshCw, Trash2, Undo2 } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import type { RecipeImageSelection } from "@/features/recipes/hooks/use-recipe-image-selection";
import { cn } from "@/lib/utils";

interface RecipeImageFieldProps {
  selection: RecipeImageSelection;
  disabled?: boolean;
}

// Choosing, replacing and removing only change what Save will do. Nothing is uploaded here, so removing
// needs no confirmation: undo brings the saved image back until the user saves.
export const RecipeImageField = ({ selection, disabled = false }: RecipeImageFieldProps) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const { change, previewUrl, isPreparing, error, hasSavedImage } = selection;
  const canUndo = hasSavedImage && change.kind !== "unchanged";
  const isBusy = disabled || isPreparing;

  const openPicker = () => inputRef.current?.click();

  return (
    <section
      aria-labelledby="recipe-image-heading"
      className="flex flex-col gap-4 rounded-3xl bg-card p-5 shadow-sm ring-1 ring-border/50 sm:p-6"
    >
      <div className="flex min-h-9 items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-xl bg-secondary/70 text-primary">
            <ImageIcon aria-hidden="true" className="size-[18px]" />
          </div>
          <h2 id="recipe-image-heading" className="font-sans text-base font-bold text-foreground">
            Bild
          </h2>
        </div>
        {canUndo ? (
          <Button
            type="button"
            variant="ghost"
            onClick={selection.undo}
            disabled={disabled}
            className="-mr-2 h-9 rounded-full px-3 text-sm font-medium text-primary hover:bg-secondary/60 hover:text-primary"
          >
            <Undo2 aria-hidden="true" />
            Ångra
          </Button>
        ) : null}
      </div>

      {/* accept="image/*" without capture, so phones offer both the camera and the photo library. */}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Cleared, so picking the same file again still triggers a change.
          event.target.value = "";
          if (file) {
            selection.select(file);
          }
        }}
      />

      {previewUrl ? (
        <div className="flex flex-col gap-3">
          <div className="relative aspect-[16/9] overflow-hidden rounded-2xl bg-secondary/70">
            {/* A blob: or signed storage URL that next/image cannot optimise. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt={change.kind === "set" ? "Den nya bilden" : "Receptets bild"}
              className={cn("size-full object-cover transition-opacity duration-200", isPreparing && "opacity-40")}
            />
            {isPreparing ? <PreparingOverlay /> : null}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={openPicker}
              disabled={isBusy}
              className="h-11 rounded-xl border-border/80 bg-card text-foreground shadow-none"
            >
              <RefreshCw aria-hidden="true" />
              Byt bild
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={selection.remove}
              disabled={isBusy}
              className="h-11 rounded-xl text-destructive hover:bg-destructive/5 hover:text-destructive"
            >
              <Trash2 aria-hidden="true" />
              Ta bort bild
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={openPicker}
          disabled={isBusy}
          aria-describedby="recipe-image-hint"
          className="group/picker relative flex aspect-[16/9] w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-primary/25 bg-background/60 px-6 text-center outline-none transition-colors hover:border-primary/40 hover:bg-secondary/40 focus-visible:border-primary/50 focus-visible:ring-3 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isPreparing ? (
            <PreparingOverlay />
          ) : (
            <>
              <span className="flex size-12 items-center justify-center rounded-full bg-secondary text-primary transition-transform duration-200 group-hover/picker:scale-105">
                <ImagePlus aria-hidden="true" className="size-[22px]" />
              </span>
              <span className="flex flex-col gap-1">
                <span className="text-[15px] font-semibold text-primary">Lägg till bild</span>
                <span id="recipe-image-hint" className="text-[13px] text-muted-foreground">
                  Ta ett foto eller välj ett från biblioteket.
                </span>
              </span>
            </>
          )}
        </button>
      )}

      <PendingChangeNote change={change} hasSavedImage={hasSavedImage} />

      {error ? (
        <p role="alert" className="px-1 text-xs font-medium text-destructive">
          {error}
        </p>
      ) : null}
    </section>
  );
};

const PreparingOverlay = () => (
  <span
    role="status"
    className="absolute inset-0 flex items-center justify-center gap-2 text-sm font-medium text-foreground"
  >
    <Loader2 aria-hidden="true" className="size-4 animate-spin text-primary" />
    Förbereder bilden...
  </span>
);

// Says what Save will do, because the change is not stored until then.
const PendingChangeNote = ({
  change,
  hasSavedImage,
}: {
  change: RecipeImageSelection["change"];
  hasSavedImage: boolean;
}) => {
  const message =
    change.kind === "set"
      ? hasSavedImage
        ? "Den nya bilden ersätter den gamla när du sparar."
        : "Bilden sparas tillsammans med receptet."
      : change.kind === "remove"
        ? "Bilden tas bort när du sparar."
        : null;

  return (
    <p aria-live="polite" className={cn("px-1 text-xs text-muted-foreground", message === null && "sr-only")}>
      {message}
    </p>
  );
};
