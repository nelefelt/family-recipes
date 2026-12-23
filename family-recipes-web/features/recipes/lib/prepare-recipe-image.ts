// The longest side the API stores (ADR 0003). Larger photos are shrunk here, so a phone uploads a few
// hundred kilobytes instead of a camera original. The API checks and re-encodes whatever arrives.
const maxSide = 1600;
const jpegQuality = 0.9;

export class RecipeImageReadError extends Error {
  constructor(cause?: unknown) {
    super("Bilden kunde inte läsas. Välj en JPEG-, PNG- eller WebP-bild.", { cause });
    this.name = "RecipeImageReadError";
  }
}

// Decodes the file, applies its EXIF rotation, shrinks it, and encodes a JPEG. JPEG, because every browser
// can encode it; the API turns it into WebP. Throws RecipeImageReadError for files the browser cannot decode,
// such as HEIC outside Safari.
export const prepareRecipeImage = async (file: File): Promise<Blob> => {
  let bitmap: ImageBitmap;

  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch (error) {
    throw new RecipeImageReadError(error);
  }

  try {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext("2d");
    if (context === null) {
      throw new RecipeImageReadError();
    }

    // JPEG has no transparency, so transparent PNG areas become white instead of black.
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", jpegQuality));
    if (blob === null) {
      throw new RecipeImageReadError();
    }

    return blob;
  } finally {
    bitmap.close();
  }
};
