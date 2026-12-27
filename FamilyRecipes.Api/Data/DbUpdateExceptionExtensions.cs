using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace FamilyRecipes.Api.Data;

public static class DbUpdateExceptionExtensions
{
    // SQL Server reports 2601 for a unique index and 2627 for a unique constraint.
    public static bool IsUniqueConstraintViolation(this DbUpdateException exception)
    {
        return exception.InnerException is SqlException { Number: 2601 or 2627 };
    }

    // SQL Server reports 547 when a row points at a row that does not exist, or no longer does.
    public static bool IsForeignKeyViolation(this DbUpdateException exception)
    {
        return exception.InnerException is SqlException { Number: 547 };
    }
}
