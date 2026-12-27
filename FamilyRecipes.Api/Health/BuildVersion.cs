using System.Reflection;
using Microsoft.Extensions.Diagnostics.HealthChecks;

namespace FamilyRecipes.Api.Health;

// Tells the deploy smoke test which build answers, so an old container that is still serving
// during a zip deploy cannot pass for the new one. The value is the commit SHA: CI passes
// -p:SourceRevisionId=<sha> to dotnet publish, and the SDK appends it to the informational version
// ("1.0.0+<sha>"). It is not secret: the repository is public.
public static class BuildVersion
{
    public const string HeaderName = "X-Build-Version";

    public static string? Current { get; } = FromInformationalVersion(
        typeof(BuildVersion).Assembly.GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion);

    // "1.0.0+abc123" -> "abc123". Null when the build had no source revision.
    public static string? FromInformationalVersion(string? informationalVersion)
    {
        var plus = informationalVersion?.IndexOf('+') ?? -1;
        if (plus < 0)
        {
            return null;
        }

        var revision = informationalVersion![(plus + 1)..].Trim();
        return revision.Length > 0 ? revision : null;
    }

    // The default health check body ("Healthy"), plus the build version as a header.
    public static Task WriteHealthResponse(HttpContext context, HealthReport report)
    {
        if (Current is not null)
        {
            context.Response.Headers[HeaderName] = Current;
        }

        context.Response.ContentType = "text/plain";
        return context.Response.WriteAsync(report.Status.ToString());
    }
}
