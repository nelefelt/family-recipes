using FamilyRecipes.Api.Data;
using FamilyRecipes.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace FamilyRecipes.Api.Repositories;

public class RecipeRepository(AppDbContext dbContext) : IRecipeRepository
{
    public async Task<IReadOnlyList<Recipe>> GetAllAsync(CancellationToken cancellationToken)
    {
        return await dbContext.Recipes
            .AsNoTracking()
            .Include(recipe => recipe.CreatedByUser)
            .Include(recipe => recipe.Ingredients)
            .Include(recipe => recipe.Categories)
            // Three queries: recipes, ingredients, categories. Joined in one, every recipe row, instructions
            // included, would repeat once per ingredient and category pair for every recipe in the list.
            .AsSplitQuery()
            .OrderByDescending(recipe => recipe.CreatedAt)
            .ThenByDescending(recipe => recipe.Id)
            .ToListAsync(cancellationToken);
    }

    public Task<Recipe?> GetByIdAsync(int id, CancellationToken cancellationToken)
    {
        return dbContext.Recipes
            .AsNoTracking()
            .Include(recipe => recipe.CreatedByUser)
            .Include(recipe => recipe.Ingredients)
            .Include(recipe => recipe.Categories)
            // One recipe repeats only a few dozen times, so one round trip is cheaper than three.
            .AsSingleQuery()
            .FirstOrDefaultAsync(recipe => recipe.Id == id, cancellationToken);
    }

    public Task<bool> ExistsAsync(int id, CancellationToken cancellationToken)
    {
        return dbContext.Recipes.AnyAsync(recipe => recipe.Id == id, cancellationToken);
    }

    public Task<Recipe?> GetByIdForUpdateAsync(int id, CancellationToken cancellationToken)
    {
        return dbContext.Recipes
            .Include(recipe => recipe.Ingredients)
            .Include(recipe => recipe.Categories)
            .AsSingleQuery()
            .FirstOrDefaultAsync(recipe => recipe.Id == id, cancellationToken);
    }

    public Task<Recipe?> GetByIdempotencyKeyAsync(int ownerId, Guid idempotencyKey, CancellationToken cancellationToken)
    {
        return dbContext.Recipes
            .AsNoTracking()
            .Include(recipe => recipe.CreatedByUser)
            .Include(recipe => recipe.Ingredients)
            .Include(recipe => recipe.Categories)
            .AsSingleQuery()
            .FirstOrDefaultAsync(
                recipe => recipe.CreatedByUserId == ownerId && recipe.IdempotencyKey == idempotencyKey,
                cancellationToken);
    }

    public async Task AddAsync(Recipe recipe, CancellationToken cancellationToken)
    {
        await dbContext.Recipes.AddAsync(recipe, cancellationToken);
    }

    // Detaching does not cascade, so the ingredients and categories added with the recipe are detached one by
    // one. Iterates over copies: EF removes each detached row from the recipe's collection.
    public void Detach(Recipe recipe)
    {
        foreach (var ingredient in recipe.Ingredients.ToList())
        {
            dbContext.Entry(ingredient).State = EntityState.Detached;
        }

        foreach (var category in recipe.Categories.ToList())
        {
            dbContext.Entry(category).State = EntityState.Detached;
        }

        dbContext.Entry(recipe).State = EntityState.Detached;
    }

    // One DELETE statement with no prior read, so nothing can change in between. The database's
    // ON DELETE CASCADE removes the ingredients and categories. OUTPUT returns the image name of the row that
    // was actually deleted, not of an earlier read (ADR 0004).
    public async Task<DeletedRecipe?> DeleteOwnedAsync(int id, int ownerId, CancellationToken cancellationToken)
    {
        var deleted = await dbContext.Database
            .SqlQuery<DeletedRecipe>(
                $"DELETE FROM [Recipes] OUTPUT DELETED.[ImageBlobName] WHERE [Id] = {id} AND [CreatedByUserId] = {ownerId}")
            .ToListAsync(cancellationToken);

        return deleted.SingleOrDefault();
    }

    public void PrepareConcurrencyCheck(Recipe recipe, byte[] expectedVersion)
    {
        var entry = dbContext.Entry(recipe);

        // EF Core puts the original RowVersion in the UPDATE's WHERE clause, so use the client's version.
        entry.Property(r => r.RowVersion).OriginalValue = expectedVersion;

        // Ingredients and categories live in their own tables. Without this, a change to only those would not
        // update the recipe row, so the version would be neither checked nor changed.
        entry.Property(r => r.UpdatedAt).IsModified = true;
    }

    public Task SaveChangesAsync(CancellationToken cancellationToken)
    {
        return dbContext.SaveChangesAsync(cancellationToken);
    }
}
