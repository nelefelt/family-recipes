using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.Extensions.Options;

namespace FamilyRecipes.Api.Authentication;

// Only family members may use the API: the signed-in user's email must be on the allowlist.
// Part of the default policy, so every [Authorize] endpoint requires it. Anyone else gets 403.
public sealed class FamilyMemberRequirement : IAuthorizationRequirement;

public sealed class FamilyMemberHandler(IOptionsMonitor<FamilyAccessOptions> options)
    : AuthorizationHandler<FamilyMemberRequirement>
{
    protected override Task HandleRequirementAsync(
        AuthorizationHandlerContext context,
        FamilyMemberRequirement requirement)
    {
        // The JWT handler may map "email" to ClaimTypes.Email, so read both.
        var email = context.User.FindFirstValue("email") ?? context.User.FindFirstValue(ClaimTypes.Email);

        if (!string.IsNullOrWhiteSpace(email) && options.CurrentValue.Allows(email))
        {
            context.Succeed(requirement);
        }

        return Task.CompletedTask;
    }
}
