using System.Net;
using System.Net.Http.Json;
using FamilyRecipes.Api.IntegrationTests.Infrastructure;

namespace FamilyRecipes.Api.IntegrationTests.Favorites;

[Collection(IntegrationTestCollection.Name)]
public sealed class FavoriteTests(FamilyRecipesApiFactory factory) : IntegrationTestBase(factory)
{
    [Fact]
    public async Task GetFavorites_ReturnsOnlyTheSignedInUsersFavorites()
    {
        var userA = await SeedUserAsync("user-a", "User A");
        var userB = await SeedUserAsync("user-b", "User B");
        var first = await SeedRecipeAsync(userB.Id, "Flour");
        var second = await SeedRecipeAsync(userB.Id, "Sugar");
        await SeedFavoriteAsync(userA.Id, first.Id);
        await SeedFavoriteAsync(userB.Id, second.Id);
        var client = Factory.CreateAuthenticatedClient("user-a", "User A");
        var cancellationToken = TestContext.Current.CancellationToken;

        var response = await client.GetAsync("/api/users/me/favorites", cancellationToken);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<List<int>>(cancellationToken);
        Assert.Equal([first.Id], body);
    }

    [Fact]
    public async Task GetFavorites_WithoutFavorites_ReturnsEmptyList()
    {
        var client = Factory.CreateAuthenticatedClient("user-a", "User A");
        var cancellationToken = TestContext.Current.CancellationToken;

        var response = await client.GetAsync("/api/users/me/favorites", cancellationToken);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<List<int>>(cancellationToken);
        Assert.NotNull(body);
        Assert.Empty(body);
    }

