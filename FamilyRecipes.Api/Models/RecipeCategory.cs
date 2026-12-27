using System.Text.Json.Serialization;

namespace FamilyRecipes.Api.Models;

// The fixed list of categories (ADR 0006). The names are stored in the database and sent in the API, so
// never rename one. The web app holds the Swedish labels, the two groups and the display order.
[JsonConverter(typeof(RecipeCategoryJsonConverter))]
public enum RecipeCategory
{
    // Main ingredient
    Meat,
    Poultry,
    Fish,
    Shellfish,
    Vegetarian,

    // Dish type
    Breakfast,
    Starter,
    MainCourse,
    Dessert,
    Snack,
    Baking,
    Side,
    Drink,
}

// Names only. With integers allowed, 99 would bind to a category that does not exist.
public sealed class RecipeCategoryJsonConverter()
    : JsonStringEnumConverter<RecipeCategory>(namingPolicy: null, allowIntegerValues: false);
