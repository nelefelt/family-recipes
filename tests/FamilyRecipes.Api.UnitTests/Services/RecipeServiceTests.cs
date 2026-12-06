using FamilyRecipes.Api.DTOs.Requests;
using FamilyRecipes.Api.Exceptions;
using FamilyRecipes.Api.Images;
using FamilyRecipes.Api.Models;
using FamilyRecipes.Api.Repositories;
using FamilyRecipes.Api.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Time.Testing;
using NSubstitute;

namespace FamilyRecipes.Api.UnitTests.Services;

public sealed class RecipeServiceTests
{
    private static readonly DateTimeOffset Now = new(2026, 1, 15, 10, 0, 0, TimeSpan.Zero);

    private readonly IRecipeRepository _recipeRepository = Substitute.For<IRecipeRepository>();
    private readonly IUserService _userService = Substitute.For<IUserService>();
    private readonly IRecipeImageStore _imageStore = Substitute.For<IRecipeImageStore>();
    private readonly FakeTimeProvider _timeProvider = new(Now);
    private readonly RecipeService _sut;

    public RecipeServiceTests()
    {
        _sut = new RecipeService(_recipeRepository, _userService, _imageStore, _timeProvider);
    }

    [Fact]
    public async Task DeleteRecipeAsync_WhenUserDoesNotOwnRecipe_ThrowsForbidden()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var owner = CreateUser(id: 1, externalId: "user-a");
        var otherUser = CreateUser(id: 2, externalId: "user-b");
        var recipe = CreateRecipe(id: 10, owner);
        _recipeRepository.GetByIdAsync(recipe.Id, cancellationToken).Returns(recipe);
        _userService.GetOrCreateCurrentAsync(cancellationToken).Returns(otherUser);

        await Assert.ThrowsAsync<RecipeForbiddenException>(
            () => _sut.DeleteRecipeAsync(recipe.Id, cancellationToken));

        await _recipeRepository.DidNotReceive()
            .DeleteOwnedAsync(Arg.Any<int>(), Arg.Any<int>(), Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task DeleteRecipeAsync_WhenRecipeIsDeletedBeforeOurDelete_ThrowsNotFound()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var owner = CreateUser(id: 1, externalId: "user-a");
        var recipe = CreateRecipe(id: 10, owner);
        _recipeRepository.GetByIdAsync(recipe.Id, cancellationToken).Returns(recipe);
        _userService.GetOrCreateCurrentAsync(cancellationToken).Returns(owner);
        _recipeRepository.DeleteOwnedAsync(recipe.Id, owner.Id, cancellationToken).Returns((DeletedRecipe?)null);

        await Assert.ThrowsAsync<RecipeNotFoundException>(
            () => _sut.DeleteRecipeAsync(recipe.Id, cancellationToken));
    }

    [Fact]
    public async Task DeleteRecipeAsync_WhenDeletedRowHadAnImage_DeletesThatBlobAfterTheRow()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var owner = CreateUser(id: 1, externalId: "user-a");
        var recipe = CreateRecipe(id: 10, owner);
        // The earlier read is stale: the row that was actually deleted points at a newer image.
        recipe.ImageBlobName = "recipes/10/stale.webp";
        _recipeRepository.GetByIdAsync(recipe.Id, cancellationToken).Returns(recipe);
        _userService.GetOrCreateCurrentAsync(cancellationToken).Returns(owner);
        _recipeRepository.DeleteOwnedAsync(recipe.Id, owner.Id, cancellationToken)
            .Returns(new DeletedRecipe { ImageBlobName = "recipes/10/current.webp" });

        await _sut.DeleteRecipeAsync(recipe.Id, cancellationToken);

