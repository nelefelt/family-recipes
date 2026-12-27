using FamilyRecipes.Api.RecipeImageGeneration;
using SkiaSharp;

namespace FamilyRecipes.Api.E2EHost;

// Stands in for OpenAI, so the browser tests cost nothing and never depend on a key. It returns a real
// 1536 × 1024 PNG, the size the app asks for, so the API's lossless WebP step runs as in production.
internal sealed class E2ERecipeImageGenerator : IRecipeImageGenerator
{
    public async Task<byte[]> GenerateAsync(string prompt, CancellationToken cancellationToken)
    {
        // Long enough for the browser to see the generating state, short enough to keep the tests fast.
        await Task.Delay(TimeSpan.FromMilliseconds(500), cancellationToken);

        using var bitmap = new SKBitmap(1536, 1024);
        using (var canvas = new SKCanvas(bitmap))
        {
            canvas.Clear(new SKColor(0xf5, 0xef, 0xe6));
            using var paint = new SKPaint { Color = new SKColor(0x9a, 0x3b, 0x1b), IsAntialias = true };
            canvas.DrawCircle(768, 512, 360, paint);
        }

        using var data = bitmap.Encode(SKEncodedImageFormat.Png, 100);
        return data.ToArray();
    }
}
