# Recipe import evaluation

Runs recipe photos and links through one or more Claude models with the API's own `ClaudeRecipeReader`, the same prompt and schema as production, and writes the results side by side. Use it before changing `RecipeImport:Model` or the prompt in `RecipeImportPrompt.cs`, and compare with the reference in [docs/evaluations](../../docs/evaluations/).

Every run calls the Claude API and costs money (about 0.10 USD per photo for all three models, more for links). It is not in `FamilyRecipes.slnx`, so CI never runs it.

## Run

1. Put the test photos (JPEG, PNG or WebP) in a folder outside the repo; they are private. Each photo is one recipe. A subfolder is one recipe on several photos, sent in file-name order like pages. Add an optional `links.txt` with one recipe URL per line.
2. The key is read from the API's user secrets (`RecipeImport:ApiKey`, see [docs/deploy.md](../../docs/deploy.md)) or from `ANTHROPIC_API_KEY`.
3. Run, optionally with a comma-separated list of models (default: Haiku 5.5, Sonnet 5.6 and Opus 5.6):

```
dotnet run --project tools/RecipeImportEvaluation -- C:\dev\recipe-model-test claude-opus-5-6
```

Photos are shrunk to 1600 px JPEG first, as the web app does. Each run writes `results/<date-time>/summary.md` and one JSON file per input and model in the photo folder.
