# AI recipe images: model choice, December 2026

Reference for future evaluations of AI-generated recipe images (ADR 0008). Run with [tools/RecipeImageEvaluation](../../tools/RecipeImageEvaluation/). The generated images are not in the repo.

**Decision:** OpenAI `gpt-image-2.6-flare`, medium quality, without a Claude scene step. The image quality was about even. It was twice as fast as the other candidate, cost the same, and its hard spend limit is documented to stop requests.

## Setup

- **Candidates:** OpenAI `gpt-image-2.6-flare` and Google `gemini-nano-banana-3`, the newest general models from each provider on 2026-12-27.
- **Prompt:** the same style template (`ImagePrompt.cs`) plus each recipe's title, ingredients and instructions in Swedish.
- **Settings:** 3:2 at 1248 × 832, each provider's middle quality, PNG, and one attempt per image.
- **Recipes:** ten varied home recipes: meatballs, kalops, Janssons frestelse, raggmunk, baked salmon (on purpose without lemon), lentil salad, pea soup, chicken stew, kladdkaka and cinnamon buns. For the three dishes an image model was most likely to get wrong (kalops, Janssons, raggmunk), Claude first wrote a scene description, and both providers also got the template with it.
- **Judging:** the family member judged blind. The images were in random order under letters with random file names, and the key was opened only after judging. The judge picked the best image per recipe and scored two recipes on photorealism, recipe fidelity and visual quality from 1 to 5.

## Results

| Recipe | Best image | Scores of the others (realism/fidelity/quality) |
|---|---|---|
| Meatballs | Google (5/5/5) | OpenAI 4/4/3 |
| Kalops | OpenAI + Claude scene (5/5/5) | OpenAI 4/4/4, Google 4/3/4, Google + scene 3/3/3 |
| Janssons frestelse | OpenAI | |
| Raggmunk | OpenAI | |
| Baked salmon | OpenAI | |
| Lentil salad | Google | |
| Pea soup | Google | |
| Chicken stew | Google | |
| Kladdkaka | OpenAI | |
| Cinnamon buns | OpenAI | |

OpenAI was best on 6 recipes and Google on 4. With ten recipes that is close to even: each model is better on some dishes.

| | OpenAI gpt-image-2.6-flare | Google Nano Banana 3 |
|---|---|---|
| Seconds, median (max) | 6.6 (7.3) | 12.1 (19.8) |
| With the Claude scene step | 9.8 (10.2) | 18.8 (21.4) |
| Cost per image | 0.032 USD (from usage tokens) | 0.034 USD (list price per 1K image) |
| Failures | 0 of 13 | 0 of 13 |
| Spend limit that stops requests | Project hard limit, 429 `project_spend_limit_exceeded` | Project cap is experimental; only a prepaid balance at zero stops requests (402) |

The whole run cost about 0.85 USD.

## The Claude scene step

It won 1 of the 3 hard dishes (kalops, 5 against 4 without it). Janssons and raggmunk were best without it, and it made Google's kalops worse. It adds a call and 3–4 seconds, and production does not use it.

## Next evaluation

Before changing the model, the quality or the template, run the same recipes again and judge blind. Compare with the tables above: what wins, how long it takes, and whether a model adds ingredients that are not in the recipe.
