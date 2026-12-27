import { z } from "zod";
import { isRecipeCategory, type RecipeCategory } from "@/features/recipes/categories";
import { parseAmount } from "@/features/recipes/mappers/amount";
import { maxPortions, minPortions, parsePortions } from "@/features/recipes/portions";

const ingredientSchema = z.object({
  amount: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || parseAmount(value) !== null,
      "Skriv mängden som en siffra, till exempel 2, 1,5 eller 1 1/2.",
    ),
  unit: z.string().trim().max(50, "Enheten får vara högst 50 tecken."),
  name: z.string().trim().min(1, "Ange en ingrediens.").max(200, "Ingrediensen får vara högst 200 tecken."),
});

export const recipeFormSchema = z.object({
  title: z.string().trim().min(1, "Ange en titel.").max(200, "Titeln får vara högst 200 tecken."),
  description: z.string().trim().max(2000, "Beskrivningen får vara högst 2 000 tecken."),
  // Optional. Empty means the recipe does not say how many portions it makes.
  portions: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || parsePortions(value) !== null,
      `Ange ett heltal mellan ${minPortions} och ${maxPortions}.`,
    ),
  instructions: z
    .string()
    .trim()
    .min(1, "Ange instruktioner.")
    .max(10000, "Instruktionerna får vara högst 10 000 tecken."),
  ingredients: z.array(ingredientSchema).min(1, "Lägg till minst en ingrediens."),
  // Optional, any number. Chips are the only way to set them, so there is no message to show.
  categories: z.array(z.custom<RecipeCategory>((value) => typeof value === "string" && isRecipeCategory(value))),
});

export type RecipeFormValues = z.infer<typeof recipeFormSchema>;
