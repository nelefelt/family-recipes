# Categories are a fixed enum in the API, stored as text in a join table

A recipe's categories come from a fixed list the family agreed on, defined once in the API as a C# enum with stable English names (`Fish`, `MainCourse`, ...). Adding or renaming a category is a code change, on purpose: the list should stay short and identical for everyone, and recipe import can only suggest categories from a closed list. The API rejects unknown values, and the recipe import's JSON schema offers Claude the same enum values.

They are stored in a `RecipeCategories (RecipeId, Category)` table with both columns as the primary key, and the category saved as its name, not its number. The key stops a recipe from having the same category twice, and the names keep the table readable and safe if the enum is reordered. The key starts with `RecipeId`, so it is also the index that loads a recipe's categories. Search runs in the browser, so there is no index on `Category` alone: if filtering ever moves to the API, add one then. A recipe with no rows has no categories, so recipes written before categories existed keep working.

The Swedish labels, the two groups (Main ingredient, Dish type) and the display order live in the web app with the rest of the Swedish UI text, keyed by the enum type that OpenAPI generates. A `Record` over that type makes the TypeScript build fail if the API gains a category the web app has no label for.

## Considered Options

- **A `Categories` table seeded in the database.** Would let the list change without a deploy, but the family chose a fixed list, and it adds a join and the question of who may edit it.
- **A JSON column on `Recipe`** (EF Core primitive collection). One table fewer, but the database cannot stop duplicates and the values are hard to index if filtering moves server-side.
- **Storing the enum as an integer.** Smaller, but unreadable in the database and broken by reordering the enum.
