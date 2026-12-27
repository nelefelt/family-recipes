using FamilyRecipes.Api.Exceptions;
using FamilyRecipes.Api.Images;
using FamilyRecipes.Api.Models;
using FamilyRecipes.Api.Repositories;
using FamilyRecipes.Api.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Time.Testing;
using NSubstitute;
using NSubstitute.ExceptionExtensions;

namespace FamilyRecipes.Api.UnitTests.Services;

// The orderings from ADR 0004: a failure may leave an unused blob, never a recipe pointing at a missing one.
public sealed class RecipeImageServiceTests
{
    private const int RecipeId = 10;
    private const string OldBlobName = "recipes/10/old.webp";
    private static readonly byte[] CurrentVersion = [0, 0, 0, 0, 0, 0, 0, 7];

    private readonly IRecipeRepository _recipeRepository = Substitute.For<IRecipeRepository>();
    private readonly IUserService _userService = Substitute.For<IUserService>();
    private readonly IRecipeImageStore _imageStore = Substitute.For<IRecipeImageStore>();
    private readonly IRecipeImageProcessor _imageProcessor = Substitute.For<IRecipeImageProcessor>();
    private readonly User _owner = new() { Id = 1, ExternalTenantId = "tenant-1", ExternalUserId = "user-a", Name = "User A" };
    private readonly Recipe _recipe;
    private readonly RecipeImageService _sut;

    public RecipeImageServiceTests()
    {
        _recipe = new Recipe
        {
            Id = RecipeId,
            Title = "Pancakes",
            Instructions = "Mix and fry",
            CreatedByUserId = _owner.Id,
            CreatedByUser = _owner,
            RowVersion = [.. CurrentVersion],
            ImageBlobName = OldBlobName
        };

        _recipeRepository.GetByIdForUpdateAsync(RecipeId, Arg.Any<CancellationToken>()).Returns(_recipe);
        _userService.GetOrCreateCurrentAsync(Arg.Any<CancellationToken>()).Returns(_owner);
        _imageProcessor.ToWebpAsync(Arg.Any<Stream>(), Arg.Any<CancellationToken>())
            .Returns(_ => new MemoryStream([1, 2, 3]));

        _sut = new RecipeImageService(
            _recipeRepository,
            _userService,
            _imageStore,
            _imageProcessor,
            new FakeTimeProvider(),
            NullLogger<RecipeImageService>.Instance);
    }

    [Fact]
    public async Task SetImageAsync_ReplacingAnImage_UploadsSavesAndOnlyThenDeletesTheOldBlob()
    {
        var cancellationToken = TestContext.Current.CancellationToken;

        await _sut.SetImageAsync(RecipeId, [.. CurrentVersion], new MemoryStream(), RecipeImageOrigin.Photo, cancellationToken);

        var newBlobName = _recipe.ImageBlobName;
        Assert.NotNull(newBlobName);
        Assert.Matches(@"^recipes/10/[0-9a-f-]{36}\.webp$", newBlobName);
        Received.InOrder(() =>
        {
            _imageStore.UploadAsync(newBlobName, Arg.Any<Stream>(), cancellationToken);
            _recipeRepository.PrepareConcurrencyCheck(_recipe, Arg.Is<byte[]>(v => v.SequenceEqual(CurrentVersion)));
            _recipeRepository.SaveChangesAsync(cancellationToken);
            _imageStore.DeleteAsync(OldBlobName);
        });
        await _imageStore.DidNotReceive().DeleteAsync(newBlobName);
    }

    // ADR 0008: the origin travels with the blob name in the one save, so the label always belongs to the image.
    [Fact]
    public async Task SetImageAsync_StoresTheOriginWithTheNewBlobNameInTheSameSave()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        string? blobNameAtSave = null;
        RecipeImageOrigin? originAtSave = null;
        _recipeRepository.SaveChangesAsync(Arg.Any<CancellationToken>()).Returns(_ =>
        {
            (blobNameAtSave, originAtSave) = (_recipe.ImageBlobName, _recipe.ImageOrigin);
            return Task.CompletedTask;
        });

        var response = await _sut.SetImageAsync(
            RecipeId, [.. CurrentVersion], new MemoryStream(), RecipeImageOrigin.AiGenerated, cancellationToken);

