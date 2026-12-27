using System.Text.Json;
using FamilyRecipes.Api.Models;
using FamilyRecipes.Api.RecipeImport;

namespace FamilyRecipes.Api.UnitTests.RecipeImport;

// Structured outputs reject a schema where an object allows extra properties or leaves one out of required.
// This catches that here instead of as a 400 from Claude after a deploy.
public sealed class RecipeImportPromptTests
{
    [Fact]
    public void Schema_EveryObjectRequiresAllItsPropertiesAndNoOthers()
    {
        var schema = JsonSerializer.SerializeToElement(RecipeImportPrompt.Schema);

        var objects = Objects(schema).ToList();

        Assert.Equal(2, objects.Count);
        Assert.All(objects, element =>
        {
            Assert.False(element.GetProperty("additionalProperties").GetBoolean());
            var properties = element.GetProperty("properties").EnumerateObject().Select(property => property.Name).Order();
            var required = element.GetProperty("required").EnumerateArray().Select(name => name.GetString()!).Order();
            Assert.Equal(properties, required);
        });
    }

    // Claude may only suggest what the API accepts when the recipe is saved (ADR 0006).
    [Fact]
    public void Schema_OffersExactlyTheCategoriesTheApiAccepts()
    {
        var schema = JsonSerializer.SerializeToElement(RecipeImportPrompt.Schema);

        var offered = schema.GetProperty("properties").GetProperty("categories").GetProperty("items").GetProperty("enum")
            .EnumerateArray()
            .Select(name => name.GetString()!);

        Assert.Equal(Enum.GetNames<RecipeCategory>(), offered);
    }

    [Fact]
    public void ForImages_WithSeveralPhotos_SaysTheyArePagesOfOneRecipeInOrder()
    {
        Assert.Equal("Fyll i receptformuläret från receptet i bilden.", RecipeImportPrompt.ForImages(1));
        Assert.Contains("De 3 bilderna är sidor av samma recept, i ordning.", RecipeImportPrompt.ForImages(3));
    }

    [Fact]
    public void ForLink_ContainsTheLink()
    {
        var link = new Uri("https://example.com/recept/pannkakor?portioner=4");

        Assert.Contains(link.AbsoluteUri, RecipeImportPrompt.ForLink(link));
    }

    private static IEnumerable<JsonElement> Objects(JsonElement element)
    {
        if (element.ValueKind == JsonValueKind.Object)
        {
            if (element.TryGetProperty("type", out var type) && type.ValueKind == JsonValueKind.String && type.GetString() == "object")
            {
                yield return element;
            }

            foreach (var property in element.EnumerateObject())
            {
                foreach (var nested in Objects(property.Value))
                {
                    yield return nested;
                }
            }
        }
        else if (element.ValueKind == JsonValueKind.Array)
        {
            foreach (var item in element.EnumerateArray())
            {
                foreach (var nested in Objects(item))
                {
                    yield return nested;
                }
            }
        }
    }
}
