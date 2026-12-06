namespace FamilyRecipes.Api.Exceptions;

public class InvalidRecipeImageException(string message, Exception? innerException = null)
    : Exception(message, innerException);
