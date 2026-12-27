using FamilyRecipes.Api.DTOs.Requests;
using FamilyRecipes.Api.RecipeImageGeneration;
using FamilyRecipes.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Identity.Web.Resource;

namespace FamilyRecipes.Api.Controllers;

// An AI-generated image of the recipe in the form (ADR 0008). It belongs to no recipe, because a new recipe has
// no id yet, and nothing is stored: Save uploads the preview with origin AiGenerated.
// Errors: 422 "Recipe image refused", 429 "Recipe image limit reached", 503 "Recipe image generation paused"
// (the monthly spend limit) or "Recipe image generation unavailable", 504 on timeout.
[ApiController]
[Authorize]
[RequiredScope("access_as_user")]
[Route("api/recipe-images")]
[ProducesResponseType(StatusCodes.Status401Unauthorized)]
[ProducesResponseType(StatusCodes.Status403Forbidden)]
public class RecipeImageGenerationController(IRecipeImageGenerationService generationService) : ControllerBase
{
    [HttpPost("generate")]
    [Consumes("application/json")]
    [RecipeImageGenerationLimit]
    [ProducesResponseType<Stream>(StatusCodes.Status200OK, "image/webp")]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status422UnprocessableEntity)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status429TooManyRequests)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status503ServiceUnavailable)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status504GatewayTimeout)]
    public async Task<IActionResult> Generate(GenerateRecipeImageRequest request, CancellationToken cancellationToken)
    {
        var image = await generationService.GenerateAsync(request, cancellationToken);

        return File(image, "image/webp");
    }
}
