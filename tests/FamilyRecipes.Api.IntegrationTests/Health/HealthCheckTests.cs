using System.Net;
using System.Reflection;
using FamilyRecipes.Api.Health;
using FamilyRecipes.Api.IntegrationTests.Infrastructure;

namespace FamilyRecipes.Api.IntegrationTests.Health;

[Collection(IntegrationTestCollection.Name)]
public sealed class HealthCheckTests(FamilyRecipesApiFactory factory) : IntegrationTestBase(factory)
{
    [Theory]
    [InlineData("/health")]
    [InlineData("/health/ready")]
    public async Task HealthEndpoint_WithoutAuthentication_ReturnsHealthy(string path)
    {
        var client = Factory.CreateClient();

        var response = await client.GetAsync(path, TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("Healthy", await response.Content.ReadAsStringAsync(TestContext.Current.CancellationToken));
    }

    // The deploy smoke test compares this header with the commit it deployed (docs/deploy.md).
    [Theory]
    [InlineData("/health")]
    [InlineData("/health/ready")]
    public async Task HealthEndpoint_ReturnsBuildVersionOfTheApiAssembly(string path)
    {
        var client = Factory.CreateClient();
        var informationalVersion = typeof(BuildVersion).Assembly
            .GetCustomAttribute<AssemblyInformationalVersionAttribute>()!.InformationalVersion;
        // Every build in a git checkout has a source revision ("1.0.0+<sha>"); CI also passes it explicitly.
        var expected = BuildVersion.FromInformationalVersion(informationalVersion);
        Assert.NotNull(expected);

        var response = await client.GetAsync(path, TestContext.Current.CancellationToken);

        Assert.True(response.Headers.TryGetValues(BuildVersion.HeaderName, out var values));
        Assert.Equal(expected, Assert.Single(values));
    }
}
