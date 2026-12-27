using System.ComponentModel.DataAnnotations;
using FamilyRecipes.Api.DTOs.Responses;
using FamilyRecipes.Api.Images;
using FamilyRecipes.Api.Models;
using FamilyRecipes.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Identity.Web.Resource;

namespace FamilyRecipes.Api.Controllers;

// The recipe image as its own resource (ADR 0001). Both calls return the whole recipe with its new version.
[ApiController]
[Authorize]
[RequiredScope("access_as_user")]
[Route("api/recipes/{recipeId:int}/image")]
[Produces("application/json")]
[ProducesResponseType(StatusCodes.Status401Unauthorized)]
[ProducesResponseType(StatusCodes.Status403Forbidden)]
public class RecipeImageController(IRecipeImageService recipeImageService) : ControllerBase
{
    // The recipe version travels in a header because DELETE has no body. Base64, the same value as RecipeResponse.version.
    private const string VersionHeader = "Recipe-Version";

    // Room for the multipart boundaries and headers around a file of the maximum size.
    private const long MaxRequestBytes = RecipeImageProcessor.MaxUploadBytes + 64 * 1024;

    [HttpPut]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(MaxRequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxRequestBytes)]
    [ProducesResponseType<RecipeResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status413PayloadTooLarge)]
    public async Task<ActionResult<RecipeResponse>> SetRecipeImage(
        int recipeId,
        [FromHeader(Name = VersionHeader), Required] string recipeVersion,
        // JPEG, PNG or WebP, at most 5 MB and 4096 × 4096 pixels. Stored as WebP.
        IFormFile image,
        // Photo (the default) or AiGenerated (ADR 0008). By name only.
        [FromForm] string? origin,
        CancellationToken cancellationToken)
    {
        if (!TryParseOrigin(origin, out var imageOrigin))
        {
            ModelState.AddModelError(nameof(origin), "The origin must be Photo or AiGenerated.");
            return ValidationProblem(ModelState);
        }

        if (image.Length > RecipeImageProcessor.MaxUploadBytes)
        {
            return Problem(
                statusCode: StatusCodes.Status413PayloadTooLarge,
                title: "Recipe image too large",
                detail: $"The image can be at most {RecipeImageProcessor.MaxUploadBytes / (1024 * 1024)} MB.");
        }

        if (!TryParseVersion(recipeVersion, out var version))
        {
            return InvalidVersion();
        }

        await using var stream = image.OpenReadStream();
        var recipe = await recipeImageService.SetImageAsync(recipeId, version, stream, imageOrigin, cancellationToken);

        return Ok(recipe);
    }

    [HttpDelete]
    [ProducesResponseType<RecipeResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<RecipeResponse>> RemoveRecipeImage(
        int recipeId,
        [FromHeader(Name = VersionHeader), Required] string recipeVersion,
        CancellationToken cancellationToken)
    {
        if (!TryParseVersion(recipeVersion, out var version))
        {
            return InvalidVersion();
        }

        var recipe = await recipeImageService.RemoveImageAsync(recipeId, version, cancellationToken);

        return Ok(recipe);
    }

    private static bool TryParseVersion(string value, out byte[] version)
    {
        try
        {
            version = Convert.FromBase64String(value);
            return version.Length > 0;
        }
        catch (FormatException)
        {
            version = [];
            return false;
        }
    }

    // Missing means a photo. Otherwise the exact name: Enum.TryParse would also take "1" or "aigenerated".
    private static bool TryParseOrigin(string? value, out RecipeImageOrigin origin)
    {
        origin = RecipeImageOrigin.Photo;

        if (value is null)
        {
            return true;
        }

        foreach (var candidate in Enum.GetValues<RecipeImageOrigin>())
        {
            if (candidate.ToString() == value)
            {
                origin = candidate;
                return true;
            }
        }

        return false;
    }

    private ActionResult InvalidVersion()
    {
        ModelState.AddModelError(VersionHeader, $"The {VersionHeader} header must be the recipe's version in base64.");
        return ValidationProblem(ModelState);
    }
}
