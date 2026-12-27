using FamilyRecipes.Api.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace FamilyRecipes.Api.Data.Configurations;

public class RecipeCategoryAssignmentConfiguration : IEntityTypeConfiguration<RecipeCategoryAssignment>
{
    public void Configure(EntityTypeBuilder<RecipeCategoryAssignment> builder)
    {
        builder.ToTable("RecipeCategories");

        // The key stops a recipe from having the same category twice.
        builder.HasKey(assignment => new { assignment.RecipeId, assignment.Category });

        // Stored by name, so the table stays readable and reordering the enum changes nothing (ADR 0006).
        builder.Property(assignment => assignment.Category)
            .HasConversion<string>()
            .HasMaxLength(32);

        builder.HasOne(assignment => assignment.Recipe)
            .WithMany(recipe => recipe.Categories)
            .HasForeignKey(assignment => assignment.RecipeId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
