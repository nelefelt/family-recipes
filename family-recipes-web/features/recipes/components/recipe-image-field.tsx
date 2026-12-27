"use client";

import { ImageIcon, ImagePlus, Loader2, RefreshCw, Sparkles, Trash2, Undo2, X } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { AiGeneratedTag } from "@/features/recipes/components/ai-generated-tag";
import type { RecipeImageSelection } from "@/features/recipes/hooks/use-recipe-image-selection";
import { toGenerateRecipeImageRequest } from "@/features/recipes/mappers/to-recipe-request";
import type { RecipeFormValues } from "@/features/recipes/schemas/recipe-form-schema";
import { cn } from "@/lib/utils";

interface RecipeImageFieldProps {
  selection: RecipeImageSelection;
  // The form as it is right now. An AI image is made from it, saved or not.
  getRecipeValues: () => RecipeFormValues;
  disabled?: boolean;
}

const secondaryButtonClassName = "h-11 rounded-xl border-border/80 bg-card text-foreground shadow-none";

// Choosing, generating, replacing and removing only change what Save will do. Nothing is uploaded here, so
// removing needs no confirmation: undo brings the saved image back until the user saves.
export const RecipeImageField = ({ selection, getRecipeValues, disabled = false }: RecipeImageFieldProps) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isMissingRecipe, setIsMissingRecipe] = useState(false);
  const { change, previewUrl, origin, isPreparing, isGenerating, error, generationError, hasSavedImage } = selection;
  const canUndo = hasSavedImage && change.kind !== "unchanged";
  const isBusy = disabled || isPreparing || isGenerating;
  // Offered for an empty field or to replace an AI image, never next to a photo the family took.
  const canGenerate = previewUrl === null || origin === "AiGenerated";
  const notice = isMissingRecipe ? "Fyll i titel och ingredienser först." : generationError;

  const openPicker = () => {
    setIsMissingRecipe(false);
    inputRef.current?.click();
  };

  const generate = () => {
    const request = toGenerateRecipeImageRequest(getRecipeValues());
    setIsMissingRecipe(request === null);
    if (request !== null) {
      selection.generate(request);
    }
  };

  const generateButton = isGenerating ? (
    <Button
      type="button"
      variant="outline"
      onClick={selection.cancelGeneration}
      disabled={disabled}
      className={cn(secondaryButtonClassName, "col-span-2")}
    >
      <X aria-hidden="true" />
      Avbryt
    </Button>
  ) : canGenerate ? (
    <Button
      type="button"
      variant="outline"
      onClick={generate}
      disabled={isBusy}
      className={cn(secondaryButtonClassName, "col-span-2")}
    >
      <Sparkles aria-hidden="true" />
      {previewUrl === null ? "Skapa bild med AI" : "Ny bild"}
    </Button>
  ) : null;

  return (
    <section
      aria-labelledby="recipe-image-heading"
      className="flex flex-col gap-4 rounded-3xl bg-card p-5 shadow-sm ring-1 ring-border/50 sm:p-6"
    >
      <div className="flex min-h-9 items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-xl bg-secondary text-primary">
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
          <div className="relative aspect-[16/9] overflow-hidden rounded-2xl bg-surface">
            {/* A blob: or signed storage URL that next/image cannot optimise. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt={change.kind === "set" ? "Den nya bilden" : "Receptets bild"}
              className={cn(
                "size-full object-cover transition-opacity duration-200",
                (isPreparing || isGenerating) && "opacity-40",
              )}
            />
            {origin === "AiGenerated" && !isGenerating ? <AiGeneratedTag /> : null}
            {isPreparing ? <BusyOverlay message="Förbereder bilden..." /> : null}
            {isGenerating ? <BusyOverlay message="Skapar en bild av rätten …" /> : null}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {generateButton}
            <Button
              type="button"
              variant="outline"
              onClick={openPicker}
              disabled={isBusy}
              className={secondaryButtonClassName}
            >
              <RefreshCw aria-hidden="true" />
              Byt bild
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={selection.remove}
              disabled={isBusy}
              className="h-11 rounded-xl text-destructive hover:bg-destructive-surface hover:text-destructive"
            >
              <Trash2 aria-hidden="true" />
              Ta bort bild
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {isGenerating ? (
            <div className="relative aspect-[16/9] w-full rounded-2xl border-2 border-dashed border-primary/25 bg-surface">
              <BusyOverlay message="Skapar en bild av rätten …" />
            </div>
          ) : (
            <button
              type="button"
              onClick={openPicker}
              disabled={isBusy}
              aria-describedby="recipe-image-hint"
              className="group/picker relative flex aspect-[16/9] w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-primary/25 bg-surface px-6 text-center outline-none transition-colors hover:border-primary/40 hover:bg-secondary/40 focus-visible:border-primary/50 focus-visible:ring-3 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isPreparing ? (
                <BusyOverlay message="Förbereder bilden..." />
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
          <div className="grid grid-cols-2">{generateButton}</div>
        </div>
      )}

      {isGenerating ? (
        <p aria-live="polite" className="px-1 text-xs text-muted-foreground">
          Du kan fortsätta skriva. Sparar du nu sparas receptet utan den nya bilden.
        </p>
      ) : (
        <PendingChangeNote change={change} hasSavedImage={hasSavedImage} />
      )}

      {notice ? (
        <p
          role="alert"
          className="rounded-xl border border-attention-border bg-attention-surface px-3 py-2 text-xs font-medium text-attention"
        >
          {notice}
        </p>
      ) : null}

      {error ? (
        <p role="alert" className="px-1 text-xs font-medium text-destructive">
          {error}
        </p>
      ) : null}
    </section>
  );
};

const BusyOverlay = ({ message }: { message: string }) => (
  <span
    role="status"
    className="absolute inset-0 flex items-center justify-center gap-2 px-4 text-center text-sm font-medium text-foreground"
  >
    <Loader2 aria-hidden="true" className="size-4 shrink-0 animate-spin text-primary" />
    {message}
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
