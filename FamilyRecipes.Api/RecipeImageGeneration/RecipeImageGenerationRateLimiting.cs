using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Options;
using Microsoft.Identity.Web;

namespace FamilyRecipes.Api.RecipeImageGeneration;

// Marks the endpoints that count towards a family member's image limits. Every other endpoint is unlimited.
[AttributeUsage(AttributeTargets.Method | AttributeTargets.Class)]
public sealed class RecipeImageGenerationLimitAttribute : Attribute;

// ASP.NET Core's built-in rate limiting, in memory (ADR 0008): per family member, at most MaxConcurrentPerUser
// images at a time and MaxPerHourPerUser an hour. It protects the monthly spend limit from a bug or repeated
// taps. It resets when the app restarts, which is fine: the provider's hard limit still holds.
public static class RecipeImageGenerationRateLimiting
{
    public const string LimitReachedTitle = "Recipe image limit reached";

    public static IServiceCollection AddRecipeImageGenerationRateLimiting(this IServiceCollection services)
    {
        services.AddRateLimiter(limiter =>
        {
            // The two are chained: a request that waits for the first never takes a permit from the hour.
            limiter.GlobalLimiter = PartitionedRateLimiter.CreateChained(
                PartitionedRateLimiter.Create<HttpContext, string>(context =>
                    UserKey(context) is { } user
                        ? RateLimitPartition.GetConcurrencyLimiter(user, _ => new ConcurrencyLimiterOptions
                        {
                            PermitLimit = Options(context).MaxConcurrentPerUser,
                            QueueLimit = 0,
                        })
                        : RateLimitPartition.GetNoLimiter("")),
                PartitionedRateLimiter.Create<HttpContext, string>(context =>
                    UserKey(context) is { } user
                        ? RateLimitPartition.GetSlidingWindowLimiter(user, _ => new SlidingWindowRateLimiterOptions
                        {
                            PermitLimit = Options(context).MaxPerHourPerUser,
                            Window = TimeSpan.FromHours(1),
                            SegmentsPerWindow = 6,
                            QueueLimit = 0,
                        })
                        : RateLimitPartition.GetNoLimiter("")));

            limiter.OnRejected = async (rejected, cancellationToken) =>
            {
                var response = rejected.HttpContext.Response;
                response.StatusCode = StatusCodes.Status429TooManyRequests;
                await response.WriteAsJsonAsync(
                    new ProblemDetails
                    {
                        Status = StatusCodes.Status429TooManyRequests,
                        Title = LimitReachedTitle,
                        Detail = "You have generated many images recently. Try again later.",
                    },
                    cancellationToken);
            };
        });

        return services;
    }

    // The signed-in member's object id on a limited endpoint, else null: unlimited. The limiter runs after
    // authentication, and a request without a user never reaches the endpoint anyway.
    private static string? UserKey(HttpContext context) =>
        context.GetEndpoint()?.Metadata.GetMetadata<RecipeImageGenerationLimitAttribute>() is null
            ? null
            : context.User.GetObjectId();

    private static RecipeImageGenerationOptions Options(HttpContext context) =>
        context.RequestServices.GetRequiredService<IOptions<RecipeImageGenerationOptions>>().Value;
}
