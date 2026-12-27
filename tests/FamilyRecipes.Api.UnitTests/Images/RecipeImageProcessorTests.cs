using System.Text;
using FamilyRecipes.Api.Exceptions;
using FamilyRecipes.Api.Images;
using SkiaSharp;

namespace FamilyRecipes.Api.UnitTests.Images;

// Runs the real Skia native library, so in CI these also prove that it loads on Linux.
public sealed class RecipeImageProcessorTests
{
    private readonly RecipeImageProcessor _sut = new();

    [Fact]
    public async Task ToWebpAsync_JpegWithOrientationAndGps_TurnsThePixelsAndDropsAllMetadata()
    {
        // Stored landscape: red left half, blue right half. Orientation 6 means "turn 90° clockwise to view".
        var jpeg = WithExif(TwoColourImage(40, 20, SKEncodedImageFormat.Jpeg), orientation: 6);

        var output = await ProcessAsync(jpeg);

        AssertLossyWebp(output);
        Assert.False(Contains(output, "Exif"), "EXIF must not survive.");
        Assert.False(Contains(output, "EXIF"), "No EXIF chunk.");
        Assert.False(Contains(output, "XMP "), "No XMP chunk.");

        using var result = SKBitmap.Decode(output);
        Assert.Equal(20, result.Width);
        Assert.Equal(40, result.Height);
        // After turning clockwise, the left (red) half is on top.
        AssertCloseTo(SKColors.Red, result.GetPixel(10, 5));
        AssertCloseTo(SKColors.Blue, result.GetPixel(10, 35));
    }

    // The stored image is 40 × 20 with a red top-left quadrant. Each EXIF orientation must put it where a viewer
    // would see it: mirrors keep the size, the four transposed orientations swap width and height.
    [Theory]
    [InlineData(1, 40, 20, "top-left")]
    [InlineData(2, 40, 20, "top-right")]
    [InlineData(3, 40, 20, "bottom-right")]
    [InlineData(4, 40, 20, "bottom-left")]
    [InlineData(5, 20, 40, "top-left")]
    [InlineData(6, 20, 40, "top-right")]
    [InlineData(7, 20, 40, "bottom-right")]
    [InlineData(8, 20, 40, "bottom-left")]
    public async Task ToWebpAsync_EveryExifOrientation_IsApplied(
        ushort orientation, int expectedWidth, int expectedHeight, string redCorner)
    {
        var jpeg = WithExif(RedQuadrantImage(40, 20), orientation);

        using var result = SKBitmap.Decode(await ProcessAsync(jpeg));

        Assert.Equal(expectedWidth, result.Width);
        Assert.Equal(expectedHeight, result.Height);
        var (left, top) = (result.Width / 4, result.Height / 4);
        var (right, bottom) = (result.Width * 3 / 4, result.Height * 3 / 4);
        var (redX, redY) = redCorner switch
        {
            "top-left" => (left, top),
            "top-right" => (right, top),
            "bottom-right" => (right, bottom),
            _ => (left, bottom)
        };
        AssertCloseTo(SKColors.Red, result.GetPixel(redX, redY));
        // The opposite corner is blue.
        AssertCloseTo(SKColors.Blue, result.GetPixel(result.Width - 1 - redX, result.Height - 1 - redY));
    }

    [Fact]
    public async Task ToWebpAsync_LargePng_ShrinksTheLongestSideTo1600AndKeepsTheAspectRatio()
    {
        var output = await ProcessAsync(TwoColourImage(3000, 2000, SKEncodedImageFormat.Png));

        AssertLossyWebp(output);
        using var result = SKBitmap.Decode(output);
        Assert.Equal(1600, result.Width);
        Assert.Equal(1067, result.Height);
    }

    [Fact]
    public async Task ToWebpAsync_SmallImage_IsNotEnlarged()
    {
        var output = await ProcessAsync(TwoColourImage(100, 50, SKEncodedImageFormat.Png));

        using var result = SKBitmap.Decode(output);
        Assert.Equal(100, result.Width);
        Assert.Equal(50, result.Height);
    }

