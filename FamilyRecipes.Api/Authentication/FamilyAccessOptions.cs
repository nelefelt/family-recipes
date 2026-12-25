namespace FamilyRecipes.Api.Authentication;

// The email addresses of the family members who may use the app.
// Azure: App Settings Access__AllowedEmails__0, __1, ... Locally: user secrets. Not in the repo, they are personal data.
public sealed class FamilyAccessOptions
{
    public const string SectionName = "Access";

    public string[] AllowedEmails { get; set; } = [];

    // An empty list would lock everyone out, so the API refuses to start without one.
    public bool HasAllowedEmails() =>
        AllowedEmails.Length > 0 && AllowedEmails.All(email => !string.IsNullOrWhiteSpace(email));

    public bool Allows(string email) =>
        AllowedEmails.Any(allowed => string.Equals(allowed.Trim(), email.Trim(), StringComparison.OrdinalIgnoreCase));
}
