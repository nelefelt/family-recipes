using System.Security.Claims;
using FamilyRecipes.Api.Authentication;
using Microsoft.AspNetCore.Authorization;
using Microsoft.Extensions.Options;

namespace FamilyRecipes.Api.UnitTests.Authentication;

public sealed class FamilyMemberHandlerTests
{
    [Theory]
    [InlineData("email")]
    [InlineData(ClaimTypes.Email)]
    public async Task HandleAsync_WithAllowedEmailInEitherClaimType_Succeeds(string claimType)
    {
        var context = await AuthorizeAsync(new Claim(claimType, "anna@family.test"));

        Assert.True(context.HasSucceeded);
    }

    [Fact]
    public async Task HandleAsync_WithEmailNotOnAllowlist_DoesNotSucceed()
    {
        var context = await AuthorizeAsync(new Claim("email", "stranger@example.com"));

        Assert.False(context.HasSucceeded);
    }

    [Theory]
    [InlineData(new string[0], false)]
    [InlineData(new[] { " " }, false)]
    [InlineData(new[] { "anna@family.test" }, true)]
    public void HasAllowedEmails_RequiresAtLeastOneNonEmptyAddress(string[] allowedEmails, bool expected)
    {
        var options = new FamilyAccessOptions { AllowedEmails = allowedEmails };

        Assert.Equal(expected, options.HasAllowedEmails());
    }

    private static async Task<AuthorizationHandlerContext> AuthorizeAsync(Claim claim)
    {
        var options = new FamilyAccessOptions { AllowedEmails = ["anna@family.test"] };
        var handler = new FamilyMemberHandler(new StaticOptionsMonitor(options));
        var user = new ClaimsPrincipal(new ClaimsIdentity([claim], authenticationType: "Test"));
        var context = new AuthorizationHandlerContext([new FamilyMemberRequirement()], user, resource: null);

        await handler.HandleAsync(context);

        return context;
    }

    private sealed class StaticOptionsMonitor(FamilyAccessOptions value) : IOptionsMonitor<FamilyAccessOptions>
    {
        public FamilyAccessOptions CurrentValue => value;

        public FamilyAccessOptions Get(string? name) => value;

        public IDisposable? OnChange(Action<FamilyAccessOptions, string?> listener) => null;
    }
}
