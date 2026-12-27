using FamilyRecipes.Api.Exceptions;
using FamilyRecipes.Api.RecipeImport;
using FamilyRecipes.Api.Services;
using NSubstitute;

namespace FamilyRecipes.Api.UnitTests.Services;

public sealed class RecipeImportServiceTests
{
    private static readonly byte[] Jpeg = [0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3];
    private static readonly byte[] Png = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 1];
    private static readonly Uri Link = new("https://example.com/recept/pannkakor");

    private readonly IRecipeReader _reader = Substitute.For<IRecipeReader>();
    private readonly RecipeImportService _sut;

    public RecipeImportServiceTests()
    {
        _sut = new RecipeImportService(_reader);
    }

    private static CancellationToken CancellationToken => TestContext.Current.CancellationToken;

    [Fact]
    public async Task ImportFromImagesAsync_SendsEveryPhotoInOrderWithTheFormatItsBytesShow()
    {
        IReadOnlyList<RecipeImage>? sent = null;
        _reader.ReadFromImagesAsync(Arg.Do<IReadOnlyList<RecipeImage>>(images => sent = images), Arg.Any<CancellationToken>())
            .Returns(Pancakes());

        var response = await _sut.ImportFromImagesAsync([new MemoryStream(Jpeg), new MemoryStream(Png)], CancellationToken);

        Assert.Equal("Pannkakor", response.Title);
        Assert.NotNull(sent);
        Assert.Collection(
            sent,
            first =>
            {
                Assert.Equal(RecipeImageFormat.Jpeg, first.Format);
                Assert.Equal(Jpeg, first.Data);
            },
            second => Assert.Equal(RecipeImageFormat.Png, second.Format));
    }

    [Fact]
    public async Task ImportFromImagesAsync_WhenOneFileIsNoImage_ThrowsWithoutCallingTheReader()
    {
        await Assert.ThrowsAsync<InvalidRecipeImageException>(() =>
            _sut.ImportFromImagesAsync([new MemoryStream(Jpeg), new MemoryStream("%PDF-1.7"u8.ToArray())], CancellationToken));

        await _reader.DidNotReceiveWithAnyArgs().ReadFromImagesAsync(default!, default);
    }

    [Fact]
    public async Task ImportFromLinkAsync_WhenTheReaderFindsNoRecipe_ThrowsNoRecipeFound()
    {
        _reader.ReadFromLinkAsync(Link, Arg.Any<CancellationToken>())
            .Returns(new ReadRecipe(false, null, null, [], [], ["Sidan innehåller inget recept."], []));

        var exception = await Assert.ThrowsAsync<RecipeImportException>(() => _sut.ImportFromLinkAsync(Link, CancellationToken));

        Assert.Equal(RecipeImportFailure.NoRecipeFound, exception.Failure);
    }

    [Fact]
    public async Task ImportFromLinkAsync_WhenTheRecipeIsFoundButEmpty_ThrowsNoRecipeFound()
    {
        _reader.ReadFromLinkAsync(Link, Arg.Any<CancellationToken>())
            .Returns(new ReadRecipe(true, " ", null, [new ReadIngredient("", 1, "dl")], [""], [], []));

        var exception = await Assert.ThrowsAsync<RecipeImportException>(() => _sut.ImportFromLinkAsync(Link, CancellationToken));

        Assert.Equal(RecipeImportFailure.NoRecipeFound, exception.Failure);
    }

    [Fact]
    public async Task ImportFromLinkAsync_WithOnlyIngredients_ReturnsThemForTheUserToComplete()
    {
        _reader.ReadFromLinkAsync(Link, Arg.Any<CancellationToken>())
            .Returns(new ReadRecipe(true, null, null, [new ReadIngredient("Mjölk", 6, "dl")], [], ["Instruktionerna saknas."], []));

        var response = await _sut.ImportFromLinkAsync(Link, CancellationToken);

        Assert.Equal("", response.Title);
        Assert.Single(response.Ingredients);
        Assert.Equal(["Instruktionerna saknas."], response.Warnings);
    }

    private static ReadRecipe Pancakes() =>
        new(true, "Pannkakor", null, [new ReadIngredient("Mjölk", 6, "dl")], ["Vispa ihop allt."], [], []);
}
