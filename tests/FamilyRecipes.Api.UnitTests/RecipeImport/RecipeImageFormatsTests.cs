using System.Text;
using FamilyRecipes.Api.RecipeImport;

namespace FamilyRecipes.Api.UnitTests.RecipeImport;

public sealed class RecipeImageFormatsTests
{
    [Fact]
    public void Detect_Jpeg() =>
        Assert.Equal(RecipeImageFormat.Jpeg, RecipeImageFormats.Detect([0xFF, 0xD8, 0xFF, 0xE0, 0, 0]));

    [Fact]
    public void Detect_Png() =>
        Assert.Equal(RecipeImageFormat.Png, RecipeImageFormats.Detect([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0]));

    [Fact]
    public void Detect_WebP() =>
        Assert.Equal(RecipeImageFormat.WebP, RecipeImageFormats.Detect(Encoding.ASCII.GetBytes("RIFF\0\0\0\0WEBPVP8 ")));

    [Theory]
    [InlineData("GIF89a")]
    [InlineData("%PDF-1.7")]
    [InlineData("RIFF\0\0\0\0WAVE")]
    [InlineData("")]
    public void Detect_OtherFiles_ReturnsNull(string start) =>
        Assert.Null(RecipeImageFormats.Detect(Encoding.ASCII.GetBytes(start)));
}
