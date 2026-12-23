using System.Net;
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
}
