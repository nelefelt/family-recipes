using Azure.Identity;
using Azure.Storage.Blobs;
using FamilyRecipes.Api.Authentication;
using FamilyRecipes.Api.Data;
using FamilyRecipes.Api.Exceptions;
using FamilyRecipes.Api.Health;
using FamilyRecipes.Api.Images;
using FamilyRecipes.Api.Logging;
using FamilyRecipes.Api.RecipeImageGeneration;
using FamilyRecipes.Api.RecipeImport;
using FamilyRecipes.Api.Repositories;
using FamilyRecipes.Api.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.Identity.Web;
using Serilog;
using System.Reflection;
using System.Text.Json.Serialization;

LoggingExtensions.CreateBootstrapLogger();

try
{
    var builder = WebApplication.CreateBuilder(args);

    builder.Host.UseAppSerilog();

    builder.Services.AddOpenApi(options =>
        options.AddOperationTransformer((operation, _, _) =>
        {
            // JWT Bearer challenge and forbid responses have no body.
            foreach (var (statusCode, response) in operation.Responses ?? [])
            {
                if (statusCode is "401" or "403")
                {
                    response.Content?.Clear();
                }
            }

            return Task.CompletedTask;
        }));
    builder.Services.ConfigureHttpJsonOptions(options =>
        options.SerializerOptions.NumberHandling = JsonNumberHandling.Strict);
    builder.Services.AddControllers()
        .AddJsonOptions(options =>
            options.JsonSerializerOptions.NumberHandling = JsonNumberHandling.Strict);
    builder.Services.AddExceptionHandler<ApiExceptionHandler>();
    builder.Services.AddProblemDetails();

    // Azure SQL serverless pauses when idle and answers "not available" for up to a minute while it resumes.
    // Retrying waits that out instead of failing the first request with a 500.
    builder.Services.AddDbContext<AppDbContext>(options =>
        options.UseSqlServer(
            builder.Configuration.GetConnectionString("DefaultConnection"),
            sqlOptions => sqlOptions.EnableRetryOnFailure()));

    builder.Services.AddScoped<IRecipeRepository, RecipeRepository>();
    builder.Services.AddScoped<IUserRepository, UserRepository>();
    builder.Services.AddScoped<IFavoriteRepository, FavoriteRepository>();
    builder.Services.AddScoped<IRecipeService, RecipeService>();
    builder.Services.AddScoped<IUserService, UserService>();
    builder.Services.AddScoped<IFavoriteService, FavoriteService>();
    builder.Services.AddScoped<IRecipeImageService, RecipeImageService>();
    builder.Services.AddSingleton(TimeProvider.System);

    // The build starts the app once to write openapi/FamilyRecipes.Api.json, with no storage configured.
    var isOpenApiBuild = Assembly.GetEntryAssembly()?.GetName().Name == "GetDocument.Insider";

    var recipeImagesOptions = builder.Services.AddOptions<RecipeImagesOptions>()
        .Bind(builder.Configuration.GetSection(RecipeImagesOptions.SectionName))
        .ValidateDataAnnotations()
        .Validate(
            options => options.HasExactlyOneStorageAccount(),
            "Set exactly one of RecipeImages:BlobServiceUri and RecipeImages:ConnectionString.");

    if (!isOpenApiBuild)
    {
        recipeImagesOptions.ValidateOnStart();
    }
    builder.Services.AddSingleton(services =>
    {
        var options = services.GetRequiredService<IOptions<RecipeImagesOptions>>().Value;

        // Azure: the API's system-assigned managed identity. Locally and in tests: Azurite.
        return options.BlobServiceUri is not null
            ? new BlobServiceClient(options.BlobServiceUri, new ManagedIdentityCredential(ManagedIdentityId.SystemAssigned))
            : new BlobServiceClient(options.ConnectionString);
    });
    builder.Services.AddSingleton<IRecipeImageStore, BlobRecipeImageStore>();
    builder.Services.AddSingleton<IRecipeImageProcessor, RecipeImageProcessor>();

    // Recipe import (ADR 0005). The API key is optional at start: without it, imports answer 503.
    var recipeImportOptions = builder.Services.AddOptions<RecipeImportOptions>()
        .Bind(builder.Configuration.GetSection(RecipeImportOptions.SectionName))
        .ValidateDataAnnotations();

    if (!isOpenApiBuild)
    {
        recipeImportOptions.ValidateOnStart();
    }

    builder.Services.AddSingleton<IRecipeReader, ClaudeRecipeReader>();
    builder.Services.AddScoped<IRecipeImportService, RecipeImportService>();

    // AI-generated recipe images (ADR 0008). Like import, the API key is optional at start: without it, 503.
    var recipeImageGenerationOptions = builder.Services.AddOptions<RecipeImageGenerationOptions>()
        .Bind(builder.Configuration.GetSection(RecipeImageGenerationOptions.SectionName))
        .ValidateDataAnnotations();

    if (!isOpenApiBuild)
    {
        recipeImageGenerationOptions.ValidateOnStart();
    }

    // The generator keeps its own time limit, so the client has none, and no retry handler is added.
    builder.Services.AddHttpClient<IRecipeImageGenerator, OpenAiRecipeImageGenerator>(client =>
    {
        client.BaseAddress = OpenAiRecipeImageGenerator.BaseAddress;
        client.Timeout = Timeout.InfiniteTimeSpan;
    });
    builder.Services.AddScoped<IRecipeImageGenerationService, RecipeImageGenerationService>();
    builder.Services.AddRecipeImageGenerationRateLimiting();

    builder.Services.AddHttpContextAccessor();

    builder.Services.AddScoped<
        ICurrentUserContext,
        CurrentUserContext>();

    builder.Services
        .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
        .AddMicrosoftIdentityWebApi(
            builder.Configuration.GetSection("AzureAd"));

    var familyAccessOptions = builder.Services.AddOptions<FamilyAccessOptions>()
        .Bind(builder.Configuration.GetSection(FamilyAccessOptions.SectionName))
        .Validate(
            options => options.HasAllowedEmails(),
            "Set at least one address in Access:AllowedEmails.");

    if (!isOpenApiBuild)
    {
        familyAccessOptions.ValidateOnStart();
    }

    builder.Services.AddSingleton<IAuthorizationHandler, FamilyMemberHandler>();

    // [Authorize] uses the default policy: signed in, and on the family allowlist.
    builder.Services.AddAuthorizationBuilder()
        .SetDefaultPolicy(new AuthorizationPolicyBuilder()
            .RequireAuthenticatedUser()
            .AddRequirements(new FamilyMemberRequirement())
            .Build());
    builder.Services.AddHealthChecks()
        .AddDbContextCheck<AppDbContext>(tags: [ReadinessTag]);

    var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
    builder.Services.AddCors(options =>
    {
        options.AddPolicy("Frontend", policy =>
        {
            policy.AllowAnyHeader().AllowAnyMethod();

            if (allowedOrigins.Length > 0)
            {
                policy.WithOrigins(allowedOrigins);
            }
        });
    });

    var app = builder.Build();

    app.UseSerilogRequestLogging();
    app.UseExceptionHandler();

    // Not while the build writes the OpenAPI document or dotnet ef inspects the app: Azurite may not be running.
    if (app.Environment.IsDevelopment() && !isOpenApiBuild && !EF.IsDesignTime)
    {
        // Azurite starts empty. In Azure the container already exists (docs/deploy.md).
        var imageOptions = app.Services.GetRequiredService<IOptions<RecipeImagesOptions>>().Value;
        await app.Services.GetRequiredService<BlobServiceClient>()
            .GetBlobContainerClient(imageOptions.ContainerName)
            .CreateIfNotExistsAsync();

        app.MapOpenApi();

        app.UseSwaggerUI(options =>
        {
            options.SwaggerEndpoint("/openapi/v1.json", "v1");
            options.RoutePrefix = "swagger";
        });
    }

    app.UseHttpsRedirection();
    app.UseCors("Frontend");
    app.UseAuthentication();
    app.UseAuthorization();
    // After authentication, so the image limits can tell family members apart.
    app.UseRateLimiter();

    app.MapControllers();
    // Liveness: the API answers. It does not touch the database, so the deploy smoke test never wakes it.
    // The X-Build-Version header tells the deploy smoke test which build answered (docs/deploy.md).
    app.MapHealthChecks("/health", new HealthCheckOptions
    {
        Predicate = _ => false,
        ResponseWriter = BuildVersion.WriteHealthResponse,
    }).AllowAnonymous();

    // Readiness: the database answers. The web app calls it on page load to wake the database during sign-in.
    app.MapHealthChecks("/health/ready", new HealthCheckOptions
    {
        Predicate = check => check.Tags.Contains(ReadinessTag),
        ResponseWriter = BuildVersion.WriteHealthResponse,
    }).AllowAnonymous();

    app.Run();
}
catch (Exception exception)
{
    Log.Fatal(exception, "Application terminated unexpectedly");
    throw;
}
finally
{
    await Log.CloseAndFlushAsync();
}

public partial class Program
{
    private const string ReadinessTag = "ready";
}
