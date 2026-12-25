namespace FamilyRecipes.Api.RecipeImport;

// Tells the image format from the file's first bytes, not from the name or content type the browser sent.
public static class RecipeImageFormats
{
    public static RecipeImageFormat? Detect(ReadOnlySpan<byte> image)
    {
        if (image.StartsWith((ReadOnlySpan<byte>)[0xFF, 0xD8, 0xFF]))
        {
            return RecipeImageFormat.Jpeg;
        }

        if (image.StartsWith((ReadOnlySpan<byte>)[0x89, (byte)'P', (byte)'N', (byte)'G', 0x0D, 0x0A, 0x1A, 0x0A]))
        {
            return RecipeImageFormat.Png;
        }

        // RIFF, four bytes of size, then WEBP.
        if (image.Length >= 12 && image[..4].SequenceEqual("RIFF"u8) && image[8..12].SequenceEqual("WEBP"u8))
        {
            return RecipeImageFormat.WebP;
        }

        return null;
    }
}