    [Fact]
    public async Task ToWebpAsync_Webp_IsAcceptedAndReEncoded()
    {
        var output = await ProcessAsync(TwoColourImage(64, 64, SKEncodedImageFormat.Webp));

        AssertLossyWebp(output);
    }

    [Fact]
    public async Task ToWebpAsync_ImageWiderThan4096Pixels_IsRejected()
    {
        var exception = await Assert.ThrowsAsync<InvalidRecipeImageException>(
            () => ProcessAsync(TwoColourImage(4097, 2, SKEncodedImageFormat.Png)));

        Assert.Contains("4096", exception.Message);
    }

    [Fact]
    public async Task ToWebpAsync_ImageOfExactly4096Pixels_IsAccepted()
    {
        var output = await ProcessAsync(TwoColourImage(4096, 2, SKEncodedImageFormat.Png));

        using var result = SKBitmap.Decode(output);
        Assert.Equal(1600, result.Width);
    }

    [Theory]
    [InlineData("svg")]
    [InlineData("gif")]
    [InlineData("text")]
    [InlineData("empty")]
    public async Task ToWebpAsync_FileThatIsNotJpegPngOrWebp_IsRejected(string kind)
    {
        byte[] file = kind switch
        {
            "svg" => Encoding.UTF8.GetBytes(
                """<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>"""),
            // A valid 1×1 GIF. Skia can decode it, so this proves the allowlist, not the decoder.
            "gif" => Convert.FromBase64String("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"),
            "text" => Encoding.UTF8.GetBytes("not an image"),
            _ => []
        };

        await Assert.ThrowsAsync<InvalidRecipeImageException>(() => ProcessAsync(file));
    }

    [Fact]
    public async Task ToWebpAsync_TruncatedJpeg_IsRejected()
    {
        var jpeg = TwoColourImage(400, 400, SKEncodedImageFormat.Jpeg);

        await Assert.ThrowsAsync<InvalidRecipeImageException>(() => ProcessAsync(jpeg[..(jpeg.Length / 2)]));
    }

    // The preview of an AI-generated image (ADR 0008): lossless, so saving it later is its only lossy step.
    [Fact]
    public async Task ToLosslessWebpAsync_KeepsEveryPixelAndDropsMetadata()
    {
        var png = TwoColourImage(40, 20, SKEncodedImageFormat.Png);

        var output = await ProcessAsync(png, lossless: true);

        Assert.Equal("RIFF", Encoding.ASCII.GetString(output, 0, 4));
        Assert.Equal("WEBP", Encoding.ASCII.GetString(output, 8, 4));
        Assert.True(Contains(output, "VP8L"), "Expected a lossless VP8L chunk.");
        Assert.False(Contains(output, "EXIF") || Contains(output, "XMP "), "No metadata chunks.");
        using var result = SKBitmap.Decode(output);
        Assert.Equal(SKColors.Red, result.GetPixel(0, 0));
        Assert.Equal(SKColors.Blue, result.GetPixel(39, 19));
    }

    [Fact]
    public async Task ToLosslessWebpAsync_ShrinksALargeImageLikeAnUpload()
    {
        var png = TwoColourImage(2048, 1024, SKEncodedImageFormat.Png);

        using var result = SKBitmap.Decode(await ProcessAsync(png, lossless: true));

        Assert.Equal(RecipeImageProcessor.MaxOutputSide, result.Width);
        Assert.Equal(800, result.Height);
    }

    [Fact]
    public async Task ToLosslessWebpAsync_RejectsAFileThatIsNotAnImage()
    {
        await Assert.ThrowsAsync<InvalidRecipeImageException>(() => ProcessAsync("not an image"u8.ToArray(), lossless: true));
    }

