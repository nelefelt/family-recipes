using System.Data.Common;
using Azure.Storage.Blobs;
using FamilyRecipes.Api.Data;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Respawn;
using Respawn.Graph;
using Testcontainers.Azurite;
using Testcontainers.MsSql;

namespace FamilyRecipes.Api.IntegrationTests.Infrastructure;

// Starts the API once against a temporary SQL Server and Azurite in Docker, with TestAuthHandler instead of Entra.
// ResetDatabaseAsync clears data between tests and keeps the schema and migration history.
public sealed class FamilyRecipesApiFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    private const string DatabaseName = "FamilyRecipesTests";
    public const string ImageContainerName = "recipe-images";

    private readonly MsSqlContainer _database = new MsSqlBuilder("mcr.microsoft.com/mssql/server:2022-CU27-ubuntu-22.04")
        .WithDatabase(DatabaseName)
        .Build();

    private readonly AzuriteContainer _storage = new AzuriteBuilder("mcr.microsoft.com/azure-storage/azurite:3.38.0")
        .WithInMemoryPersistence()
        .Build();

    private Respawner _respawner = null!;

    // The recipe images in Azurite. Blobs are not reset between tests: every upload gets a new name.
    public BlobContainerClient ImageContainer { get; private set; } = null!;

    // Starts SQL Server and Azurite, applies migrations, creates the image container, and prepares Respawn.
    // Runs once for the whole test collection.
    public async ValueTask InitializeAsync()
    {
        await Task.WhenAll(_database.StartAsync(), _storage.StartAsync());

        ImageContainer = new BlobServiceClient(_storage.GetConnectionString()).GetBlobContainerClient(ImageContainerName);
        await ImageContainer.CreateIfNotExistsAsync();

        using var scope = Services.CreateScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await dbContext.Database.MigrateAsync();

        await using var connection = await OpenConnectionAsync();
        _respawner = await Respawner.CreateAsync(
            connection,
            new RespawnerOptions
            {
                TablesToIgnore = [new Table(null, "__EFMigrationsHistory")]
            });
    }


    // Deletes all rows and keeps the schema and migration history, so the next test starts empty.
    public async Task ResetDatabaseAsync()
    {
        await using var connection = await OpenConnectionAsync();
        await _respawner.ResetAsync(connection);
    }

    // Opens the connection Respawn resets. Respawn 7 needs an open DbConnection, not a connection string.
    private async Task<DbConnection> OpenConnectionAsync()
    {
        var connection = new SqlConnection(_database.GetConnectionString());
        await connection.OpenAsync();
        return connection;
    }

    // Stops the test server, then removes the containers even if that shutdown fails.
    public override async ValueTask DisposeAsync()
    {
        try
        {
            await base.DisposeAsync();
        }
        finally
        {
            await _database.DisposeAsync();
            await _storage.DisposeAsync();
        }
    }

    // Points the API at the test database and Azurite, and replaces Entra with TestAuthHandler.
    // Testing skips secrets and Swagger.
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        var connectionString = _database.GetConnectionString();

        builder.UseEnvironment("Testing");
        builder.UseSetting("RecipeImages:ConnectionString", _storage.GetConnectionString());
        builder.UseSetting("RecipeImages:ContainerName", ImageContainerName);
        builder.UseSetting("Access:AllowedEmails:0", TestAuthHandler.EmailFor("user-a"));
        builder.UseSetting("Access:AllowedEmails:1", TestAuthHandler.EmailFor("user-b"));

        builder.ConfigureTestServices(services =>
        {
            services.RemoveAll<DbContextOptions<AppDbContext>>();
            services.RemoveAll<IDbContextOptionsConfiguration<AppDbContext>>();
            // Same retry policy as Program.cs, so the tests run with the execution strategy production uses.
            services.AddDbContext<AppDbContext>(options =>
                options.UseSqlServer(connectionString, sqlOptions => sqlOptions.EnableRetryOnFailure()));

            services
                .AddAuthentication(options =>
                {
                    options.DefaultAuthenticateScheme = TestAuthHandler.SchemeName;
                    options.DefaultChallengeScheme = TestAuthHandler.SchemeName;
                    options.DefaultForbidScheme = TestAuthHandler.SchemeName;
                })
                .AddScheme<AuthenticationSchemeOptions, TestAuthHandler>(TestAuthHandler.SchemeName, _ => { });
        });
    }
}
