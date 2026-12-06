namespace FamilyRecipes.Api.Repositories;

// What is left to clean up after a recipe row is deleted.
public sealed class DeletedRecipe
{
    public string? ImageBlobName { get; init; }
}
