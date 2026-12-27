using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace FamilyRecipes.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddRecipeImageOrigin : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "ImageOrigin",
                table: "Recipes",
                type: "nvarchar(32)",
                maxLength: 32,
                nullable: true);

            // Every image so far was uploaded by a family member (ADR 0008).
            migrationBuilder.Sql("UPDATE [Recipes] SET [ImageOrigin] = N'Photo' WHERE [ImageBlobName] IS NOT NULL;");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "ImageOrigin",
                table: "Recipes");
        }
    }
}
