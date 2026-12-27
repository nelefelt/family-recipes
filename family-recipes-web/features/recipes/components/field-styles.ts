// One look for every field in the recipe forms: Warm White inside the white card, with a 1px edge that stays
// visible against the card (3:1, WCAG 1.4.11). On focus the field turns white and the edge Deep Forest, with
// a soft halo.
export const fieldSurfaceClassName =
  "rounded-xl border border-input bg-background shadow-none transition-[background-color,border-color,box-shadow]";

export const fieldFocusClassName =
  "focus-visible:border-primary focus-visible:bg-card focus-visible:ring-3 focus-visible:ring-primary/15";

export const fieldInvalidClassName =
  "aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/15";

export const fieldClassName = `h-12 px-3.5 placeholder:text-muted-foreground ${fieldSurfaceClassName} ${fieldFocusClassName} ${fieldInvalidClassName}`;

// Ingredients and steps are lists of rows rather than boxed fields: the white card is their edge and a Mist
// line divides the rows. The row being written in gets a soft Sage background, so it is clear where the text
// goes; a row with a mistake gets a soft red one.
export const editableRowListClassName = "flex flex-col divide-y divide-border";

export const editableRowClassName =
  "-mx-2.5 flex flex-col rounded-xl px-2.5 transition-colors duration-150 focus-within:bg-secondary/70 data-invalid:bg-destructive-surface motion-reduce:transition-none";