        Assert.NotEqual(OldBlobName, blobNameAtSave);
        Assert.Equal(RecipeImageOrigin.AiGenerated, originAtSave);
        Assert.Equal(RecipeImageOrigin.AiGenerated, response.ImageOrigin);
        await _recipeRepository.Received(1).SaveChangesAsync(cancellationToken);
    }

    [Fact]
    public async Task SetImageAsync_APhotoReplacingAnAiImage_ClearsTheLabel()
    {
        _recipe.ImageOrigin = RecipeImageOrigin.AiGenerated;

        var response = await _sut.SetImageAsync(
            RecipeId, [.. CurrentVersion], new MemoryStream(), RecipeImageOrigin.Photo, TestContext.Current.CancellationToken);

        Assert.Equal(RecipeImageOrigin.Photo, _recipe.ImageOrigin);
        Assert.Equal(RecipeImageOrigin.Photo, response.ImageOrigin);
    }

    [Fact]
    public async Task SetImageAsync_WhenTheSaveConflicts_LeavesTheOriginOfTheOldImage()
    {
        _recipe.ImageOrigin = RecipeImageOrigin.Photo;
        _recipeRepository.SaveChangesAsync(Arg.Any<CancellationToken>()).ThrowsAsync(new DbUpdateConcurrencyException());

        await Assert.ThrowsAsync<RecipeConflictException>(() => _sut.SetImageAsync(
            RecipeId, [.. CurrentVersion], new MemoryStream(), RecipeImageOrigin.AiGenerated, TestContext.Current.CancellationToken));

        // Nothing was written: the row in the database keeps its old blob name and origin together.
        await _imageStore.DidNotReceive().DeleteAsync(OldBlobName);
    }

    [Fact]
    public async Task SetImageAsync_EachUpload_GetsANewName()
    {
        var cancellationToken = TestContext.Current.CancellationToken;

        await _sut.SetImageAsync(RecipeId, [.. CurrentVersion], new MemoryStream(), RecipeImageOrigin.Photo, cancellationToken);
        var firstName = _recipe.ImageBlobName;
        await _sut.SetImageAsync(RecipeId, [.. CurrentVersion], new MemoryStream(), RecipeImageOrigin.Photo, cancellationToken);

        Assert.NotEqual(firstName, _recipe.ImageBlobName);
        Assert.NotEqual(OldBlobName, firstName);
    }

    [Fact]
    public async Task SetImageAsync_WhenVersionIsStale_ThrowsConflictBeforeProcessingOrUploading()
    {
        await Assert.ThrowsAsync<RecipeConflictException>(() => _sut.SetImageAsync(
            RecipeId, [0, 0, 0, 0, 0, 0, 0, 1], new MemoryStream(), RecipeImageOrigin.Photo, TestContext.Current.CancellationToken));

        await _imageProcessor.DidNotReceive().ToWebpAsync(Arg.Any<Stream>(), Arg.Any<CancellationToken>());
        await AssertStorageUntouchedAsync();
    }

    [Fact]
    public async Task SetImageAsync_WhenUserDoesNotOwnRecipe_ThrowsForbiddenWithoutUploading()
    {
        _userService.GetOrCreateCurrentAsync(Arg.Any<CancellationToken>())
            .Returns(new User { Id = 2, ExternalTenantId = "tenant-1", ExternalUserId = "user-b", Name = "User B" });

        await Assert.ThrowsAsync<RecipeForbiddenException>(() => _sut.SetImageAsync(
            RecipeId, [.. CurrentVersion], new MemoryStream(), RecipeImageOrigin.Photo, TestContext.Current.CancellationToken));

        await AssertStorageUntouchedAsync();
    }

    [Fact]
    public async Task SetImageAsync_WhenRecipeDoesNotExist_ThrowsNotFound()
    {
        _recipeRepository.GetByIdForUpdateAsync(RecipeId, Arg.Any<CancellationToken>()).Returns((Recipe?)null);

        await Assert.ThrowsAsync<RecipeNotFoundException>(() => _sut.SetImageAsync(
            RecipeId, [.. CurrentVersion], new MemoryStream(), RecipeImageOrigin.Photo, TestContext.Current.CancellationToken));

        await AssertStorageUntouchedAsync();
    }

    [Fact]
    public async Task SetImageAsync_WhenImageIsInvalid_UploadsNothingAndKeepsTheOldImage()
    {
        _imageProcessor.ToWebpAsync(Arg.Any<Stream>(), Arg.Any<CancellationToken>())
            .ThrowsAsync(new InvalidRecipeImageException("Not an image."));

        await Assert.ThrowsAsync<InvalidRecipeImageException>(() => _sut.SetImageAsync(
            RecipeId, [.. CurrentVersion], new MemoryStream(), RecipeImageOrigin.Photo, TestContext.Current.CancellationToken));

        Assert.Equal(OldBlobName, _recipe.ImageBlobName);
        await AssertStorageUntouchedAsync();
    }

    [Fact]
    public async Task SetImageAsync_WhenUploadFails_KeepsTheOldImage()
    {
        _imageStore.UploadAsync(Arg.Any<string>(), Arg.Any<Stream>(), Arg.Any<CancellationToken>())
            .ThrowsAsync(new IOException("Storage is down."));

        await Assert.ThrowsAsync<IOException>(() => _sut.SetImageAsync(
            RecipeId, [.. CurrentVersion], new MemoryStream(), RecipeImageOrigin.Photo, TestContext.Current.CancellationToken));

        await _recipeRepository.DidNotReceive().SaveChangesAsync(Arg.Any<CancellationToken>());
        await _imageStore.DidNotReceive().DeleteAsync(Arg.Any<string>());
    }

    [Fact]
    public async Task SetImageAsync_WhenRecipeChangesBeforeSave_DeletesOnlyTheNewBlobAndThrowsConflict()
    {
        _recipeRepository.SaveChangesAsync(Arg.Any<CancellationToken>())
            .ThrowsAsync(new DbUpdateConcurrencyException());
        string? uploadedName = null;
        _imageStore.UploadAsync(Arg.Do<string>(name => uploadedName = name), Arg.Any<Stream>(), Arg.Any<CancellationToken>())
            .Returns(Task.CompletedTask);

        await Assert.ThrowsAsync<RecipeConflictException>(() => _sut.SetImageAsync(
            RecipeId, [.. CurrentVersion], new MemoryStream(), RecipeImageOrigin.Photo, TestContext.Current.CancellationToken));

        Assert.NotNull(uploadedName);
        await _imageStore.Received(1).DeleteAsync(uploadedName);
        await _imageStore.DidNotReceive().DeleteAsync(OldBlobName);
        // A conflict means the UPDATE matched no row. No need to read the recipe again.
        await _recipeRepository.DidNotReceive().GetByIdAsync(Arg.Any<int>(), Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task SetImageAsync_WhenSaveFailsAndRecipeDoesNotUseTheNewBlob_DeletesTheNewBlob()
    {
        var uploadedName = FailSaveAndCaptureUpload(new TimeoutException());
        _recipeRepository.GetByIdAsync(RecipeId, Arg.Any<CancellationToken>())
            .Returns(new Recipe { Title = "Pancakes", Instructions = "Mix", ImageBlobName = OldBlobName });

        await Assert.ThrowsAsync<TimeoutException>(() => _sut.SetImageAsync(
            RecipeId, [.. CurrentVersion], new MemoryStream(), RecipeImageOrigin.Photo, TestContext.Current.CancellationToken));

        await _imageStore.Received(1).DeleteAsync(uploadedName());
        await _imageStore.DidNotReceive().DeleteAsync(OldBlobName);
    }

    [Fact]
    public async Task SetImageAsync_WhenSaveFailsButCommitted_DeletesNeitherBlob()
    {
        var uploadedName = FailSaveAndCaptureUpload(new TimeoutException());
        _recipeRepository.GetByIdAsync(RecipeId, Arg.Any<CancellationToken>())
            .Returns(_ => new Recipe { Title = "Pancakes", Instructions = "Mix", ImageBlobName = uploadedName() });

        await Assert.ThrowsAsync<TimeoutException>(() => _sut.SetImageAsync(
            RecipeId, [.. CurrentVersion], new MemoryStream(), RecipeImageOrigin.Photo, TestContext.Current.CancellationToken));

        await _imageStore.DidNotReceive().DeleteAsync(Arg.Any<string>());
    }

    [Fact]
    public async Task SetImageAsync_WhenSaveAndTheCheckingReadBothFail_KeepsBothBlobs()
    {
        FailSaveAndCaptureUpload(new TimeoutException());
        _recipeRepository.GetByIdAsync(RecipeId, Arg.Any<CancellationToken>())
            .ThrowsAsync(new TimeoutException("Still down."));

        await Assert.ThrowsAsync<TimeoutException>(() => _sut.SetImageAsync(
            RecipeId, [.. CurrentVersion], new MemoryStream(), RecipeImageOrigin.Photo, TestContext.Current.CancellationToken));

        await _imageStore.DidNotReceive().DeleteAsync(Arg.Any<string>());
    }

    [Fact]
    public async Task RemoveImageAsync_ClearsTheNameAndSavesBeforeDeletingTheBlob()
    {
        var cancellationToken = TestContext.Current.CancellationToken;

        _recipe.ImageOrigin = RecipeImageOrigin.AiGenerated;

        var response = await _sut.RemoveImageAsync(RecipeId, [.. CurrentVersion], cancellationToken);

        Assert.Null(_recipe.ImageBlobName);
        Assert.Null(_recipe.ImageOrigin);
        Assert.Null(response.ImageUrl);
        Assert.Null(response.ImageOrigin);
        Received.InOrder(() =>
        {
            _recipeRepository.PrepareConcurrencyCheck(_recipe, Arg.Is<byte[]>(v => v.SequenceEqual(CurrentVersion)));
            _recipeRepository.SaveChangesAsync(cancellationToken);
            _imageStore.DeleteAsync(OldBlobName);
        });
    }

    [Fact]
    public async Task RemoveImageAsync_WhenSaveFails_KeepsTheBlob()
    {
        _recipeRepository.SaveChangesAsync(Arg.Any<CancellationToken>())
            .ThrowsAsync(new SqlExceptionStandIn());

        await Assert.ThrowsAsync<SqlExceptionStandIn>(() => _sut.RemoveImageAsync(
            RecipeId, [.. CurrentVersion], TestContext.Current.CancellationToken));

        await _imageStore.DidNotReceive().DeleteAsync(Arg.Any<string>());
    }

    [Fact]
    public async Task RemoveImageAsync_WhenRecipeChangesBeforeSave_ThrowsConflictAndKeepsTheBlob()
    {
        _recipeRepository.SaveChangesAsync(Arg.Any<CancellationToken>())
            .ThrowsAsync(new DbUpdateConcurrencyException());

        await Assert.ThrowsAsync<RecipeConflictException>(() => _sut.RemoveImageAsync(
            RecipeId, [.. CurrentVersion], TestContext.Current.CancellationToken));

        await _imageStore.DidNotReceive().DeleteAsync(Arg.Any<string>());
    }

    [Fact]
    public async Task RemoveImageAsync_WhenVersionIsStale_ThrowsConflictAndKeepsTheBlob()
    {
        await Assert.ThrowsAsync<RecipeConflictException>(() => _sut.RemoveImageAsync(
            RecipeId, [0, 0, 0, 0, 0, 0, 0, 1], TestContext.Current.CancellationToken));

        Assert.Equal(OldBlobName, _recipe.ImageBlobName);
        await _recipeRepository.DidNotReceive().SaveChangesAsync(Arg.Any<CancellationToken>());
        await _imageStore.DidNotReceive().DeleteAsync(Arg.Any<string>());
    }

    [Fact]
    public async Task RemoveImageAsync_WhenThereIsNoImage_ChangesNothing()
    {
        _recipe.ImageBlobName = null;

        await _sut.RemoveImageAsync(RecipeId, [.. CurrentVersion], TestContext.Current.CancellationToken);

        await _recipeRepository.DidNotReceive().SaveChangesAsync(Arg.Any<CancellationToken>());
        await _imageStore.DidNotReceive().DeleteAsync(Arg.Any<string>());
    }

    // Makes the save throw, and returns a way to read the name the service uploaded.
    private Func<string> FailSaveAndCaptureUpload(Exception saveException)
    {
        string? uploadedName = null;
        _imageStore.UploadAsync(Arg.Do<string>(name => uploadedName = name), Arg.Any<Stream>(), Arg.Any<CancellationToken>())
            .Returns(Task.CompletedTask);
        _recipeRepository.SaveChangesAsync(Arg.Any<CancellationToken>()).ThrowsAsync(saveException);

        return () => uploadedName ?? throw new InvalidOperationException("Nothing was uploaded.");
    }

    private async Task AssertStorageUntouchedAsync()
    {
        await _imageStore.DidNotReceive().UploadAsync(Arg.Any<string>(), Arg.Any<Stream>(), Arg.Any<CancellationToken>());
        await _imageStore.DidNotReceive().DeleteAsync(Arg.Any<string>());
        await _recipeRepository.DidNotReceive().SaveChangesAsync(Arg.Any<CancellationToken>());
    }

    // SqlException has no public constructor. Any non-concurrency failure from SaveChanges is treated the same.
    private sealed class SqlExceptionStandIn : Exception;
}
