import { z } from "zod";
import { parseAmount } from "@/features/recipes/mappers/amount";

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
  instructions: z
    .string()
    .trim()
    .min(1, "Ange instruktioner.")
    .max(10000, "Instruktionerna får vara högst 10 000 tecken."),
  ingredients: z.array(ingredientSchema).min(1, "Lägg till minst en ingrediens."),
});

export type RecipeFormValues = z.infer<typeof recipeFormSchema>;
