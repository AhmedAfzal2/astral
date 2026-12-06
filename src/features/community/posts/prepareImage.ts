import { ImageManipulator, type ImageRef, SaveFormat } from "expo-image-manipulator";

/** A JPEG ready to upload. */
export type PreparedImage = { bytes: Uint8Array; width: number; height: number };

/** Longest edge of the full image, and of the smaller copy shown in the feed. */
const FULL_EDGE = 2048;
const PREVIEW_EDGE = 1080;

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function saveScaled(source: ImageRef, maxEdge: number, compress: number): Promise<PreparedImage> {
  const context = ImageManipulator.manipulate(source);
  let scaled: ImageRef | null = null;
  try {
    if (Math.max(source.width, source.height) > maxEdge) {
      context.resize(source.width >= source.height ? { width: maxEdge, height: null } : { width: null, height: maxEdge });
    }
    scaled = await context.renderAsync();
    const saved = await scaled.saveAsync({ format: SaveFormat.JPEG, compress, base64: true });
    if (!saved.base64) throw new Error("The image could not be read.");
    return { bytes: base64ToBytes(saved.base64), width: saved.width, height: saved.height };
  } finally {
    scaled?.release();
    context.release();
  }
}

/**
 * Makes the full image (up to 2048 px) and the feed preview (up to 1080 px) from a photo on the
 * phone. Both are JPEGs, whatever the original format (HEIC, PNG, ...), and keep the photo's
 * orientation.
 */
export async function prepareImages(uri: string): Promise<{ full: PreparedImage; preview: PreparedImage }> {
  const context = ImageManipulator.manipulate(uri);
  let original: ImageRef | null = null;
  try {
    original = await context.renderAsync();
    const full = await saveScaled(original, FULL_EDGE, 0.9);
    const preview = await saveScaled(original, PREVIEW_EDGE, 0.8);
    return { full, preview };
  } finally {
    original?.release();
    context.release();
  }
}
