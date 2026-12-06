using Azure;
using Azure.Storage.Blobs;
using Azure.Storage.Blobs.Models;
using Azure.Storage.Sas;
using Microsoft.Extensions.Options;

namespace FamilyRecipes.Api.Images;

// Reads and writes recipe images in one private container. Links are read-only SAS for a single blob:
// signed with a user delegation key in Azure, where shared key access is off, and with the account key
// on Azurite (ADR 0002).
public sealed class BlobRecipeImageStore(
    BlobServiceClient blobServiceClient,
    IOptions<RecipeImagesOptions> options,
    TimeProvider timeProvider,
    ILogger<BlobRecipeImageStore> logger) : IRecipeImageStore
{
    // Every link made in the same hour is the same link, so browsers can cache the image across page loads.
    // A link stays valid for at least one hour and at most two.
    private static readonly TimeSpan LinkWindow = TimeSpan.FromHours(1);
    private static readonly TimeSpan LinkGrace = TimeSpan.FromHours(1);

    // One delegation key serves all links until the end of the next day. Azure allows up to 7 days.
    private static readonly TimeSpan DelegationKeyLifetime = TimeSpan.FromDays(2);
    private static readonly TimeSpan ClockSkew = TimeSpan.FromMinutes(5);

    // Blob names are never reused, so the content behind a name never changes.
    private const string CacheControl = "private, max-age=31536000, immutable";

    private readonly BlobContainerClient _container = blobServiceClient.GetBlobContainerClient(options.Value.ContainerName);
    private readonly SemaphoreSlim _delegationKeyLock = new(1, 1);
    private UserDelegationKey? _delegationKey;

    public async Task UploadAsync(string blobName, Stream content, CancellationToken cancellationToken)
    {
        await _container.GetBlobClient(blobName).UploadAsync(
            content,
            new BlobUploadOptions
            {
                HttpHeaders = new BlobHttpHeaders
                {
                    ContentType = "image/webp",
                    CacheControl = CacheControl
                },
                Conditions = new BlobRequestConditions { IfNoneMatch = ETag.All }
            },
            cancellationToken);
    }

    public async Task DeleteAsync(string blobName)
    {
        try
        {
            // Not cancelled with the request: the recipe no longer points at this blob, so finish the cleanup.
            await _container.GetBlobClient(blobName).DeleteIfExistsAsync(cancellationToken: CancellationToken.None);
        }
        catch (Exception exception)
        {
            logger.LogWarning(exception, "Could not delete recipe image {BlobName}. It is left as an orphan.", blobName);
        }
    }

    public async Task<Uri?> GetReadUriAsync(string? blobName, CancellationToken cancellationToken)
    {
        if (blobName is null)
        {
            return null;
        }

        var blob = _container.GetBlobClient(blobName);
        var now = timeProvider.GetUtcNow();
        var sas = new BlobSasBuilder
        {
            BlobContainerName = _container.Name,
            BlobName = blobName,
            Resource = "b",
            ExpiresOn = Floor(now, LinkWindow) + LinkWindow + LinkGrace
        };
        sas.SetPermissions(BlobSasPermissions.Read);

        // True only with a shared key, which means Azurite.
        if (blob.CanGenerateSasUri)
        {
            return blob.GenerateSasUri(sas);
        }

        sas.Protocol = SasProtocol.Https;
        var delegationKey = await GetDelegationKeyAsync(sas.ExpiresOn, cancellationToken);

        return new BlobUriBuilder(blob.Uri)
        {
            Sas = sas.ToSasQueryParameters(delegationKey, blobServiceClient.AccountName)
        }.ToUri();
    }

    private async Task<UserDelegationKey> GetDelegationKeyAsync(DateTimeOffset linkExpiresOn, CancellationToken cancellationToken)
    {
        var cachedKey = _delegationKey;

        if (cachedKey is not null && cachedKey.SignedExpiresOn >= linkExpiresOn)
        {
            return cachedKey;
        }

        await _delegationKeyLock.WaitAsync(cancellationToken);

        try
        {
            if (_delegationKey is not null && _delegationKey.SignedExpiresOn >= linkExpiresOn)
            {
                return _delegationKey;
            }

            // Starts a little in the past for clock skew, and ends at a whole day so links stay the same all day.
            var now = timeProvider.GetUtcNow();
            var response = await blobServiceClient.GetUserDelegationKeyAsync(
                now - ClockSkew,
                Floor(now, TimeSpan.FromDays(1)) + DelegationKeyLifetime,
                cancellationToken);

            _delegationKey = response.Value;
            return _delegationKey;
        }
        finally
        {
            _delegationKeyLock.Release();
        }
    }

    private static DateTimeOffset Floor(DateTimeOffset time, TimeSpan interval) =>
        new(time.UtcTicks - time.UtcTicks % interval.Ticks, TimeSpan.Zero);
}
