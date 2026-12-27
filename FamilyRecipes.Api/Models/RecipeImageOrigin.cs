using System.Text.Json.Serialization;

namespace FamilyRecipes.Api.Models;

// Where a recipe image came from (ADR 0008). The names are stored in the database and sent in the API,
// so never rename one. An upload that does not say is a photo, and so is every image from before this existed.
[JsonConverter(typeof(RecipeImageOriginJsonConverter))]
public enum RecipeImageOrigin
{
    Photo,
    AiGenerated,
}

// By name only: a number such as 7 is refused instead of becoming an origin that does not exist.
public sealed class RecipeImageOriginJsonConverter()
    : JsonStringEnumConverter<RecipeImageOrigin>(namingPolicy: null, allowIntegerValues: false);
