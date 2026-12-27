using FamilyRecipes.Api.DTOs.Responses;
using FamilyRecipes.Api.Exceptions;
using FamilyRecipes.Api.Images;
using FamilyRecipes.Api.Mappers;
using FamilyRecipes.Api.Models;
using FamilyRecipes.Api.Repositories;
using Microsoft.EntityFrameworkCore;

namespace FamilyRecipes.Api.Services;

// An image change is a recipe change: same owner rule, same version check, and the whole recipe comes back
// (ADR 0001). Storage and SQL are ordered so that a failure leaves an unused blob, never a missing image (ADR 0004).
public class RecipeImageService(
    IRecipeRepository recipeRepository,
    IUserService userService,
    IRecipeImageStore imageStore,
    IRecipeImageProcessor imageProcessor,
    TimeProvider timeProvider,
    ILogger<RecipeImageService> logger) : IRecipeImageService
{
    public async Task<RecipeResponse> SetImageAsync(
        int recipeId,
        byte[] version,
        Stream image,
        RecipeImageOrigin origin,
        CancellationToken cancellationToken)
    {
        var recipe = await GetOwnedRecipeAtVersionAsync(recipeId, version, cancellationToken);

        await using var webp = await imageProcessor.ToWebpAsync(image, cancellationToken);

        // A new name for every upload, so a name the recipe has stopped pointing at is never pointed at again.
        var newBlobName = $"recipes/{recipeId}/{Guid.NewGuid()}.webp";
        await imageStore.UploadAsync(newBlobName, webp, cancellationToken);

        var oldBlobName = recipe.ImageBlobName;
        // Both in the same row update, so the label can never belong to another image (ADR 0008).
        recipe.ImageBlobName = newBlobName;
        recipe.ImageOrigin = origin;

        try
        {
            await SaveAsync(recipe, version, cancellationToken);
        }
        catch (RecipeConflictException)
        {
            // The UPDATE matched no row, so nothing references the new blob.
            await imageStore.DeleteAsync(newBlobName);
            throw;
        }
        catch (Exception exception)
        {
            await DeleteIfUnreferencedAsync(recipeId, newBlobName, exception);
            throw;
        }

        // Only after the commit: until then the recipe still showed the old image.
        if (oldBlobName is not null)
        {
            await imageStore.DeleteAsync(oldBlobName);
        }

        return await recipe.ToResponseAsync(imageStore, cancellationToken);
    }

    public async Task<RecipeResponse> RemoveImageAsync(int recipeId, byte[] version, CancellationToken cancellationToken)
    {
        var recipe = await GetOwnedRecipeAtVersionAsync(recipeId, version, cancellationToken);
        var oldBlobName = recipe.ImageBlobName;

        // Already without an image. Nothing to change, so the version stays the same.
        if (oldBlobName is null)
        {
            return await recipe.ToResponseAsync(imageStore, cancellationToken);
        }

        recipe.ImageBlobName = null;
        recipe.ImageOrigin = null;

        // If this fails, the recipe may still point at the blob, so the blob is kept.
        await SaveAsync(recipe, version, cancellationToken);

        await imageStore.DeleteAsync(oldBlobName);

        return await recipe.ToResponseAsync(imageStore, cancellationToken);
    }

    private async Task<Recipe> GetOwnedRecipeAtVersionAsync(int recipeId, byte[] version, CancellationToken cancellationToken)
    {
        var recipe = await recipeRepository.GetByIdForUpdateAsync(recipeId, cancellationToken);

        if (recipe is null)
        {
            throw new RecipeNotFoundException(recipeId);
        }

        var currentUser = await userService.GetOrCreateCurrentAsync(cancellationToken);

        if (recipe.CreatedByUserId != currentUser.Id)
        {
            throw new RecipeForbiddenException(recipeId);
        }

        // Checked before the image is processed and uploaded, so a stale page costs no upload.
        if (!recipe.RowVersion.AsSpan().SequenceEqual(version))
        {
            throw new RecipeConflictException(recipeId);
        }

        recipe.CreatedByUser = currentUser;

        return recipe;
    }

    private async Task SaveAsync(Recipe recipe, byte[] version, CancellationToken cancellationToken)
    {
        recipe.UpdatedAt = timeProvider.GetUtcNow().UtcDateTime;
        recipeRepository.PrepareConcurrencyCheck(recipe, version);

        try
        {
            await recipeRepository.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            throw new RecipeConflictException(recipe.Id);
        }
    }

    // The save failed in a way that does not say whether it committed, for example a timeout. Read the recipe
    // again and delete the new blob only if the recipe does not point at it. When in doubt, keep the blob.
    private async Task DeleteIfUnreferencedAsync(int recipeId, string newBlobName, Exception saveException)
    {
        Recipe? current;

        try
        {
            current = await recipeRepository.GetByIdAsync(recipeId, CancellationToken.None);
        }
        catch (Exception readException)
        {
            logger.LogWarning(
                readException,
                "Could not check whether recipe {RecipeId} uses image {BlobName} after a failed save. The image is kept.",
                recipeId,
                newBlobName);
            return;
        }

        if (current?.ImageBlobName != newBlobName)
        {
            await imageStore.DeleteAsync(newBlobName);
            return;
        }

        // The save committed after all. The request still fails, and the recipe already shows the new image.
        logger.LogWarning(
            saveException,
            "Saving image {BlobName} for recipe {RecipeId} reported an error but was committed.",
            newBlobName,
            recipeId);
    }
}
