using SkiaSharp;

// Does what the web app's prepareRecipeImage does: applies the EXIF rotation, shrinks the longest side
// to 1600 px, and encodes a JPEG at quality 90.
static class Shrink
{
    public static byte[] LikeTheBrowser(string path)
    {
        using var codec = SKCodec.Create(path) ?? throw new InvalidOperationException($"Cannot read {path}.");
        using var decoded = SKBitmap.Decode(codec);
        var origin = codec.EncodedOrigin;
        var turned = origin is SKEncodedOrigin.RightTop or SKEncodedOrigin.LeftBottom;
        var width = turned ? decoded.Height : decoded.Width;
        var height = turned ? decoded.Width : decoded.Height;
        var scale = Math.Min(1f, 1600f / Math.Max(width, height));
        var outWidth = Math.Max(1, (int)Math.Round(width * scale));
        var outHeight = Math.Max(1, (int)Math.Round(height * scale));

        using var surface = SKSurface.Create(new SKImageInfo(outWidth, outHeight));
        var canvas = surface.Canvas;
        canvas.Clear(SKColors.White);
        canvas.Scale(scale);
        switch (origin)
        {
            case SKEncodedOrigin.BottomRight: canvas.RotateDegrees(180, width / 2f, height / 2f); break;
            case SKEncodedOrigin.RightTop: canvas.Translate(width, 0); canvas.RotateDegrees(90); break;
            case SKEncodedOrigin.LeftBottom: canvas.Translate(0, height); canvas.RotateDegrees(270); break;
        }
        using var image = SKImage.FromBitmap(decoded);
        canvas.DrawImage(image, 0, 0, new SKSamplingOptions(SKCubicResampler.Mitchell));
        using var snapshot = surface.Snapshot();
        using var jpeg = snapshot.Encode(SKEncodedImageFormat.Jpeg, 90);
        return jpeg.ToArray();
    }
}
