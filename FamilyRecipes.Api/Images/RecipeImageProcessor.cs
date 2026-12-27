using FamilyRecipes.Api.Exceptions;
using SkiaSharp;

namespace FamilyRecipes.Api.Images;

// The browser already resizes before upload. This is the server's own check, because the browser can be bypassed:
// only JPEG, PNG and WebP are decoded, the size is read from the header before any pixels are, and the result
// is always a fresh WebP without metadata such as GPS position (ADR 0003).
public sealed class RecipeImageProcessor : IRecipeImageProcessor
{
    public const long MaxUploadBytes = 5 * 1024 * 1024;
    public const int MaxInputSide = 4096;
    public const int MaxOutputSide = 1600;
    private const float WebpQuality = 80;

    // Skia can also decode GIF, BMP, ICO, HEIF, AVIF and more. Only these are accepted. SVG is not decoded at all.
    private static readonly HashSet<SKEncodedImageFormat> AcceptedFormats =
    [
        SKEncodedImageFormat.Jpeg,
        SKEncodedImageFormat.Png,
        SKEncodedImageFormat.Webp
    ];

    private static readonly SKSamplingOptions ResizeSampling = new(SKCubicResampler.Mitchell);

    public Task<Stream> ToWebpAsync(Stream image, CancellationToken cancellationToken) =>
        ProcessAsync(image, SKWebpEncoderCompression.Lossy, cancellationToken);

    // The same checks, resizing and metadata removal, but lossless: the preview of an AI-generated image is
    // compressed only once, when it is saved through ToWebpAsync (ADR 0008).
    public Task<Stream> ToLosslessWebpAsync(Stream image, CancellationToken cancellationToken) =>
        ProcessAsync(image, SKWebpEncoderCompression.Lossless, cancellationToken);

    private static async Task<Stream> ProcessAsync(Stream image, SKWebpEncoderCompression compression, CancellationToken cancellationToken)
    {
        // The controller has already limited the upload to MaxUploadBytes.
        using var input = new MemoryStream();
        await image.CopyToAsync(input, cancellationToken);

        using var data = SKData.CreateCopy(input.GetBuffer().AsSpan(0, (int)input.Length));

        // Reads the header only. Null for anything Skia does not recognise as an image.
        using var codec = SKCodec.Create(data)
            ?? throw new InvalidRecipeImageException("The file is not a JPEG, PNG or WebP image.");

        if (!AcceptedFormats.Contains(codec.EncodedFormat))
        {
            throw new InvalidRecipeImageException("The file is not a JPEG, PNG or WebP image.");
        }

        if (codec.Info.Width > MaxInputSide || codec.Info.Height > MaxInputSide)
        {
            throw new InvalidRecipeImageException($"The image can be at most {MaxInputSide} × {MaxInputSide} pixels.");
        }

        using var decoded = Decode(codec);
        using var resized = Resize(decoded);
        using var oriented = ApplyOrientation(resized, codec.EncodedOrigin);

        return Encode(oriented, compression);
    }

    // Decodes the first frame straight into sRGB. Phone photos are often Display P3, and the stored WebP carries
    // no colour profile of its own that browsers could rely on.
    private static SKBitmap Decode(SKCodec codec)
    {
        var info = new SKImageInfo(
            codec.Info.Width,
            codec.Info.Height,
            SKColorType.Rgba8888,
            SKAlphaType.Premul,
            SKColorSpace.CreateSrgb());

        var bitmap = new SKBitmap(info);
        var result = codec.GetPixels(info, bitmap.GetPixels());

        if (result != SKCodecResult.Success)
        {
            bitmap.Dispose();
            throw new InvalidRecipeImageException("The image file is damaged or incomplete.");
        }

        return bitmap;
    }

    // Shrinks so the longest side is at most MaxOutputSide. Never enlarges. The longest side is the same before
    // and after orientation, so resizing first is exact and makes the rotation cheaper.
    private static SKBitmap Resize(SKBitmap bitmap)
    {
        var longestSide = Math.Max(bitmap.Width, bitmap.Height);

        if (longestSide <= MaxOutputSide)
        {
            return bitmap.Copy();
        }

        var scale = (double)MaxOutputSide / longestSide;
        var width = Math.Max(1, (int)Math.Round(bitmap.Width * scale));
        var height = Math.Max(1, (int)Math.Round(bitmap.Height * scale));

        return bitmap.Resize(bitmap.Info.WithSize(width, height), ResizeSampling)
            ?? throw new InvalidOperationException("Skia could not resize the image.");
    }

    // Turns the pixels the way the EXIF orientation says, because the metadata that carries it is not kept.
    private static SKBitmap ApplyOrientation(SKBitmap bitmap, SKEncodedOrigin origin)
    {
        if (origin is SKEncodedOrigin.TopLeft)
        {
            return bitmap.Copy();
        }

        float w = bitmap.Width;
        float h = bitmap.Height;

        // x' = scaleX·x + skewX·y + transX, y' = skewY·x + scaleY·y + transY
        var (matrix, swapsSides) = origin switch
        {
            SKEncodedOrigin.TopRight => (new SKMatrix(-1, 0, w, 0, 1, 0, 0, 0, 1), false),
            SKEncodedOrigin.BottomRight => (new SKMatrix(-1, 0, w, 0, -1, h, 0, 0, 1), false),
            SKEncodedOrigin.BottomLeft => (new SKMatrix(1, 0, 0, 0, -1, h, 0, 0, 1), false),
            SKEncodedOrigin.LeftTop => (new SKMatrix(0, 1, 0, 1, 0, 0, 0, 0, 1), true),
            SKEncodedOrigin.RightTop => (new SKMatrix(0, -1, h, 1, 0, 0, 0, 0, 1), true),
            SKEncodedOrigin.RightBottom => (new SKMatrix(0, -1, h, -1, 0, w, 0, 0, 1), true),
            SKEncodedOrigin.LeftBottom => (new SKMatrix(0, 1, 0, -1, 0, w, 0, 0, 1), true),
            _ => (SKMatrix.Identity, false)
        };

        var info = swapsSides ? bitmap.Info.WithSize(bitmap.Height, bitmap.Width) : bitmap.Info;
        var oriented = new SKBitmap(info);

        using var canvas = new SKCanvas(oriented);
        canvas.Clear(SKColors.Transparent);
        canvas.SetMatrix(matrix);
        canvas.DrawBitmap(bitmap, 0, 0);

        return oriented;
    }

    // WebP at quality 80, lossy unless asked. Skia writes no EXIF or XMP, so metadata such as GPS position is gone.
    private static MemoryStream Encode(SKBitmap bitmap, SKWebpEncoderCompression compression)
    {
        using var pixels = bitmap.PeekPixels();
        using var webp = pixels.Encode(new SKWebpEncoderOptions(compression, WebpQuality))
            ?? throw new InvalidOperationException("Skia could not encode the image as WebP.");

        var output = new MemoryStream();
        webp.SaveTo(output);
        output.Position = 0;

        return output;
    }
}
