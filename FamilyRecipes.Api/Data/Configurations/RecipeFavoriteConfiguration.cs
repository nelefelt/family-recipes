using FamilyRecipes.Api.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace FamilyRecipes.Api.Data.Configurations;

public class RecipeFavoriteConfiguration : IEntityTypeConfiguration<RecipeFavorite>
{
    public void Configure(EntityTypeBuilder<RecipeFavorite> builder)
    {
        builder.ToTable("RecipeFavorites");

        // The key stops a recipe from being the same member's favourite twice. It starts with UserId, so it is
        // also the index that loads one member's favourites. EF adds an index on RecipeId for the cascade.
        builder.HasKey(favorite => new { favorite.UserId, favorite.RecipeId });

        builder.HasOne(favorite => favorite.Recipe)
            .WithMany()
            .HasForeignKey(favorite => favorite.RecipeId)
            .OnDelete(DeleteBehavior.Cascade);

        // Users already cascade to their recipes, and SQL Server refuses a second cascade path to these rows.
        // The app never deletes users (ADR 0007).
        builder.HasOne(favorite => favorite.User)
            .WithMany()
            .HasForeignKey(favorite => favorite.UserId)
            .OnDelete(DeleteBehavior.NoAction);
    }
}
