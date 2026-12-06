import { Button } from "@/components/ui/button";

interface ImageSaveFailedActionsProps {
  canRetry: boolean;
  isRetrying: boolean;
  onRetry: () => void;
  onSkip: () => void;
}

// Shown when the recipe text is saved but its image is not. The recipe is safe either way, so the
// user decides whether the image is worth another try (ADR 0001).
export const ImageSaveFailedActions = ({ canRetry, isRetrying, onRetry, onSkip }: ImageSaveFailedActionsProps) => (
  <div className="grid gap-2 sm:flex">
    {canRetry ? (
      <Button type="button" onClick={onRetry} disabled={isRetrying} className="h-10 rounded-xl px-4">
        {isRetrying ? "Sparar bilden..." : "Försök igen med bilden"}
      </Button>
    ) : null}
    <Button
      type="button"
      variant={canRetry ? "outline" : "default"}
      onClick={onSkip}
      disabled={isRetrying}
      // The alert around it is red, but skipping is not destructive.
      className={canRetry ? "h-10 rounded-xl px-4 text-foreground" : "h-10 rounded-xl px-4"}
    >
      Hoppa över
    </Button>
  </div>
);
