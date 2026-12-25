namespace FamilyRecipes.Api.RecipeImport;

// Why an import gave no recipe. The web app shows a different message for each.
public enum RecipeImportFailure
{
    // The photo or page was read, but it holds no recipe.
    NoRecipeFound,

    // Claude could not open the link.
    PageUnreachable,

    // The import took longer than RecipeImport:Timeout.
    TimedOut,

    // Claude could not be used: no key, the spend limit, rate limits, an outage, or an unusable answer.
    Unavailable,
}

public sealed class RecipeImportException(RecipeImportFailure failure, string message) : Exception(message)
{
    public RecipeImportFailure Failure { get; } = failure;
}
