# Recipe import: model choice, December 2026

Reference for future evaluations of recipe import (ADR 0005). Run with [tools/RecipeImportEvaluation](../../tools/RecipeImportEvaluation/). The photos are private and not in the repo.

**Decision:** `claude-opus-5-6` is the default model. It was the most correct, and the fastest on photos.

## Inputs

| Input | What it tests |
|---|---|
| Fish stew, camera photo of a printed recipe | Long recipe, many ingredients, hard-to-read numbers |
| American pancakes, handwritten | Handwriting, margin notes, steps out of order, amounts in two units |
| Hazelnut tops, handwritten | Short, simple recipe |
| Pasta sauce, blurry printout with handwritten notes | Ingredient list without amounts, only short notes as steps |
| allrecipes.com, blueberry pancakes | American measures (cups, °F) |
| koket.se, oxfilé provençale | Swedish recipe page with sub-recipes |
| arla.se, bolognese | Swedish recipe page |

## Round 1: three models, first prompt

| Model | Seconds, photos | Seconds, links | Output tokens, photos |
|---|---|---|---|
| Haiku 5.5 | 5–14 | 12–15 | 1 000–3 100 |
| Sonnet 5.6 | 4–13 | 4–11 | 600–1 900 |
| Opus 5.6 | 4–10 | 5–14 | 400–1 300 |

Input is about 3 300–4 300 tokens per photo and 14 000–30 000 per link. The whole round cost about 0.75 USD.

- **Haiku 5.5:** returned no steps for the pasta sauce, missed the butter and the serving suggestions in the pancakes, and read "äggvita" as "ägg".
- **Sonnet 5.6:** good, but merged steps into long paragraphs, read "äggvita" as "äggulor" and kept a margin note in an ingredient name.
- **Opus 5.6:** most correct. Read "äggvita", one action per step, moved a note at the end into the right step. Its warnings were relevant but long, 5–8 per recipe.
- **allrecipes.com:** no model could open it. The site blocks automated fetching; the API answers "Recipe page unreachable", and the web app suggests a screenshot instead.

## Round 2: Opus 5.6, prompt with short warnings and no invented steps

The prompt was changed so that a warning is one short sentence saying what to check and what to do, missing amounts are combined into one warning, and steps only structure what the source says.

| Input | Seconds | Steps | Warnings |
|---|---|---|---|
| Fish stew | 8.2 | 14 | 1 |
| American pancakes | 5.4 | 10 | 3 |
| Hazelnut tops | 3.7 | 6 | 1 |
| Pasta sauce | 5.6 | 4 | 5 |
| allrecipes.com | 7.0 | Page unreachable | |
| koket.se | 13.3 | 15 | 3 |
| arla.se | 14.6 | 9 | 1 |

- Warnings are short and actionable, such as "Fyll i mängder för alla ingredienser utom socker." and "Kontrollera att \"Masala vin\" ska vara marsalavin."
- The pasta sauce's four steps come only from its notes ("salt torr panna", "Masala vin hög värme", "pasta vatten lite kvar" and the serving note), with the warning "Komplettera tillagningen, eftersom källan bara har korta noteringar."
- The pancakes read "Äggvita (3–4 st)", matching the recipe.

## Next evaluation

Run the same photos again before changing the model or the prompt, and compare with the tables above: correct ingredients and amounts, no invented steps, short warnings, and wait time.
