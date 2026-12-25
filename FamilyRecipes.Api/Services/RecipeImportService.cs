using FamilyRecipes.Api.DTOs.Responses;
using FamilyRecipes.Api.Exceptions;
using FamilyRecipes.Api.RecipeImport;

namespace FamilyRecipes.Api.Services;

// Recipe import (ADR 0005): reads a recipe from photos or a link and returns it as a filled-in form.
// Saves nothing. The photos are only held in memory for this request.
public class RecipeImportService(IRecipeReader recipeReader) : IRecipeImportService
{
    public async Task<RecipeImportResponse> ImportFromImagesAsync(IReadOnlyList<Stream> images, CancellationToken cancellationToken)
    {
        var recipeImages = new List<RecipeImage>(images.Count);

        foreach (var image in images)
        {
            using var buffer = new MemoryStream();
            await image.CopyToAsync(buffer, cancellationToken);
            var bytes = buffer.ToArray();

            var format = RecipeImageFormats.Detect(bytes)
                ?? throw new InvalidRecipeImageException("Every image must be JPEG, PNG or WebP.");

            recipeImages.Add(new RecipeImage(bytes, format));
        }

        var recipe = await recipeReader.ReadFromImagesAsync(recipeImages, cancellationToken);
        return ToResponse(recipe, "The images hold no recipe.");
    }

    public async Task<RecipeImportResponse> ImportFromLinkAsync(Uri link, CancellationToken cancellationToken)
    {
        var recipe = await recipeReader.ReadFromLinkAsync(link, cancellationToken);
        return ToResponse(recipe, "The page holds no recipe.");
    }

    private static RecipeImportResponse ToResponse(ReadRecipe recipe, string noRecipeMessage)
    {
        var response = RecipeImportMapper.ToResponse(recipe);

        if (!recipe.RecipeFound || RecipeImportMapper.IsEmpty(response))
        {
            throw new RecipeImportException(RecipeImportFailure.NoRecipeFound, noRecipeMessage);
        }

        return response;
    }
}
