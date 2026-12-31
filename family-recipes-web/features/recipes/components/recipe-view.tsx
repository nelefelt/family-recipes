import { Leaf, ListOrdered } from "lucide-react";
import { Button } from "@/components/ui/button";
import { recipeCategoryLabels, sortRecipeCategories } from "@/features/recipes/categories";
import { AiGeneratedTag } from "@/features/recipes/components/ai-generated-tag";
import { PortionPicker } from "@/features/recipes/components/portion-picker";
import { RecipePhoto } from "@/features/recipes/components/recipe-photo";
import { ShoppingListButton } from "@/features/recipes/components/shopping-list-dialog";
import { formatScaledIngredient, hasUnscaledNumbers } from "@/features/recipes/mappers/scale-amount";
import { formatStoredIngredient } from "@/features/recipes/mappers/to-recipe-form-values";
import type { RecipeResponse } from "@/features/recipes/types/recipe";

interface RecipeViewProps {
  recipe: RecipeResponse;
  // The portions to show the ingredients for. Leave out to show the recipe as written. Only used when the
  // recipe says how many portions it makes.
  chosenPortions?: number | null;
  onPortionsChange?: (portions: number) => void;
}

const createdAtFormatter = new Intl.DateTimeFormat("sv-SE", { day: "numeric", month: "short", year: "numeric" });

