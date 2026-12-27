import {
  recipeCategoryGroups,
  recipeCategoryLabels,
  sortRecipeCategories,
  type RecipeCategory,
} from "@/features/recipes/categories";
import { CategoryChip, ChipGroup } from "@/features/recipes/components/category-chip";

type RecipeCategoryPickerProps = {
  value: RecipeCategory[];
  onChange: (categories: RecipeCategory[]) => void;
};

// Kategorier in the "Om receptet" card: both groups as chips, any number in each, all optional.
export const RecipeCategoryPicker = ({ value, onChange }: RecipeCategoryPickerProps) => {
  const toggle = (category: RecipeCategory) =>
    onChange(
      sortRecipeCategories(
        value.includes(category) ? value.filter((selected) => selected !== category) : [...value, category],
      ),
    );

  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-4 border-0 border-t border-border p-0 pt-4">
      <legend className="float-left mb-0 w-full p-0 text-[13px] font-medium text-foreground">
        Kategorier <span className="font-normal text-muted-foreground">(valfritt)</span>
      </legend>
      {recipeCategoryGroups.map((group) => (
        <ChipGroup key={group.id} id={`recipe-categories-${group.id}`} label={group.label}>
          {group.categories.map((category) => (
            <CategoryChip key={category} isSelected={value.includes(category)} onToggle={() => toggle(category)}>
              {recipeCategoryLabels[category]}
            </CategoryChip>
          ))}
        </ChipGroup>
      ))}
    </fieldset>
  );
};
