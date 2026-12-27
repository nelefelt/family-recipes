namespace FamilyRecipes.Api.RecipeImageGeneration;

// Why no image came back. The web app shows a different message for each.
public enum RecipeImageGenerationFailure
{
    // OpenAI's moderation refused the prompt or the image. Trying again with the same recipe does not help.
    Refused,

    // The project's monthly spend limit at OpenAI is reached. It lifts at the next monthly cycle.
    SpendLimitReached,

    // It took longer than RecipeImageGeneration:Timeout.
    TimedOut,

    // OpenAI could not be used: no key, a refused key, rate limits, an outage, or an unusable answer.
    Unavailable,
}

public sealed class RecipeImageGenerationException(RecipeImageGenerationFailure failure, string message) : Exception(message)
{
    public RecipeImageGenerationFailure Failure { get; } = failure;
}
