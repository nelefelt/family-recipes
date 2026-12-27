using System.Net;
using System.Net.Http.Json;
using FamilyRecipes.Api.DTOs.Requests;
using FamilyRecipes.Api.DTOs.Responses;
using FamilyRecipes.Api.IntegrationTests.Infrastructure;
using FamilyRecipes.Api.Models;

namespace FamilyRecipes.Api.IntegrationTests.Recipes;

// Categories on recipes (ADR 0006): saved as rows in RecipeCategories, returned in the enum's order, and
// optional, so a client that does not send them keeps working.
[Collection(IntegrationTestCollection.Name)]
public sealed class RecipeCategoryTests(FamilyRecipesApiFactory factory) : IntegrationTestBase(factory)
{
    [Fact]
    public async Task CreateRecipe_WithCategories_SavesEachOnceAndReturnsThemInOrder()
    {
        var client = Factory.CreateAuthenticatedClient("user-a", "User A");
        var cancellationToken = TestContext.Current.CancellationToken;

        var response = await client.PostAsJsonAsync(
            "/api/recipes",
            CreateRequest([RecipeCategory.MainCourse, RecipeCategory.Fish, RecipeCategory.MainCourse]),
            cancellationToken);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<RecipeResponse>(cancellationToken);
        Assert.NotNull(body);
        Assert.Equal([RecipeCategory.Fish, RecipeCategory.MainCourse], body.Categories);
        Assert.Equal([RecipeCategory.Fish, RecipeCategory.MainCourse], await GetCategoriesAsync(body.Id));
    }

    [Fact]
    public async Task CreateRecipe_WithoutCategories_SavesAndReturnsNone()
    {
        var client = Factory.CreateAuthenticatedClient("user-a", "User A");
        var cancellationToken = TestContext.Current.CancellationToken;

        // Exactly what the web app sends today: no categories property at all.
        var response = await client.PostAsJsonAsync(
            "/api/recipes",
            new { title = "Pancakes", instructions = "Mix and fry", ingredients = new[] { new { name = "Flour" } } },
            cancellationToken);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<RecipeResponse>(cancellationToken);
        Assert.NotNull(body);
        Assert.Empty(body.Categories);
        Assert.Empty(await GetCategoriesAsync(body.Id));
    }

    // Names are read case-insensitively, so "fish" is Fish. A name not in the list, or a number, is rejected.
    [Theory]
    [InlineData("\"Lunch\"")]
    [InlineData("\"\"")]
    [InlineData("2")]
    public async Task CreateRecipe_WithUnknownCategory_ReturnsBadRequestAndSavesNothing(string category)
    {
        var client = Factory.CreateAuthenticatedClient("user-a", "User A");
        var cancellationToken = TestContext.Current.CancellationToken;
        var json = $$"""
            {"title":"Pancakes","instructions":"Mix and fry","ingredients":[{"name":"Flour"}],"categories":[{{category}}]}
            """;

        var response = await client.PostAsync(
            "/api/recipes",
            new StringContent(json, System.Text.Encoding.UTF8, "application/json"),
            cancellationToken);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Empty(await client.GetFromJsonAsync<List<RecipeResponse>>("/api/recipes", cancellationToken) ?? []);
    }

    [Fact]
    public async Task GetRecipes_ReturnsEachRecipesCategoriesAndNoneForAnUncategorisedRecipe()
    {
        var owner = await SeedUserAsync("user-a", "User A");
        var categorised = await SeedRecipeAsync(owner.Id, "Flour");
        await SeedCategoriesAsync(categorised.Id, RecipeCategory.Dessert, RecipeCategory.Baking);
        var uncategorised = await SeedRecipeAsync(owner.Id, "Milk");
        var client = Factory.CreateAuthenticatedClient("user-a", "User A");

        var recipes = await client.GetFromJsonAsync<List<RecipeResponse>>("/api/recipes", TestContext.Current.CancellationToken);

        Assert.NotNull(recipes);
        Assert.Equal([RecipeCategory.Dessert, RecipeCategory.Baking], recipes.Single(recipe => recipe.Id == categorised.Id).Categories);
        Assert.Empty(recipes.Single(recipe => recipe.Id == uncategorised.Id).Categories);
    }

