using System.Globalization;
using FamilyRecipes.Api.DTOs.Requests;
using FamilyRecipes.Api.Exceptions;
using FamilyRecipes.Api.Images;
using FamilyRecipes.Api.RecipeImageGeneration;

namespace FamilyRecipes.Api.Services;

// An AI-generated recipe image (ADR 0008): prompt from the form, one image from the model, and the API's own
// image checks before anything goes back. The preview is not stored; Save uploads it like a photo.
public class RecipeImageGenerationService(
    IRecipeImageGenerator generator,
    IRecipeImageProcessor imageProcessor,
    ILogger<RecipeImageGenerationService> logger) : IRecipeImageGenerationService
{
    private static readonly CultureInfo Swedish = CultureInfo.GetCultureInfo("sv-SE");

    public async Task<Stream> GenerateAsync(GenerateRecipeImageRequest request, CancellationToken cancellationToken)
    {
        var prompt = RecipeImagePrompt.For(request.Title, request.Ingredients.Select(Describe), request.Instructions);
        var image = await generator.GenerateAsync(prompt, cancellationToken);

        try
        {
            // The same header, format and size checks as an upload, and no metadata kept.
            return await imageProcessor.ToLosslessWebpAsync(new MemoryStream(image), cancellationToken);
        }
        catch (InvalidRecipeImageException exception)
        {
            // Not the family member's fault, so not a 400.
            logger.LogError(exception, "The generated recipe image failed the image checks.");
            throw new RecipeImageGenerationException(
                RecipeImageGenerationFailure.Unavailable, "The generated image could not be used.");
        }
    }

    // "2,5 dl vetemjöl", as the recipe page shows it.
    private static string Describe(IngredientRequest ingredient)
    {
        var amount = ingredient.Amount?.ToString("0.##", Swedish);
        return string.Join(' ', new[] { amount, ingredient.Unit?.Trim(), ingredient.Name.Trim() }.Where(part => !string.IsNullOrEmpty(part)));
    }
}
