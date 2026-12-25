using FamilyRecipes.Api.DTOs.Requests;
using FamilyRecipes.Api.DTOs.Responses;
using FamilyRecipes.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Identity.Web.Resource;

namespace FamilyRecipes.Api.Controllers;

// Recipe import (ADR 0005): fills in a new recipe from photos or a link. Nothing is saved.
// Errors: 422 "No recipe found" or "Recipe page unreachable", 503 when Claude cannot be used, 504 on timeout.
[ApiController]
[Authorize]
[RequiredScope("access_as_user")]
[Route("api/recipe-imports")]
[Produces("application/json")]
[ProducesResponseType(StatusCodes.Status401Unauthorized)]
[ProducesResponseType(StatusCodes.Status403Forbidden)]
[ProducesResponseType<ProblemDetails>(StatusCodes.Status422UnprocessableEntity)]
[ProducesResponseType<ProblemDetails>(StatusCodes.Status503ServiceUnavailable)]
[ProducesResponseType<ProblemDetails>(StatusCodes.Status504GatewayTimeout)]
public class RecipeImportController(IRecipeImportService recipeImportService) : ControllerBase
{
    // One recipe can span a few pages. More photos make the import slower and dearer without helping.
    public const int MaxImages = 4;

    // The web app shrinks photos before sending them, so a real one is far smaller.
    // 3 MB stays under Claude's 5 MB image limit once base64 encoded.
    public const long MaxImageBytes = 3 * 1024 * 1024;

    // Room for the multipart boundaries and headers around the maximum number of maximum-size files.
    private const long MaxRequestBytes = MaxImages * MaxImageBytes + 64 * 1024;

    [HttpPost("images")]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(MaxRequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxRequestBytes)]
    [ProducesResponseType<RecipeImportResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status413PayloadTooLarge)]
    public async Task<ActionResult<RecipeImportResponse>> ImportFromImages(
        // 1–4 photos of one recipe, in page order: JPEG, PNG or WebP, at most 3 MB each. Never stored.
        List<IFormFile> images,
        CancellationToken cancellationToken)
    {
        if (images.Count is 0 or > MaxImages)
        {
            ModelState.AddModelError(nameof(images), $"Send between 1 and {MaxImages} images.");
            return ValidationProblem(ModelState);
        }

        if (images.Any(image => image.Length > MaxImageBytes))
        {
            return Problem(
                statusCode: StatusCodes.Status413PayloadTooLarge,
                title: "Recipe import image too large",
                detail: $"Each image can be at most {MaxImageBytes / (1024 * 1024)} MB.");
        }

        var streams = images.Select(image => image.OpenReadStream()).ToList();
        try
        {
            var recipe = await recipeImportService.ImportFromImagesAsync(streams, cancellationToken);
            return Ok(recipe);
        }
        finally
        {
            foreach (var stream in streams)
            {
                await stream.DisposeAsync();
            }
        }
    }

    [HttpPost("link")]
    [Consumes("application/json")]
    [ProducesResponseType<RecipeImportResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<RecipeImportResponse>> ImportFromLink(
        ImportRecipeFromLinkRequest request,
        CancellationToken cancellationToken)
    {
        if (!Uri.TryCreate(request.Url.Trim(), UriKind.Absolute, out var link)
            || (link.Scheme != Uri.UriSchemeHttps && link.Scheme != Uri.UriSchemeHttp))
        {
            ModelState.AddModelError(nameof(request.Url), "The link must be an http or https address.");
            return ValidationProblem(ModelState);
        }

        var recipe = await recipeImportService.ImportFromLinkAsync(link, cancellationToken);

        return Ok(recipe);
    }
}
