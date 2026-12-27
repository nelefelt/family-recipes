using FamilyRecipes.Api.DTOs.Responses;
using FamilyRecipes.Api.Images;
using FamilyRecipes.Api.Models;

namespace FamilyRecipes.Api.Mappers;

public static class RecipeMapper
{
    // Async because the image link is signed when the response is made (ADR 0002).
    public static async Task<RecipeResponse> ToResponseAsync(
        this Recipe recipe,
        IRecipeImageStore imageStore,
        CancellationToken cancellationToken)
    {
        var imageUrl = await imageStore.GetReadUriAsync(recipe.ImageBlobName, cancellationToken);

        return new RecipeResponse
        {
            Id = recipe.Id,
            Title = recipe.Title,
            Description = recipe.Description,
            Portions = recipe.Portions,
            Instructions = recipe.Instructions,
            CreatedByUserId = recipe.CreatedByUserId,
            CreatedByUserName = recipe.CreatedByUser.Name,
            CreatedAt = recipe.CreatedAt,
            UpdatedAt = recipe.UpdatedAt,
            Ingredients = recipe.Ingredients.Select(ingredient => ingredient.ToResponse()).ToList(),
            Categories = recipe.Categories.Select(assignment => assignment.Category).Order().ToList(),
            ImageUrl = imageUrl?.AbsoluteUri,
            // A row from before the column existed has an image but no origin: that image is a photo.
            ImageOrigin = recipe.ImageBlobName is null ? null : recipe.ImageOrigin ?? RecipeImageOrigin.Photo,
            Version = recipe.RowVersion
        };
    }

    public static IngredientResponse ToResponse(this Ingredient ingredient)
    {
        return new IngredientResponse
        {
            Id = ingredient.Id,
            Name = ingredient.Name,
            Amount = ingredient.Amount,
            Unit = ingredient.Unit
        };
    }
}
