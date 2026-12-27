# Recipe image evaluation

A blind test of AI-generated recipe images (ADR 0008). Every recipe in `recipes.json` goes to OpenAI (`gpt-image-2.6-flare`) and Google (`gemini-nano-banana-3`) with the same style template (`ImagePrompt.cs`), at the same size (3:2, 1248 × 832), in each provider's middle quality, as PNG. For the recipes marked `hard`, Claude first writes a scene description and both providers also get the template with it. Each image is tried once, with no retries, as in production.

Every run costs money: about 0.04 USD per image, so roughly 1 USD for all ten recipes. The tool is not in `FamilyRecipes.slnx`, so CI never runs it.

## Keys

The keys are read from the API project's user secrets, the same place as the recipe import key. Environment variables also work.

| Secret | Environment variable | Used for |
|---|---|---|
| `RecipeImageEvaluation:OpenAiApiKey` | `OPENAI_API_KEY` | OpenAI images |
| `RecipeImageEvaluation:GeminiApiKey` | `GEMINI_API_KEY` | Google images |
| `RecipeImport:ApiKey` (already set) | `ANTHROPIC_API_KEY` | The Claude scene step |

```
dotnet user-secrets set "RecipeImageEvaluation:OpenAiApiKey" "<key>" --project FamilyRecipes.Api
dotnet user-secrets set "RecipeImageEvaluation:GeminiApiKey" "<key>" --project FamilyRecipes.Api
```

## Run

```
dotnet run --project tools/RecipeImageEvaluation -- C:\dev\recipe-image-test
```

Add a comma-separated list of recipe ids to run only those, for example `lax,kalops`. Each run writes a new folder under the output folder:

- `index.html`: the page to judge on. The images are in random order under letters, with random file names.
- `key.json`: which image came from which provider and variant, plus time and cost. Do not open it before judging.
- `results-open-after-judging.md`: median and maximum time, failures and cost per provider and variant.
- `prompts.txt`: the exact prompts that were sent.
