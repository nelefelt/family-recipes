using FamilyRecipes.Api.RecipeImageGeneration;
using FamilyRecipes.Api.RecipeImport;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;

namespace FamilyRecipes.Api.Exceptions;

public class ApiExceptionHandler(ILogger<ApiExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext,
        Exception exception,
        CancellationToken cancellationToken)
    {
        var (statusCode, title, detail) = exception switch
        {
            RecipeNotFoundException => (
                StatusCodes.Status404NotFound,
                "Recipe not found",
                exception.Message),
            RecipeForbiddenException => (
                StatusCodes.Status403Forbidden,
                "Recipe forbidden",
                "You can only change your own recipes."),
            RecipeConflictException => (
                StatusCodes.Status409Conflict,
                "Recipe conflict",
                "The recipe has been changed since you loaded it. Load the latest version and try again."),
            IdempotencyKeyReusedException => (
                StatusCodes.Status422UnprocessableEntity,
                "Idempotency key reused",
                "This Idempotency-Key was already used with different content. Send a new key for a new recipe."),
            InvalidRecipeImageException => (
                StatusCodes.Status400BadRequest,
                "Invalid recipe image",
                exception.Message),
            RecipeImportException { Failure: RecipeImportFailure.NoRecipeFound } => (
                StatusCodes.Status422UnprocessableEntity,
                "No recipe found",
                exception.Message),
            RecipeImportException { Failure: RecipeImportFailure.PageUnreachable } => (
                StatusCodes.Status422UnprocessableEntity,
                "Recipe page unreachable",
                exception.Message),
            RecipeImportException { Failure: RecipeImportFailure.TimedOut } => (
                StatusCodes.Status504GatewayTimeout,
                "Recipe import timed out",
                exception.Message),
            RecipeImportException => (
                StatusCodes.Status503ServiceUnavailable,
                "Recipe import unavailable",
                exception.Message),
            RecipeImageGenerationException { Failure: RecipeImageGenerationFailure.Refused } => (
                StatusCodes.Status422UnprocessableEntity,
                "Recipe image refused",
                exception.Message),
            RecipeImageGenerationException { Failure: RecipeImageGenerationFailure.SpendLimitReached } => (
                StatusCodes.Status503ServiceUnavailable,
                "Recipe image generation paused",
                exception.Message),
            RecipeImageGenerationException { Failure: RecipeImageGenerationFailure.TimedOut } => (
                StatusCodes.Status504GatewayTimeout,
                "Recipe image generation timed out",
                exception.Message),
            RecipeImageGenerationException => (
                StatusCodes.Status503ServiceUnavailable,
                "Recipe image generation unavailable",
                exception.Message),
            CurrentUserIdentityException => (
                StatusCodes.Status401Unauthorized,
                "Invalid user identity",
                "A valid authenticated user identity is required."),
            _ => (
                StatusCodes.Status500InternalServerError,
                "An unexpected error occurred",
                null)
        };

        switch (exception)
        {
            case RecipeNotFoundException:
            case RecipeForbiddenException:
            case RecipeConflictException:
            case IdempotencyKeyReusedException:
            case InvalidRecipeImageException:
            // ClaudeRecipeReader has already logged why.
            case RecipeImportException:
            // OpenAiRecipeImageGenerator has already logged why.
            case RecipeImageGenerationException:
                break;
            case CurrentUserIdentityException:
                logger.LogWarning(exception, "The current user identity is invalid.");
                break;
            default:
                logger.LogError(exception, "An unexpected error occurred");
                break;
        }

        httpContext.Response.StatusCode = statusCode;

        var problemDetails = new ProblemDetails
        {
            Status = statusCode,
            Title = title,
            Detail = detail
        };

        await httpContext.Response.WriteAsJsonAsync(problemDetails, cancellationToken);

        return true;
    }
}
