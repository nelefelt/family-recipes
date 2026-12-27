"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, FileText, Leaf, ListOrdered } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Controller, useForm } from "react-hook-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createIngredientLine, IngredientLinesInput } from "@/features/recipes/components/ingredient-lines-input";
import { InstructionStepsInput } from "@/features/recipes/components/instruction-steps-input";
import { RecipeCategoryPicker } from "@/features/recipes/components/recipe-category-picker";
import {
  fieldClassName,
  fieldFocusClassName,
  fieldInvalidClassName,
  fieldSurfaceClassName,
} from "@/features/recipes/components/field-styles";
import {
  formatIngredientLine,
  toIngredientValues,
  type IngredientLine,
  type IngredientValues,
} from "@/features/recipes/mappers/ingredient-line";
import { recipeFormSchema, type RecipeFormValues } from "@/features/recipes/schemas/recipe-form-schema";

const isEmptyIngredient = (ingredient: IngredientValues) => formatIngredientLine(ingredient) === "";

// Every saved ingredient opens as one line of text. It keeps the values it came with, so an ingredient the
// user does not touch is saved exactly as before, even where the line would be read differently.
const toIngredientLines = (ingredients: IngredientValues[]): IngredientLine[] => {
  const lines = ingredients
    .filter((ingredient) => !isEmptyIngredient(ingredient))
    .map((source) => ({ ...createIngredientLine(formatIngredientLine(source)), source }));

  return lines.length > 0 ? lines : [createIngredientLine()];
};

type RecipeFormProps = {
  // Lets a submit button outside the form, such as the one in the page header, submit it.
  id: string;
  defaultValues: RecipeFormValues;
  errorMessage?: string;
  errorAction?: ReactNode;
  // Rendered first, above the image. Recipe import uses it on the new-recipe form.
  intro?: ReactNode;
  // Rendered first. Its state lives with the caller, so it survives when the form is remounted. getValues reads
  // the form as it is right now, for an AI image of the recipe, without re-rendering on every keystroke.
  imageField?: (getValues: () => RecipeFormValues) => ReactNode;
  // Locks every field, for example once the recipe is saved but its image is not.
  disabled?: boolean;
  onSubmit: (values: RecipeFormValues) => void;
  // Told when the user changes the form from its default values, or back.
  onDirtyChange?: (isDirty: boolean) => void;
};

