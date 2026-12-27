import { Sparkles } from "lucide-react";

// Lies on the image's lower corner. Shown on the recipe page and the form's preview, never on recipe cards.
export const AiGeneratedTag = () => (
  <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-card/90 px-2.5 py-1 text-xs font-medium text-foreground/80 shadow-sm backdrop-blur-sm">
    <Sparkles aria-hidden="true" className="size-3.5 text-primary" />
    AI-genererad
  </span>
);