    private async Task<byte[]> ProcessAsync(byte[] file, bool lossless = false)
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        await using var output = lossless
            ? await _sut.ToLosslessWebpAsync(new MemoryStream(file), cancellationToken)
            : await _sut.ToWebpAsync(new MemoryStream(file), cancellationToken);
        using var copy = new MemoryStream();
        await output.CopyToAsync(copy, TestContext.Current.CancellationToken);
        return copy.ToArray();
    }

    // Left half red, right half blue, so a rotation or flip shows in the pixels.
    private static byte[] TwoColourImage(int width, int height, SKEncodedImageFormat format)
    {
        using var bitmap = new SKBitmap(width, height);
        using (var canvas = new SKCanvas(bitmap))
        {
            using var red = new SKPaint { Color = SKColors.Red };
            using var blue = new SKPaint { Color = SKColors.Blue };
            canvas.DrawRect(0, 0, width / 2f, height, red);
            canvas.DrawRect(width / 2f, 0, width - width / 2f, height, blue);
        }

        using var data = bitmap.Encode(format, 95);
        return data.ToArray();
    }

    // Blue with a red top-left quadrant, so every flip and rotation is distinguishable.
    private static byte[] RedQuadrantImage(int width, int height)
    {
        using var bitmap = new SKBitmap(width, height);
        using (var canvas = new SKCanvas(bitmap))
        {
            canvas.Clear(SKColors.Blue);
            using var red = new SKPaint { Color = SKColors.Red };
            canvas.DrawRect(0, 0, width / 2f, height / 2f, red);
        }

        using var data = bitmap.Encode(SKEncodedImageFormat.Jpeg, 95);
        return data.ToArray();
    }

    // Inserts an APP1 EXIF segment right after the JPEG's start marker, with an orientation and a GPS latitude,
    // the kind of metadata a phone writes. Skia cannot write EXIF itself.
    private static byte[] WithExif(byte[] jpeg, ushort orientation)
    {
        var tiff = new List<byte>();
        void U16(int value) => tiff.AddRange([(byte)(value >> 8), (byte)value]);
        void U32(int value) => tiff.AddRange([(byte)(value >> 24), (byte)(value >> 16), (byte)(value >> 8), (byte)value]);

        tiff.AddRange("MM"u8.ToArray());
        U16(42);
        U32(8);

        // IFD0 at offset 8: Orientation and a pointer to the GPS IFD. 2 + 2 × 12 + 4 = 30 bytes.
        U16(2);
        U16(0x0112); U16(3); U32(1); U16(orientation); U16(0);
        U16(0x8825); U16(4); U32(1); U32(8 + 30);
        U32(0);

        // GPS IFD: GPSLatitudeRef = "N".
        U16(1);
        U16(0x0001); U16(2); U32(2); tiff.AddRange([(byte)'N', 0, 0, 0]);
        U32(0);

        var payload = "Exif\0\0"u8.ToArray().Concat(tiff).ToArray();
        var segmentLength = payload.Length + 2;
        byte[] app1 = [0xFF, 0xE1, (byte)(segmentLength >> 8), (byte)segmentLength, .. payload];

        return [.. jpeg[..2], .. app1, .. jpeg[2..]];
    }

    private static void AssertLossyWebp(byte[] file)
    {
        Assert.Equal("RIFF", Encoding.ASCII.GetString(file, 0, 4));
        Assert.Equal("WEBP", Encoding.ASCII.GetString(file, 8, 4));
        Assert.True(Contains(file, "VP8 "), "Expected a lossy VP8 chunk.");
    }

    private static bool Contains(byte[] file, string ascii) =>
        file.AsSpan().IndexOf(Encoding.ASCII.GetBytes(ascii)) >= 0;

    private static void AssertCloseTo(SKColor expected, SKColor actual)
    {
        const int tolerance = 40;
        Assert.True(
            Math.Abs(expected.Red - actual.Red) <= tolerance &&
            Math.Abs(expected.Green - actual.Green) <= tolerance &&
            Math.Abs(expected.Blue - actual.Blue) <= tolerance,
            $"Expected about {expected}, got {actual}.");
    }
}
