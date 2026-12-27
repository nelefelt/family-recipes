using FamilyRecipes.Api.Exceptions;
using FamilyRecipes.Api.Models;
using FamilyRecipes.Api.Repositories;
using FamilyRecipes.Api.Services;
using NSubstitute;

namespace FamilyRecipes.Api.UnitTests.Services;

public sealed class FavoriteServiceTests
{
    private const int RecipeId = 12;

    private readonly IFavoriteRepository _favoriteRepository = Substitute.For<IFavoriteRepository>();
    private readonly IRecipeRepository _recipeRepository = Substitute.For<IRecipeRepository>();
    private readonly IUserService _userService = Substitute.For<IUserService>();
    private readonly User _currentUser = new()
    {
        Id = 3,
        ExternalTenantId = "tenant-1",
        ExternalUserId = "user-a",
        Name = "Anna",
    };
    private readonly FavoriteService _sut;

    public FavoriteServiceTests()
    {
        _userService.GetOrCreateCurrentAsync(Arg.Any<CancellationToken>()).Returns(_currentUser);
        _recipeRepository.ExistsAsync(RecipeId, Arg.Any<CancellationToken>()).Returns(true);
        _sut = new FavoriteService(_favoriteRepository, _recipeRepository, _userService);
    }

    [Fact]
    public async Task AddFavoriteAsync_WhenNotAFavorite_AddsItForTheCurrentUser()
    {
        var cancellationToken = TestContext.Current.CancellationToken;

        await _sut.AddFavoriteAsync(RecipeId, cancellationToken);

        _favoriteRepository.Received(1).Add(Arg.Is<RecipeFavorite>(favorite =>
            favorite.UserId == _currentUser.Id && favorite.RecipeId == RecipeId));
        await _favoriteRepository.Received(1).SaveChangesAsync(cancellationToken);
    }

    [Fact]
    public async Task AddFavoriteAsync_WhenAlreadyAFavorite_SavesNothing()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        _favoriteRepository.ExistsAsync(_currentUser.Id, RecipeId, cancellationToken).Returns(true);

        await _sut.AddFavoriteAsync(RecipeId, cancellationToken);

        _favoriteRepository.DidNotReceive().Add(Arg.Any<RecipeFavorite>());
        await _favoriteRepository.DidNotReceive().SaveChangesAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task AddFavoriteAsync_WhenRecipeDoesNotExist_ThrowsNotFoundAndSavesNothing()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        _recipeRepository.ExistsAsync(RecipeId, cancellationToken).Returns(false);

        await Assert.ThrowsAsync<RecipeNotFoundException>(() => _sut.AddFavoriteAsync(RecipeId, cancellationToken));

        _favoriteRepository.DidNotReceive().Add(Arg.Any<RecipeFavorite>());
    }

    [Fact]
    public async Task RemoveFavoriteAsync_RemovesItForTheCurrentUser()
    {
        var cancellationToken = TestContext.Current.CancellationToken;

        await _sut.RemoveFavoriteAsync(RecipeId, cancellationToken);

        await _favoriteRepository.Received(1).RemoveAsync(_currentUser.Id, RecipeId, cancellationToken);
    }

    [Fact]
    public async Task RemoveFavoriteAsync_WhenRecipeDoesNotExist_ThrowsNotFound()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        _recipeRepository.ExistsAsync(RecipeId, cancellationToken).Returns(false);

        await Assert.ThrowsAsync<RecipeNotFoundException>(() => _sut.RemoveFavoriteAsync(RecipeId, cancellationToken));

        await _favoriteRepository.DidNotReceive()
            .RemoveAsync(Arg.Any<int>(), Arg.Any<int>(), Arg.Any<CancellationToken>());
    }
}