    [Fact]
    public async Task AddFavorite_StoresItForTheUserFromTheToken()
    {
        var owner = await SeedUserAsync("user-a", "User A");
        var recipe = await SeedRecipeAsync(owner.Id, "Flour");
        var client = Factory.CreateAuthenticatedClient("user-b", "User B");

        var response = await client.PutAsync(
            $"/api/users/me/favorites/{recipe.Id}", null, TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        var userB = Assert.Single(await GetUsersAsync(), user => user.ExternalUserId == "user-b");
        Assert.Equal([recipe.Id], await GetFavoriteRecipeIdsAsync(userB.Id));
        Assert.Empty(await GetFavoriteRecipeIdsAsync(owner.Id));
    }

    [Fact]
    public async Task AddFavorite_Twice_ReturnsNoContentAndStoresOneRow()
    {
        var user = await SeedUserAsync("user-a", "User A");
        var recipe = await SeedRecipeAsync(user.Id, "Flour");
        var client = Factory.CreateAuthenticatedClient("user-a", "User A");
        var cancellationToken = TestContext.Current.CancellationToken;

        var firstResponse = await client.PutAsync($"/api/users/me/favorites/{recipe.Id}", null, cancellationToken);
        var secondResponse = await client.PutAsync($"/api/users/me/favorites/{recipe.Id}", null, cancellationToken);

        Assert.Equal(HttpStatusCode.NoContent, firstResponse.StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, secondResponse.StatusCode);
        Assert.Equal([recipe.Id], await GetFavoriteRecipeIdsAsync(user.Id));
    }

    // Smoke test of the invariant. Passing does not prove the requests overlapped.
    [Fact]
    public async Task AddFavorite_CalledInParallel_ReturnsNoContentForAllAndStoresOneRow()
    {
        var user = await SeedUserAsync("user-a", "User A");
        var recipe = await SeedRecipeAsync(user.Id, "Flour");
        var client = Factory.CreateAuthenticatedClient("user-a", "User A");
        var cancellationToken = TestContext.Current.CancellationToken;

        var responses = await Task.WhenAll(Enumerable.Range(0, 5).Select(_ =>
            client.PutAsync($"/api/users/me/favorites/{recipe.Id}", null, cancellationToken)));

        Assert.All(responses, response => Assert.Equal(HttpStatusCode.NoContent, response.StatusCode));
        Assert.Equal([recipe.Id], await GetFavoriteRecipeIdsAsync(user.Id));
    }

    [Fact]
    public async Task AddFavorite_WhenRecipeDoesNotExist_ReturnsNotFound()
    {
        var user = await SeedUserAsync("user-a", "User A");
        var client = Factory.CreateAuthenticatedClient("user-a", "User A");

        var response = await client.PutAsync("/api/users/me/favorites/1", null, TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Empty(await GetFavoriteRecipeIdsAsync(user.Id));
    }

    [Fact]
    public async Task AddAndRemoveFavorite_LeaveTheRecipeUnchanged()
    {
        var owner = await SeedUserAsync("user-a", "User A");
        var recipe = await SeedRecipeAsync(owner.Id, "Flour");
        var before = await FindRecipeAsync(recipe.Id);
        var client = Factory.CreateAuthenticatedClient("user-a", "User A");
        var cancellationToken = TestContext.Current.CancellationToken;

        await client.PutAsync($"/api/users/me/favorites/{recipe.Id}", null, cancellationToken);
        var afterAdd = await FindRecipeAsync(recipe.Id);
        await client.DeleteAsync($"/api/users/me/favorites/{recipe.Id}", cancellationToken);
        var afterRemove = await FindRecipeAsync(recipe.Id);

        Assert.NotNull(before);
        foreach (var after in new[] { afterAdd, afterRemove })
        {
            Assert.NotNull(after);
            Assert.Equal(before.RowVersion, after.RowVersion);
            Assert.Equal(before.UpdatedAt, after.UpdatedAt);
            Assert.Equal(before.Title, after.Title);
        }
    }

    [Fact]
    public async Task RemoveFavorite_RemovesOnlyThatFavoriteForThatUser()
    {
        var userA = await SeedUserAsync("user-a", "User A");
        var userB = await SeedUserAsync("user-b", "User B");
        var first = await SeedRecipeAsync(userA.Id, "Flour");
        var second = await SeedRecipeAsync(userA.Id, "Sugar");
        await SeedFavoriteAsync(userA.Id, first.Id);
        await SeedFavoriteAsync(userA.Id, second.Id);
        await SeedFavoriteAsync(userB.Id, first.Id);
        var client = Factory.CreateAuthenticatedClient("user-a", "User A");

        var response = await client.DeleteAsync(
            $"/api/users/me/favorites/{first.Id}", TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal([second.Id], await GetFavoriteRecipeIdsAsync(userA.Id));
        Assert.Equal([first.Id], await GetFavoriteRecipeIdsAsync(userB.Id));
    }

    [Fact]
    public async Task RemoveFavorite_WhenNotAFavorite_ReturnsNoContent()
    {
        var user = await SeedUserAsync("user-a", "User A");
        var recipe = await SeedRecipeAsync(user.Id, "Flour");
        var client = Factory.CreateAuthenticatedClient("user-a", "User A");

        var response = await client.DeleteAsync(
            $"/api/users/me/favorites/{recipe.Id}", TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
    }

    [Fact]
    public async Task RemoveFavorite_WhenRecipeDoesNotExist_ReturnsNotFound()
    {
        var client = Factory.CreateAuthenticatedClient("user-a", "User A");

        var response = await client.DeleteAsync("/api/users/me/favorites/1", TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task DeleteRecipe_RemovesItsFavoritesForEveryone()
    {
        var owner = await SeedUserAsync("user-a", "User A");
        var other = await SeedUserAsync("user-b", "User B");
        var recipe = await SeedRecipeAsync(owner.Id, "Flour");
        await SeedFavoriteAsync(owner.Id, recipe.Id);
        await SeedFavoriteAsync(other.Id, recipe.Id);
        var client = Factory.CreateAuthenticatedClient("user-a", "User A");

        var response = await client.DeleteAsync($"/api/recipes/{recipe.Id}", TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Empty(await GetFavoriteRecipeIdsAsync(owner.Id));
        Assert.Empty(await GetFavoriteRecipeIdsAsync(other.Id));
    }

    [Fact]
    public async Task GetFavorites_WithEmailNotOnAllowlist_ReturnsForbidden()
    {
        var client = Factory.CreateAuthenticatedClient("stranger", "Stranger");

        var response = await client.GetAsync("/api/users/me/favorites", TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.Empty(await GetUsersAsync());
    }

    [Fact]
    public async Task AddFavorite_WithoutAuthentication_ReturnsUnauthorized()
    {
        var owner = await SeedUserAsync("user-a", "User A");
        var recipe = await SeedRecipeAsync(owner.Id, "Flour");
        var client = Factory.CreateClient();

        var response = await client.PutAsync(
            $"/api/users/me/favorites/{recipe.Id}", null, TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Empty(await GetFavoriteRecipeIdsAsync(owner.Id));
    }
}
