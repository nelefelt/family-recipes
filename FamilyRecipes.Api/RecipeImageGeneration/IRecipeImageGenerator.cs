namespace FamilyRecipes.Api.RecipeImageGeneration;

// Makes one image from a prompt. One implementation, OpenAI (ADR 0008); the interface is the seam for tests.
public interface IRecipeImageGenerator
{
    // The image file as the model returned it. Throws RecipeImageGenerationException when there is none.
    // Cancelling stops the request; the provider may still bill an image it had already started.
    Task<byte[]> GenerateAsync(string prompt, CancellationToken cancellationToken);
}