        Received.InOrder(() =>
        {
            _recipeRepository.DeleteOwnedAsync(recipe.Id, owner.Id, cancellationToken);
            _imageStore.DeleteAsync("recipes/10/current.webp");
        });
        await _imageStore.DidNotReceive().DeleteAsync("recipes/10/stale.webp");
    }

    [Fact]
    public async Task DeleteRecipeAsync_WhenDeletedRowHadNoImage_DeletesNoBlob()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var owner = CreateUser(id: 1, externalId: "user-a");
        var recipe = CreateRecipe(id: 10, owner);
        _recipeRepository.GetByIdAsync(recipe.Id, cancellationToken).Returns(recipe);
        _userService.GetOrCreateCurrentAsync(cancellationToken).Returns(owner);
        _recipeRepository.DeleteOwnedAsync(recipe.Id, owner.Id, cancellationToken).Returns(new DeletedRecipe());

        await _sut.DeleteRecipeAsync(recipe.Id, cancellationToken);

        await _imageStore.DidNotReceive().DeleteAsync(Arg.Any<string>());
    }

    [Fact]
    public async Task CreateRecipeAsync_WithValidRequest_SetsOwnerTimestampsAndIngredients()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var owner = CreateUser(id: 1, externalId: "user-a");
        _userService.GetOrCreateCurrentAsync(cancellationToken).Returns(owner);

        Recipe? addedRecipe = null;
        _recipeRepository
            .AddAsync(Arg.Do<Recipe>(recipe => addedRecipe = recipe), cancellationToken)
            .Returns(Task.CompletedTask);

        var request = new CreateRecipeRequest
        {
            Title = "Pancakes",
            Description = "Breakfast",
            Instructions = "Mix and fry",
            Ingredients =
            [
                new IngredientRequest { Name = "Flour", Amount = 2, Unit = "dl" },
                new IngredientRequest { Name = "Milk", Amount = 3, Unit = "dl" },
            ],
        };

        var response = await _sut.CreateRecipeAsync(request, idempotencyKey: null, cancellationToken);

        Assert.NotNull(addedRecipe);
        await _recipeRepository.Received(1).AddAsync(addedRecipe, cancellationToken);
        Assert.Equal(request.Title, addedRecipe.Title);
        Assert.Equal(request.Description, addedRecipe.Description);
        Assert.Equal(request.Instructions, addedRecipe.Instructions);
        Assert.Equal(owner.Id, addedRecipe.CreatedByUserId);
        Assert.Equal(Now.UtcDateTime, addedRecipe.CreatedAt);
        Assert.Equal(Now.UtcDateTime, addedRecipe.UpdatedAt);
        Assert.Collection(
            addedRecipe.Ingredients,
            ingredient =>
            {
                Assert.Equal("Flour", ingredient.Name);
                Assert.Equal(2, ingredient.Amount);
                Assert.Equal("dl", ingredient.Unit);
            },
            ingredient =>
            {
                Assert.Equal("Milk", ingredient.Name);
                Assert.Equal(3, ingredient.Amount);
                Assert.Equal("dl", ingredient.Unit);
            });
        Assert.Equal(owner.Id, response.CreatedByUserId);
        await _recipeRepository.Received(1).SaveChangesAsync(cancellationToken);
    }

    [Fact]
    public async Task CreateRecipeAsync_WhenKeyWasUsedForTheSameRequest_ReturnsThatRecipeWithoutAdding()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var owner = CreateUser(id: 1, externalId: "user-a");
        var key = Guid.NewGuid();
        _userService.GetOrCreateCurrentAsync(cancellationToken).Returns(owner);
        var firstRecipe = await CreateWithKeyAsync(owner, key, CreateCreateRequest("Pancakes"), cancellationToken);
        _recipeRepository.ClearReceivedCalls();
        _recipeRepository.GetByIdempotencyKeyAsync(owner.Id, key, cancellationToken).Returns(firstRecipe);

        var response = await _sut.CreateRecipeAsync(CreateCreateRequest("Pancakes"), key, cancellationToken);

        Assert.Equal(firstRecipe.Id, response.Id);
        await _recipeRepository.DidNotReceive().AddAsync(Arg.Any<Recipe>(), Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task CreateRecipeAsync_WhenKeyWasUsedForADifferentRequest_ThrowsWithoutAdding()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var owner = CreateUser(id: 1, externalId: "user-a");
        var key = Guid.NewGuid();
        _userService.GetOrCreateCurrentAsync(cancellationToken).Returns(owner);
        var firstRecipe = await CreateWithKeyAsync(owner, key, CreateCreateRequest("Pancakes"), cancellationToken);
        _recipeRepository.ClearReceivedCalls();
        _recipeRepository.GetByIdempotencyKeyAsync(owner.Id, key, cancellationToken).Returns(firstRecipe);

        await Assert.ThrowsAsync<IdempotencyKeyReusedException>(
            () => _sut.CreateRecipeAsync(CreateCreateRequest("Waffles"), key, cancellationToken));

        await _recipeRepository.DidNotReceive().AddAsync(Arg.Any<Recipe>(), Arg.Any<CancellationToken>());
    }

    // Creates a recipe through the service, so the stored request hash is computed the real way.
    private async Task<Recipe> CreateWithKeyAsync(
        User owner,
        Guid key,
        CreateRecipeRequest request,
        CancellationToken cancellationToken)
    {
        Recipe? addedRecipe = null;
        _recipeRepository
            .AddAsync(Arg.Do<Recipe>(recipe => addedRecipe = recipe), cancellationToken)
            .Returns(Task.CompletedTask);

        await _sut.CreateRecipeAsync(request, key, cancellationToken);

        Assert.NotNull(addedRecipe);
        Assert.Equal(key, addedRecipe.IdempotencyKey);
        Assert.NotNull(addedRecipe.IdempotencyRequestHash);
        addedRecipe.Id = 42;
        return addedRecipe;
    }

    private static CreateRecipeRequest CreateCreateRequest(string title) => new()
    {
        Title = title,
        Instructions = "Mix and fry",
        Ingredients = [new IngredientRequest { Name = "Flour", Amount = 2, Unit = "dl" }],
    };

    [Fact]
    public async Task UpdateRecipeAsync_WhenUserOwnsRecipe_ReplacesIngredientsAndSetsUpdatedAt()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var owner = CreateUser(id: 1, externalId: "user-a");
        var recipe = CreateRecipe(id: 10, owner);
        recipe.Ingredients.Add(new Ingredient { Id = 100, Name = "Flour" });
        recipe.Ingredients.Add(new Ingredient { Id = 101, Name = "Sugar" });
        _recipeRepository.GetByIdForUpdateAsync(recipe.Id, cancellationToken).Returns(recipe);
        _userService.GetOrCreateCurrentAsync(cancellationToken).Returns(owner);
        _timeProvider.Advance(TimeSpan.FromHours(2));

        var request = new UpdateRecipeRequest
        {
            Title = "Updated pancakes",
            Instructions = "Bake",
            Ingredients = [new IngredientRequest { Name = "Butter", Amount = 50, Unit = "g" }],
            Version = [.. CurrentVersion],
        };

        await _sut.UpdateRecipeAsync(recipe.Id, request, cancellationToken);

        Assert.Equal(request.Title, recipe.Title);
        Assert.Equal(request.Instructions, recipe.Instructions);
        Assert.Equal(owner.Id, recipe.CreatedByUserId);
        Assert.Equal(Now.UtcDateTime, recipe.CreatedAt);
        Assert.Equal(Now.AddHours(2).UtcDateTime, recipe.UpdatedAt);

        var ingredient = Assert.Single(recipe.Ingredients);
        Assert.Equal("Butter", ingredient.Name);
        Assert.Equal(50, ingredient.Amount);
        Assert.Equal("g", ingredient.Unit);
        _recipeRepository.Received(1).PrepareConcurrencyCheck(recipe, request.Version);
        await _recipeRepository.Received(1).SaveChangesAsync(cancellationToken);
    }

    [Fact]
    public async Task UpdateRecipeAsync_WhenVersionIsStale_ThrowsConflictWithoutSaving()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var owner = CreateUser(id: 1, externalId: "user-a");
        var recipe = CreateRecipe(id: 10, owner);
        _recipeRepository.GetByIdForUpdateAsync(recipe.Id, cancellationToken).Returns(recipe);
        _userService.GetOrCreateCurrentAsync(cancellationToken).Returns(owner);

        var request = CreateUpdateRequest(version: [0, 0, 0, 0, 0, 0, 0, 1]);

        await Assert.ThrowsAsync<RecipeConflictException>(
            () => _sut.UpdateRecipeAsync(recipe.Id, request, cancellationToken));

        Assert.Equal("Original title", recipe.Title);
        await _recipeRepository.DidNotReceive().SaveChangesAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task UpdateRecipeAsync_WhenRecipeIsChangedBeforeSave_ThrowsConflict()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var owner = CreateUser(id: 1, externalId: "user-a");
        var recipe = CreateRecipe(id: 10, owner);
        _recipeRepository.GetByIdForUpdateAsync(recipe.Id, cancellationToken).Returns(recipe);
        _userService.GetOrCreateCurrentAsync(cancellationToken).Returns(owner);

        _recipeRepository
            .SaveChangesAsync(cancellationToken)
            .Returns(Task.FromException(new DbUpdateConcurrencyException()));

        await Assert.ThrowsAsync<RecipeConflictException>(
            () => _sut.UpdateRecipeAsync(recipe.Id, CreateUpdateRequest(version: [.. CurrentVersion]), cancellationToken));
    }

    private static readonly byte[] CurrentVersion = [0, 0, 0, 0, 0, 0, 0, 7];

    private static UpdateRecipeRequest CreateUpdateRequest(byte[] version) => new()
    {
        Title = "Updated pancakes",
        Instructions = "Bake",
        Ingredients = [new IngredientRequest { Name = "Butter", Amount = 50, Unit = "g" }],
        Version = version,
    };

    private static User CreateUser(int id, string externalId) => new()
    {
        Id = id,
        ExternalTenantId = "tenant-1",
        ExternalUserId = externalId,
        Name = externalId,
    };

    private static Recipe CreateRecipe(int id, User owner) => new()
    {
        Id = id,
        Title = "Original title",
        Instructions = "Original instructions",
        CreatedByUserId = owner.Id,
        CreatedByUser = owner,
        CreatedAt = Now.UtcDateTime,
        UpdatedAt = Now.UtcDateTime,
        RowVersion = [.. CurrentVersion],
    };
}
