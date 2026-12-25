"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogTitle } from "@/components/ui/dialog";

// What the reading roughly goes through. The API reports no progress, so these only tell the user it is working:
// they move on at a steady pace and stop at the last one instead of starting over.
const photoSteps = [
  "Tittar på bilden…",
  "Läser ingredienserna…",
  "Skriver ner stegen…",
  "Fyller i receptet…",
  "Lägger sista handen vid utkastet…",
];
const photosSteps = [
  "Tittar på bilderna…",
  "Läser sida för sida…",
  "Läser ingredienserna…",
  "Skriver ner stegen…",
  "Fyller i receptet…",
  "Lägger sista handen vid utkastet…",
];
const linkSteps = [
  "Öppnar sidan…",
  "Letar upp receptet…",
  "Läser ingredienserna…",
  "Skriver ner stegen…",
  "Fyller i receptet…",
  "Lägger sista handen vid utkastet…",
];

const stepMilliseconds = 3000;

interface RecipeImportProgressProps {
  source: "link" | "photo" | "photos";
  onCancel: () => void;
}

export const RecipeImportProgress = ({ source, onCancel }: RecipeImportProgressProps) => {
  const steps = source === "link" ? linkSteps : source === "photos" ? photosSteps : photoSteps;
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (step >= steps.length - 1) return;
    const timer = setTimeout(() => setStep(step + 1), stepMilliseconds);
    return () => clearTimeout(timer);
  }, [step, steps.length]);

  return (
    <div role="status" className="flex flex-col items-center gap-4 py-8 text-center">
      <Loader2 aria-hidden="true" className="size-8 animate-spin text-primary" />
      <div className="flex flex-col gap-1">
        <DialogTitle className="pr-0">Läser receptet…</DialogTitle>
        {/* Hidden from screen readers: a new sentence every few seconds would interrupt them. The title says enough. */}
        <p
          key={step}
          aria-hidden="true"
          className="text-sm font-medium text-primary motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-1 motion-safe:duration-300"
        >
          {steps[step]}
        </p>
        <DialogDescription>
          {source === "photos" ? "Det kan ta upp till 30 sekunder." : "Det brukar ta 5–15 sekunder."}
        </DialogDescription>
      </div>
      <Button type="button" variant="outline" onClick={onCancel} className="h-11 rounded-full px-6">
        Avbryt
      </Button>
    </div>
  );
};
