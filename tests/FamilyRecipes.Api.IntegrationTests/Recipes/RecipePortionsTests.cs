using System.Net;
using System.Net.Http.Json;
using FamilyRecipes.Api.DTOs.Requests;
using FamilyRecipes.Api.DTOs.Responses;
using FamilyRecipes.Api.IntegrationTests.Infrastructure;

namespace FamilyRecipes.Api.IntegrationTests.Recipes;

// Portions on recipes (ADR 0009): an optional whole number from 1 to 99, saved as written. The API never scales
// ingredient amounts: changing the portions leaves every stored amount as it is.
[Collection(IntegrationTestCollection.Name)]
public sealed class RecipePortionsTests(FamilyRecipesApiFactory factory) : IntegrationTestBase(factory)
{
    [Fact]
    public async Task CreateRecipe_WithPortions_SavesAndReturnsThem()
    {
        var client = Factory.CreateAuthenticatedClient("user-a", "User A");
        var cancellationToken = TestContext.Current.CancellationToken;

        var response = await client.PostAsJsonAsync("/api/recipes", CreateRequest(4), cancellationToken);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<RecipeResponse>(cancellationToken);
        Assert.NotNull(body);
        Assert.Equal(4, body.Portions);
        Assert.Equal(4, (await FindRecipeAsync(body.Id))?.Portions);
    }

    [Fact]
    public async Task CreateRecipe_WithoutPortions_SavesNull()
    {
        var client = Factory.CreateAuthenticatedClient("user-a", "User A");
        var cancellationToken = TestContext.Current.CancellationToken;

        // What a client from before portions sends: no portions property at all.
        var response = await client.PostAsJsonAsync(
            "/api/recipes",
            new { title = "Pancakes", instructions = "Mix and fry", ingredients = new[] { new { name = "Flour" } } },
            cancellationToken);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<RecipeResponse>(cancellationToken);
        Assert.NotNull(body);
        Assert.Null(body.Portions);
        Assert.Null((await FindRecipeAsync(body.Id))?.Portions);
    }

    [Theory]
    [InlineData("0")]
    [InlineData("100")]
    [InlineData("-4")]
    [InlineData("1.5")]
    public async Task CreateRecipe_WithPortionsOutsideOneToNinetyNine_ReturnsBadRequestAndSavesNothing(string portions)
    {
        var client = Factory.CreateAuthenticatedClient("user-a", "User A");
        var cancellationToken = TestContext.Current.CancellationToken;
        var json = $$"""
            {"title":"Pancakes","instructions":"Mix and fry","ingredients":[{"name":"Flour"}],"portions":{{portions}}}
            """;

        var response = await client.PostAsync(
            "/api/recipes",
            new StringContent(json, System.Text.Encoding.UTF8, "application/json"),
            cancellationToken);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Empty(await client.GetFromJsonAsync<List<RecipeResponse>>("/api/recipes", cancellationToken) ?? []);
    }

    [Fact]
    public async Task GetRecipe_WrittenBeforePortions_ReturnsNull()
    {
        var owner = await SeedUserAsync("user-a", "User A");
        var recipe = await SeedRecipeAsync(owner.Id, "Flour");
        var client = Factory.CreateAuthenticatedClient("user-a", "User A");

        var body = await client.GetFromJsonAsync<RecipeResponse>($"/api/recipes/{recipe.Id}", TestContext.Current.CancellationToken);

        Assert.NotNull(body);
        Assert.Null(body.Portions);
    }

    [Fact]
    public async Task UpdateRecipe_WithNewPortions_SavesThemAndLeavesAmountsAsWritten()
    {
        var client = Factory.CreateAuthenticatedClient("user-a", "User A");
        var created = await PostAsync(client, CreateRequest(4));

        var body = await PutAsync(client, created.Id, UpdateRequest(created.Version, 6));

        Assert.Equal(6, body.Portions);
        Assert.Equal(6, (await FindRecipeAsync(created.Id))?.Portions);
        var ingredient = Assert.Single(await GetIngredientsAsync(created.Id));
        Assert.Equal(500, ingredient.Amount);
        Assert.Equal("g", ingredient.Unit);
    }

    [Fact]
    public async Task UpdateRecipe_WithoutPortions_ClearsThem()
    {
        var client = Factory.CreateAuthenticatedClient("user-a", "User A");
        var created = await PostAsync(client, CreateRequest(4));

        var body = await PutAsync(client, created.Id, UpdateRequest(created.Version, null));

        Assert.Null(body.Portions);
        Assert.Null((await FindRecipeAsync(created.Id))?.Portions);
    }

    [Fact]
    public async Task UpdateRecipe_WithPortionsOverNinetyNine_ReturnsBadRequestAndKeepsThem()
    {
        var client = Factory.CreateAuthenticatedClient("user-a", "User A");
        var created = await PostAsync(client, CreateRequest(4));

        var response = await client.PutAsJsonAsync(
            $"/api/recipes/{created.Id}",
            UpdateRequest(created.Version, 400),
            TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(4, (await FindRecipeAsync(created.Id))?.Portions);
    }

    private static CreateRecipeRequest CreateRequest(int? portions) => new()
    {
        Title = "Köttbullar",
        Instructions = "Rulla och stek",
        Ingredients = [new IngredientRequest { Name = "köttfärs", Amount = 500, Unit = "g" }],
        Portions = portions,
    };

    private static UpdateRecipeRequest UpdateRequest(byte[] version, int? portions) => new()
    {
        Title = "Köttbullar",
        Instructions = "Rulla och stek",
        Ingredients = [new IngredientRequest { Name = "köttfärs", Amount = 500, Unit = "g" }],
        Portions = portions,
        Version = version,
    };

    private static async Task<RecipeResponse> PostAsync(HttpClient client, CreateRecipeRequest request)
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var response = await client.PostAsJsonAsync("/api/recipes", request, cancellationToken);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<RecipeResponse>(cancellationToken);
        Assert.NotNull(body);
        return body;
    }

    private static async Task<RecipeResponse> PutAsync(HttpClient client, int recipeId, UpdateRecipeRequest request)
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var response = await client.PutAsJsonAsync($"/api/recipes/{recipeId}", request, cancellationToken);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<RecipeResponse>(cancellationToken);
        Assert.NotNull(body);
        return body;
    }
}