export const RecipeForm = ({
  id,
  defaultValues,
  errorMessage,
  errorAction,
  intro,
  imageField,
  disabled = false,
  onSubmit,
  onDirtyChange,
}: RecipeFormProps) => {
  const errorRef = useRef<HTMLDivElement>(null);
  const [ingredientLines, setIngredientLines] = useState(() => toIngredientLines(defaultValues.ingredients));
  const {
    register,
    control,
    handleSubmit,
    getValues,
    setValue,
    formState: { errors, isDirty, isSubmitted },
  } = useForm<RecipeFormValues>({
    resolver: zodResolver(recipeFormSchema),
    mode: "onBlur",
    // Empty ingredient rows are not ingredients. Leaving them out here means a form that is opened and left
    // as it was is not dirty, and the ingredients are compared with what the lines hold.
    defaultValues: {
      ...defaultValues,
      ingredients: defaultValues.ingredients.filter((ingredient) => !isEmptyIngredient(ingredient)),
    },
  });

  // Only lines with text are ingredients, so error index i belongs to the i-th line with text.
  const filledLines = ingredientLines.filter((line) => line.text.trim() !== "");
  const ingredientErrors = Object.fromEntries(
    filledLines.flatMap((line, index) => {
      const error = errors.ingredients?.[index];
      const message = error?.name?.message ?? error?.amount?.message ?? error?.unit?.message;
      return message ? [[line.id, message]] : [];
    }),
  );
  const ingredientListError = errors.ingredients?.message ?? errors.ingredients?.root?.message;

  const changeIngredientLines = (lines: IngredientLine[]) => {
    setIngredientLines(lines);
    setValue(
      "ingredients",
      lines.filter((line) => line.text.trim() !== "").map(toIngredientValues),
      // Like the other fields, a mistake is only pointed out while typing once the user has tried to save.
      { shouldDirty: true, shouldValidate: isSubmitted },
    );
  };

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  // Saving starts from the header, so a user far down the form would not see an error at the top.
  useEffect(() => {
    if (errorMessage) {
      errorRef.current?.scrollIntoView?.({
        behavior: "smooth",
        block: "nearest",
      });
    }
  }, [errorMessage]);

  return (
    <form id={id} onSubmit={handleSubmit(onSubmit)} className="flex w-full min-w-0 flex-col gap-4">
      {errorMessage ? (
        <div
          ref={errorRef}
          role="alert"
          className="flex scroll-mt-20 items-start gap-2.5 rounded-2xl border border-destructive/15 bg-destructive-surface px-4 py-3 text-sm text-destructive"
        >
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <div className="flex flex-col items-start gap-3">
            <p>{errorMessage}</p>
            {errorAction}
          </div>
        </div>
      ) : null}

      <fieldset disabled={disabled} className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
        {intro}
        {imageField?.(getValues)}

        <section className="flex flex-col gap-4 rounded-3xl bg-card p-5 shadow-sm ring-1 ring-border/50 sm:p-6">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-xl bg-secondary text-primary">
              <FileText aria-hidden="true" className="size-[18px]" />
            </div>
            <h2 className="font-sans text-base font-bold text-foreground">Om receptet</h2>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="recipe-title" className="text-[13px] font-medium text-foreground">
              Titel
            </Label>
            <Input
              id="recipe-title"
              type="text"
              maxLength={200}
              placeholder="Lasagne"
              aria-invalid={Boolean(errors.title)}
              aria-describedby={errors.title ? "recipe-title-error" : undefined}
              className={fieldClassName}
              {...register("title")}
            />
            {errors.title ? (
              <p id="recipe-title-error" role="alert" className="px-1 text-xs font-medium text-destructive">
                {errors.title.message}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="recipe-description" className="text-[13px] font-medium text-foreground">
              Beskrivning
            </Label>
            <Textarea
              id="recipe-description"
              maxLength={2000}
              rows={3}
              placeholder="En kort beskrivning av receptet"
              aria-invalid={Boolean(errors.description)}
              aria-describedby={errors.description ? "recipe-description-error" : undefined}
              className={`field-sizing-fixed resize-none px-3.5 py-3 placeholder:text-muted-foreground ${fieldSurfaceClassName} ${fieldFocusClassName} ${fieldInvalidClassName}`}
              {...register("description")}
            />
            {errors.description ? (
              <p id="recipe-description-error" role="alert" className="px-1 text-xs font-medium text-destructive">
                {errors.description.message}
              </p>
            ) : null}
          </div>

          <Controller
            control={control}
            name="categories"
            render={({ field }) => <RecipeCategoryPicker value={field.value} onChange={field.onChange} />}
          />
        </section>

        <section className="rounded-3xl bg-card p-5 shadow-sm ring-1 ring-border/50 sm:p-6">
          <fieldset className="flex min-w-0 flex-col gap-2.5 border-0 p-0">
            <div className="flex items-center gap-2.5">
              <div className="flex size-9 items-center justify-center rounded-xl bg-secondary text-primary">
                <Leaf aria-hidden="true" className="size-[18px]" />
              </div>
              <legend className="font-sans text-base font-bold text-foreground">Ingredienser</legend>
            </div>

            {/* Read like a cookbook: the amounts below make this many portions. One row, also on a phone.
                Optional: empty means the recipe does not say, and its page then has no portion picker. */}
            <div className="flex flex-col gap-1.5 pb-1">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-foreground">
                <Label htmlFor="recipe-portions" className="text-sm font-normal text-foreground">
                  Räcker till
                </Label>
                <Input
                  id="recipe-portions"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={2}
                  placeholder="–"
                  aria-invalid={Boolean(errors.portions)}
                  aria-describedby={`recipe-portions-unit${errors.portions ? " recipe-portions-error" : ""}`}
                  className={`w-16 text-center ${fieldClassName}`}
                  {...register("portions")}
                />
                <span id="recipe-portions-unit">
                  portioner <span className="text-muted-foreground">(valfritt)</span>
                </span>
              </div>
              {errors.portions ? (
                <p id="recipe-portions-error" role="alert" className="px-1 text-xs font-medium text-destructive">
                  {errors.portions.message}
                </p>
              ) : null}
            </div>

            {/* Under the heading, so it is read before the first ingredient is written. */}
            <p className="text-sm text-muted-foreground">
              En ingrediens per rad, till exempel 2 dl mjölk. Du kan klistra in en hel lista.
            </p>
            <IngredientLinesInput lines={ingredientLines} onChange={changeIngredientLines} errors={ingredientErrors} />
            {ingredientListError ? (
              <p role="alert" className="px-1 text-xs font-medium text-destructive">
                {ingredientListError}
              </p>
            ) : null}
          </fieldset>
        </section>

        <section className="flex flex-col gap-4 rounded-3xl bg-card p-5 shadow-sm ring-1 ring-border/50 sm:p-6">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-xl bg-secondary text-primary">
              <ListOrdered aria-hidden="true" className="size-[18px]" />
            </div>
            <h2 className="font-sans text-base font-bold text-foreground">Gör så här</h2>
          </div>

          <div className="flex flex-col gap-2.5">
            <p className="text-sm text-muted-foreground">
              Tryck Enter för ett nytt steg. Sudda i början av ett steg för att slå ihop det med steget ovanför.
            </p>
            <Controller
              control={control}
              name="instructions"
              render={({ field }) => (
                <InstructionStepsInput
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  invalid={Boolean(errors.instructions)}
                  describedBy={errors.instructions ? "recipe-instructions-error" : undefined}
                />
              )}
            />
            {errors.instructions ? (
              <p id="recipe-instructions-error" role="alert" className="px-1 text-xs font-medium text-destructive">
                {errors.instructions.message}
              </p>
            ) : null}
          </div>
        </section>
      </fieldset>
    </form>
  );
};
