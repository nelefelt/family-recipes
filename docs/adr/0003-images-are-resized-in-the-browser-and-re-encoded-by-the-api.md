# Images are resized in the browser and re-encoded by the API

The browser shrinks and compresses a photo before upload, so a phone sends a few hundred kilobytes instead of a 3–8 MB camera original. The API then decides what is stored. It reads only the image header first and rejects a file that is too large, has too many pixels or is not an allowed format (judged by content, not by file name or `Content-Type`; never SVG). Only then does it decode the image, apply its rotation, strip all metadata (including GPS position), and re-encode it to one fixed format and maximum size. The stored blob is always the API's output, never the uploaded file.

This keeps the rule the API already follows for recipes: client validation is for a quick response, and the API is the authority. Metadata removal does not depend on web code that a later change could bypass, and it is covered by the API's tests with real image files.

The API uses SkiaSharp, the .NET binding for Skia, Google's graphics engine in Chrome and Android. It is MIT-licensed and needs no license key. Skia's decoders are heavily fuzzed, which matters because they parse files from outside. SkiaSharp ships a native library: the API references `SkiaSharp.NativeAssets.Linux.NoDependencies`, which needs no extra system packages on Linux App Service. The tests run on Linux in CI, so a missing native library fails a pull request, not production. Two things Skia does not do for us are written in the API: turning the pixels by the EXIF orientation, and only accepting JPEG, PNG and WebP, since Skia also decodes GIF, BMP, HEIF and more.

## Considered Options

- **Browser only.** No new dependency, but the guarantees about size, format and metadata would live only in the web app.
- **API only.** One place for the logic, but phones would upload 3–8 MB originals over mobile networks, and the API would decode images of about 24 megapixels on the B1 plan it shares with the web app.
- **SixLabors.ImageSharp 4.** Fully managed and the simplest code. Rejected because every build that references it needs a Six Labors license key. The free community key must be applied for and renewed, and a lapsed key fails the Release build in `package`, which a rarely touched family project is likely to hit. The license terms have also changed twice.
- **SixLabors.ImageSharp 3.1.** No license key, but it is the previous major version. Fixes from 3.2 onward need a key, so the decoder for files from outside would be frozen.
