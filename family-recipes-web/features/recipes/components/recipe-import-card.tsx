"use client";

import { Check, Sparkles, TriangleAlert, X } from "lucide-react";
import { Button } from "@/components/ui/button";

interface RecipeImportCardProps {
  onStart: () => void;
  // After an import: what the family member should check. Null before the first import or once dismissed.
  warnings: string[] | null;
  onDismissWarnings: () => void;
}

// The entry to recipe import at the top of the new-recipe form, and after an import the reminder to review it.
export const RecipeImportCard = ({ onStart, warnings, onDismissWarnings }: RecipeImportCardProps) => (
  <section
    aria-labelledby="recipe-import-heading"
    className="flex flex-col gap-4 rounded-3xl bg-card p-5 shadow-sm ring-1 ring-border/50 sm:p-6"
  >
    {warnings === null ? (
      <div className="flex items-center gap-2.5">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-secondary/70 text-primary">
          <Sparkles aria-hidden="true" className="size-[18px]" />
        </div>
        <div className="flex min-w-0 flex-col">
          <h2 id="recipe-import-heading" className="font-sans text-base font-bold text-foreground">
            Har du receptet på bild eller länk?
          </h2>
          <p className="text-sm text-muted-foreground">Formuläret fylls i åt dig.</p>
        </div>
      </div>
    ) : (
      <div role="status" className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground motion-safe:animate-in motion-safe:zoom-in-50 motion-safe:duration-300">
              <Check aria-hidden="true" className="size-5" strokeWidth={3} />
            </div>
            <div className="flex min-w-0 flex-col">
              <h2 id="recipe-import-heading" className="font-sans text-base font-bold text-foreground">
                Receptet är importerat
              </h2>
              <p className="text-sm text-muted-foreground">Granska formuläret innan du sparar.</p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onDismissWarnings}
            className="-mt-1 -mr-2 size-9 rounded-full text-muted-foreground"
          >
            <X aria-hidden="true" />
            <span className="sr-only">Dölj</span>
          </Button>
        </div>
        {warnings.length > 0 ? (
          <div className="flex flex-col gap-2.5 rounded-2xl bg-attention-surface px-4 py-3.5 ring-1 ring-attention-border">
            <h3 className="flex items-center gap-2 font-sans text-sm font-bold text-foreground">
              <TriangleAlert aria-hidden="true" className="size-4 shrink-0 text-attention" />
              {warnings.length === 1 ? "1 sak att kontrollera" : `${warnings.length} saker att kontrollera`}
            </h3>
            <ul className="flex flex-col gap-2 pl-6">
              {warnings.map((warning) => (
                <li key={warning} className="list-disc text-sm text-foreground marker:text-attention">
                  {warning}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    )}
    <Button
      type="button"
      variant={warnings === null ? "default" : "outline"}
      onClick={onStart}
      className="h-12 w-full rounded-full text-base"
    >
      {warnings === null ? "Fyll i från bild eller länk" : "Fyll i från en annan bild eller länk"}
    </Button>
  </section>
);
