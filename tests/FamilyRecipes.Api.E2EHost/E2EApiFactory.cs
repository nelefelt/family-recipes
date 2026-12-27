using FamilyRecipes.Api.Data;
using FamilyRecipes.Api.IntegrationTests.Infrastructure;
using FamilyRecipes.Api.RecipeImageGeneration;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace FamilyRecipes.Api.E2EHost;

// The real API with four replacements: the temporary database, Azurite for images, TestAuthHandler instead of
// Entra, and a fixed image instead of OpenAI.
internal sealed class E2EApiFactory(string connectionString, string storageConnectionString) : WebApplicationFactory<Program>
{
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.UseSetting("RecipeImages:ConnectionString", storageConnectionString);
        // The users in family-recipes-web/e2e/support/test-users.ts.
        builder.UseSetting("Access:AllowedEmails:0", TestAuthHandler.EmailFor("e2e-user-anna"));
        builder.UseSetting("Access:AllowedEmails:1", TestAuthHandler.EmailFor("e2e-user-bertil"));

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

            services.RemoveAll<IRecipeImageGenerator>();
            services.AddSingleton<IRecipeImageGenerator, E2ERecipeImageGenerator>();
        });
    }
}
