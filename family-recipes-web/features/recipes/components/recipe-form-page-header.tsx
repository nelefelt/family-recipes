"use client";

import { ArrowLeft, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

interface RecipeFormPageHeaderProps {
  title: string;
  backHref: string;
  backLabel: string;
  // Shown from sm up. On a phone the save button sits at the bottom of the form instead.
  action?: ReactNode;
  // Asks before the back link, a reload or closing the tab throws the changes away.
  hasUnsavedChanges?: boolean;
}

const dialogButtonClassName = "h-12 w-full rounded-2xl text-[15px] font-semibold";

export const RecipeFormPageHeader = ({
  title,
  backHref,
  backLabel,
  action,
  hasUnsavedChanges = false,
}: RecipeFormPageHeaderProps) => {
  const router = useRouter();
  const [isLeaveConfirmOpen, setIsLeaveConfirmOpen] = useState(false);
  const stayButtonRef = useRef<HTMLButtonElement>(null);

  // The browser's own question on reload or closing the tab. Its text cannot be changed.
  useEffect(() => {
    if (!hasUnsavedChanges) return;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges]);

  const handleBackClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!hasUnsavedChanges) return;

    event.preventDefault();
    setIsLeaveConfirmOpen(true);
  };

  return (
    <header className="sticky top-0 z-30 -mx-4 mb-5 flex h-14 items-center justify-between bg-background/80 px-4 backdrop-blur-md supports-[backdrop-filter]:bg-background/70 sm:-mx-6 sm:px-6">
      <Link
        href={backHref}
        aria-label={backLabel}
        onClick={handleBackClick}
        className="relative z-10 flex size-11 items-center justify-center rounded-full text-foreground outline-none transition-colors hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/40"
      >
        <ArrowLeft aria-hidden="true" className="size-5" />
      </Link>
      <h1 className="pointer-events-none absolute inset-x-0 text-center font-heading text-xl font-medium tracking-tight text-foreground">
        {title}
      </h1>
      <div className="relative z-10 hidden sm:block">{action}</div>

      <AlertDialog open={isLeaveConfirmOpen} onOpenChange={setIsLeaveConfirmOpen}>
        <AlertDialogContent
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            stayButtonRef.current?.focus();
          }}
          className="w-[calc(100%-2rem)] max-w-sm gap-5 rounded-3xl p-6 data-[size=default]:max-w-sm sm:data-[size=default]:max-w-sm"
        >
          <AlertDialogHeader className="place-items-center gap-2 text-center sm:group-data-[size=default]/alert-dialog-content:place-items-center sm:group-data-[size=default]/alert-dialog-content:text-center">
            <AlertDialogTitle className="font-heading text-2xl leading-tight font-medium tracking-tight">
              Lämna utan att spara?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-[15px]">
              Det du har skrivit eller ändrat försvinner.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mx-0 mb-0 flex-col gap-2.5 rounded-none border-t-0 bg-transparent p-0 sm:flex-col">
            <Button
              ref={stayButtonRef}
              type="button"
              onClick={() => setIsLeaveConfirmOpen(false)}
              className={dialogButtonClassName}
            >
              Fortsätt redigera
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setIsLeaveConfirmOpen(false);
                router.push(backHref);
              }}
              className={`${dialogButtonClassName} text-destructive hover:bg-destructive-surface hover:text-destructive`}
            >
              Lämna utan att spara
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </header>
  );
};

interface SaveRecipeButtonProps {
  formId: string;
  isPending: boolean;
  disabled?: boolean;
  // header: the compact button in the top bar (sm and up). bottom: the full-width button on a phone.
  placement?: "header" | "bottom";
}

// Submits the form through the form attribute, so it works from outside the <form> element.
export const SaveRecipeButton = ({ formId, isPending, disabled = false, placement = "header" }: SaveRecipeButtonProps) => (
  <Button
    type="submit"
    form={formId}
    disabled={isPending || disabled}
    className={
      placement === "bottom"
        ? "h-12 w-full rounded-full text-base font-semibold shadow-md shadow-primary/10"
        : "h-10 rounded-full px-5 text-sm font-semibold"
    }
  >
    {isPending ? (
      <>
        <Loader2 aria-hidden="true" className="animate-spin" />
        Sparar...
      </>
    ) : placement === "bottom" ? (
      "Spara recept"
    ) : (
      "Spara"
    )}
  </Button>
);

// The one save button on a phone. It follows the bottom of the screen while the form scrolls, so a
// small change at the top of a long recipe can be saved right away, and settles under the last section.
// globals.css keeps it out of the way: it slides away while a text field has focus, so it never sits on
// top of the keyboard or the field, and the page scrolls focused fields to above it.
export const RecipeFormSaveBar = ({ children }: { children: ReactNode }) => (
  <div
    data-recipe-save-bar
    className="sticky bottom-0 z-20 -mx-4 mt-6 bg-gradient-to-t from-background from-75% to-background/0 px-4 pt-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] transition-[opacity,translate] duration-200 ease-out motion-reduce:transition-none sm:hidden"
  >
    {children}
  </div>
);
