using FamilyRecipes.Api.DTOs.Requests;
using FamilyRecipes.Api.Exceptions;
using FamilyRecipes.Api.Images;
using FamilyRecipes.Api.RecipeImageGeneration;
using FamilyRecipes.Api.Services;
using Microsoft.Extensions.Logging.Abstractions;
using NSubstitute;
using NSubstitute.ExceptionExtensions;

namespace FamilyRecipes.Api.UnitTests.Services;

public sealed class RecipeImageGenerationServiceTests
{
    private static readonly byte[] Generated = [1, 2, 3];

    private readonly IRecipeImageGenerator _generator = Substitute.For<IRecipeImageGenerator>();
    private readonly IRecipeImageProcessor _processor = Substitute.For<IRecipeImageProcessor>();
    private readonly RecipeImageGenerationService _sut;

    public RecipeImageGenerationServiceTests()
    {
        _generator.GenerateAsync(Arg.Any<string>(), Arg.Any<CancellationToken>()).Returns(Generated);
        _processor.ToLosslessWebpAsync(Arg.Any<Stream>(), Arg.Any<CancellationToken>()).Returns(_ => new MemoryStream([9]));
        _sut = new RecipeImageGenerationService(_generator, _processor, NullLogger<RecipeImageGenerationService>.Instance);
    }

    [Fact]
    public async Task GenerateAsync_WritesTheIngredientsAsTheRecipePageShowsThem()
    {
        await _sut.GenerateAsync(
            new GenerateRecipeImageRequest
            {
                Title = "Pannkakor",
                Ingredients =
                [
                    new IngredientRequest { Name = "Vetemjöl", Amount = 2.5m, Unit = "dl" },
                    new IngredientRequest { Name = "Ägg", Amount = 3 },
                    new IngredientRequest { Name = "Salt" },
                ],
                Instructions = "Vispa ihop allt.",
            },
            TestContext.Current.CancellationToken);

        await _generator.Received(1).GenerateAsync(
            Arg.Is<string>(prompt =>
                prompt.Contains("Title: Pannkakor")
                && prompt.Contains("- 2,5 dl Vetemjöl\n")
                && prompt.Contains("- 3 Ägg\n")
                && prompt.Contains("- Salt\n")
                && prompt.Contains("Vispa ihop allt.")),
            Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task GenerateAsync_ReturnsTheLosslessPreviewOfTheGeneratedImage()
    {
        await using var preview = await _sut.GenerateAsync(Request(), TestContext.Current.CancellationToken);

        Assert.Equal([9], ((MemoryStream)preview).ToArray());
        await _processor.Received(1).ToLosslessWebpAsync(
            Arg.Is<Stream>(stream => ((MemoryStream)stream).ToArray().SequenceEqual(Generated)), Arg.Any<CancellationToken>());
        await _processor.DidNotReceive().ToWebpAsync(Arg.Any<Stream>(), Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task GenerateAsync_WhenTheImageFailsTheChecks_IsUnavailableRatherThanABadRequest()
    {
        _processor.ToLosslessWebpAsync(Arg.Any<Stream>(), Arg.Any<CancellationToken>())
            .ThrowsAsync(new InvalidRecipeImageException("Not an image."));

        var exception = await Assert.ThrowsAsync<RecipeImageGenerationException>(
            () => _sut.GenerateAsync(Request(), TestContext.Current.CancellationToken));

        Assert.Equal(RecipeImageGenerationFailure.Unavailable, exception.Failure);
    }

    private static GenerateRecipeImageRequest Request() =>
        new() { Title = "Pannkakor", Ingredients = [new IngredientRequest { Name = "Mjölk" }] };
}
