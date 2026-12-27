using FamilyRecipes.Api.Health;

namespace FamilyRecipes.Api.UnitTests.Health;

public sealed class BuildVersionTests
{
    [Theory]
    [InlineData("1.0.0+75707d8298cfdcc87a6dfdca2d82544d8ac54995", "75707d8298cfdcc87a6dfdca2d82544d8ac54995")]
    [InlineData("1.0.0+abc123", "abc123")]
    public void FromInformationalVersion_WithSourceRevision_ReturnsRevision(string informationalVersion, string expected)
    {
        Assert.Equal(expected, BuildVersion.FromInformationalVersion(informationalVersion));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("1.0.0")]
    [InlineData("1.0.0+")]
    public void FromInformationalVersion_WithoutSourceRevision_ReturnsNull(string? informationalVersion)
    {
        Assert.Null(BuildVersion.FromInformationalVersion(informationalVersion));
    }
}