    [Fact]
    public async Task UpdateRecipe_WithCategories_ReplacesThemAndChangesVersion()
    {
        var owner = await SeedUserAsync("user-a", "User A");
        var recipe = await SeedRecipeAsync(owner.Id, "Flour");
        await SeedCategoriesAsync(recipe.Id, RecipeCategory.Fish, RecipeCategory.Starter);
        var version = await GetVersionAsync(recipe.Id);
        var client = Factory.CreateAuthenticatedClient("user-a", "User A");

        // Keeps Fish, drops Starter, adds Shellfish and MainCourse.
        var body = await PutAsync(client, recipe.Id, UpdateRequest(version, [RecipeCategory.MainCourse, RecipeCategory.Fish, RecipeCategory.Shellfish]));

        Assert.Equal([RecipeCategory.Fish, RecipeCategory.Shellfish, RecipeCategory.MainCourse], body.Categories);
        Assert.Equal([RecipeCategory.Fish, RecipeCategory.Shellfish, RecipeCategory.MainCourse], await GetCategoriesAsync(recipe.Id));
        Assert.NotEqual(version, body.Version);
    }

    [Fact]
    public async Task UpdateRecipe_WithEmptyCategories_RemovesThemAll()
    {
        var owner = await SeedUserAsync("user-a", "User A");
        var recipe = await SeedRecipeAsync(owner.Id, "Flour");
        await SeedCategoriesAsync(recipe.Id, RecipeCategory.Vegetarian, RecipeCategory.Side);
        var client = Factory.CreateAuthenticatedClient("user-a", "User A");

        var body = await PutAsync(client, recipe.Id, UpdateRequest(await GetVersionAsync(recipe.Id), []));

        Assert.Empty(body.Categories);
        Assert.Empty(await GetCategoriesAsync(recipe.Id));
    }

    [Fact]
    public async Task UpdateRecipe_WithoutCategories_KeepsTheOnesItHas()
    {
        var owner = await SeedUserAsync("user-a", "User A");
        var recipe = await SeedRecipeAsync(owner.Id, "Flour");
        await SeedCategoriesAsync(recipe.Id, RecipeCategory.Breakfast);
        var client = Factory.CreateAuthenticatedClient("user-a", "User A");

        // A client from before categories saves the recipe without knowing about them.
        var body = await PutAsync(client, recipe.Id, UpdateRequest(await GetVersionAsync(recipe.Id), null));

        Assert.Equal([RecipeCategory.Breakfast], body.Categories);
        Assert.Equal([RecipeCategory.Breakfast], await GetCategoriesAsync(recipe.Id));
    }

    [Fact]
    public async Task DeleteRecipe_RemovesItsCategories()
    {
        var owner = await SeedUserAsync("user-a", "User A");
        var recipe = await SeedRecipeAsync(owner.Id, "Flour");
        await SeedCategoriesAsync(recipe.Id, RecipeCategory.Drink);
        var client = Factory.CreateAuthenticatedClient("user-a", "User A");

        var response = await client.DeleteAsync($"/api/recipes/{recipe.Id}", TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Empty(await GetCategoriesAsync(recipe.Id));
    }

    private static CreateRecipeRequest CreateRequest(IReadOnlyList<RecipeCategory>? categories) => new()
    {
        Title = "Fish soup",
        Instructions = "Simmer",
        Ingredients = [new IngredientRequest { Name = "Cod" }],
        Categories = categories,
    };

    private static UpdateRecipeRequest UpdateRequest(byte[] version, IReadOnlyList<RecipeCategory>? categories) => new()
    {
        Title = "Fish soup",
        Instructions = "Simmer",
        Ingredients = [new IngredientRequest { Name = "Cod" }],
        Categories = categories,
        Version = version,
    };

    // The version after seeding categories, read the way the web app gets it.
    private async Task<byte[]> GetVersionAsync(int recipeId)
    {
        var recipe = await FindRecipeAsync(recipeId);
        Assert.NotNull(recipe);
        return recipe.RowVersion;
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