export const RecipeView = ({ recipe, chosenPortions, onPortionsChange }: RecipeViewProps) => {
  const steps = getInstructionSteps(recipe.instructions);
  const categories = sortRecipeCategories(recipe.categories);
  // No picker for a recipe that does not say how many portions it makes: there is nothing to scale from.
  const recipePortions = recipe.portions ?? null;
  const portions = recipePortions === null ? null : (chosenPortions ?? recipePortions);
  const isScaled = recipePortions !== null && portions !== recipePortions;
  const formatIngredient = (ingredient: RecipeResponse["ingredients"][number]) =>
    recipePortions === null || portions === null
      ? formatStoredIngredient(ingredient)
      : formatScaledIngredient(ingredient, recipePortions, portions);

  return (
    <article className="flex min-w-0 flex-col gap-4">
      {recipe.imageUrl ? (
        // The photo leads the page, so it loads right away. The height cap keeps the title in view on a
        // phone, and the box hides itself if the image fails to load.
        <div className="relative aspect-[4/3] max-h-[min(56svh,30rem)] w-full not-has-[img]:hidden overflow-hidden rounded-3xl bg-surface shadow-sm ring-1 ring-border/50 sm:aspect-[16/9]">
          <RecipePhoto src={recipe.imageUrl} alt={recipe.title} loading="eager" fallback={null} />
          {/* It shows what the dish might look like, not how it turned out. */}
          {recipe.imageOrigin === "AiGenerated" ? <AiGeneratedTag /> : null}
        </div>
      ) : null}
      <header className="flex min-w-0 flex-col gap-3">
        <h1 className="font-heading text-4xl leading-tight font-medium tracking-tight wrap-anywhere text-foreground">
          {recipe.title}
        </h1>
        {recipe.description ? (
          <p className="text-base leading-relaxed wrap-anywhere text-foreground/80">{recipe.description}</p>
        ) : null}
        <p className="flex items-center gap-2 text-sm font-medium text-foreground/70">
          <span
            aria-hidden="true"
            className="flex size-6 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-primary"
          >
            {recipe.createdByUserName.trim().charAt(0).toUpperCase()}
          </span>
          <span className="min-w-0 truncate">
            {recipe.createdByUserName} · {createdAtFormatter.format(new Date(recipe.createdAt))}
          </span>
        </p>
        {categories.length > 0 ? (
          // Quiet labels, not buttons: no edge, no check, nothing to tap. Soft Stone with Muted Gray is 4.9:1.
          <ul aria-label="Kategorier" className="flex flex-wrap gap-1.5">
            {categories.map((category) => (
              <li
                key={category}
                className="inline-flex h-[26px] items-center rounded-full bg-surface px-3 text-[13px] font-medium text-muted-foreground"
              >
                {recipeCategoryLabels[category]}
              </li>
            ))}
          </ul>
        ) : null}
      </header>

      <section className="flex flex-col gap-4 rounded-3xl bg-card p-5 shadow-sm ring-1 ring-border/50 sm:p-6">
        <div className="flex flex-col gap-2 border-b border-border/60 pb-4">
          {/* The picker sits beside the heading on a wide screen, and on its own row under it on a phone, so its
              44px buttons never crowd the heading, down to 320px. */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-3">
            <div className="flex size-9 items-center justify-center rounded-xl bg-secondary text-primary">
              <Leaf aria-hidden="true" className="size-[18px]" />
            </div>
            <h2 className="mr-auto text-base font-bold text-foreground">Ingredienser</h2>
            {recipe.ingredients.length > 0 ? (
              <ShoppingListButton
                recipeTitle={recipe.title}
                portions={portions}
                items={recipe.ingredients.map((ingredient) => ({ id: ingredient.id, text: formatIngredient(ingredient) }))}
              />
            ) : null}
            {recipePortions !== null && portions !== null && onPortionsChange ? (
              <div className="basis-full sm:basis-auto">
                <PortionPicker recipePortions={recipePortions} chosen={portions} onChange={onPortionsChange} />
              </div>
            ) : null}
          </div>
          {/* Only when scaled: at the recipe's own portions the picker already says it all. */}
          {isScaled && onPortionsChange ? (
            <div className="-my-1 flex items-center justify-between gap-3 text-sm text-muted-foreground">
              <span>Omräknat från {recipePortions}</span>
              <Button
                type="button"
                variant="link"
                onClick={() => onPortionsChange(recipePortions)}
                className="-mr-2 h-11 px-2 text-sm font-semibold"
              >
                Återställ
              </Button>
            </div>
          ) : null}
        </div>
        <ul className="flex flex-col">
          {recipe.ingredients.map((ingredient) => (
            <li
              key={ingredient.id}
              // One line, as written in the recipe form: amount, unit and name. 16px, readable at arm's length
              // on the kitchen counter. A long ingredient wraps.
              className="border-b border-border/60 py-3 text-base leading-6 wrap-anywhere text-foreground last:border-b-0"
            >
              {formatIngredient(ingredient)}
            </li>
          ))}
        </ul>
        {/* A number written in text, such as "2–3 msk", stays as written (ADR 0009), so say so once. */}
        {isScaled && hasUnscaledNumbers(recipe.ingredients) ? (
          <p className="-mt-2 text-sm text-muted-foreground">Mängder i text räknas inte om.</p>
        ) : null}
      </section>

      <section className="flex flex-col gap-4 rounded-3xl bg-card p-5 shadow-sm ring-1 ring-border/50 sm:p-6">
        <div className="flex items-center gap-2.5 border-b border-border/60 pb-4">
          <div className="flex size-9 items-center justify-center rounded-xl bg-secondary text-primary">
            <ListOrdered aria-hidden="true" className="size-[18px]" />
          </div>
          <h2 className="text-base font-bold text-foreground">Gör så här</h2>
        </div>
        <ol className="flex flex-col gap-5 pt-1">
          {steps.map((step, index) => (
            <li key={index} className="flex gap-3.5 text-base leading-relaxed">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-semibold text-primary">
                {index + 1}
              </span>
              <p className="min-w-0 pt-0.5 wrap-anywhere text-foreground">{step}</p>
            </li>
          ))}
        </ol>
      </section>
    </article>
  );
};

function getInstructionSteps(instructions: string): string[] {
  const steps = instructions
    .split(/\r?\n/)
    .map((step) => step.trim())
    .filter((step) => step.length > 0);

  return steps.length > 0 ? steps : [instructions];
}
