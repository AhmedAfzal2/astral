import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, type ImageRef, SaveFormat } from "expo-image-manipulator";

/** A JPEG ready to upload. */
export type PreparedImage = { bytes: Uint8Array; width: number; height: number };

/** Longest edge of the full image, and of the smaller copy shown in the feed. */
const FULL_EDGE = 2048;
const PREVIEW_EDGE = 1080;
/** Edge of a profile photo, enough for the largest place it is shown on a sharp screen. */
const AVATAR_EDGE = 512;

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
 * Makes a square profile photo (up to 512 px) from a photo on the phone, cropped from the
 * middle if it isn't square already.
 */
export async function prepareAvatar(uri: string): Promise<PreparedImage> {
  const loading = ImageManipulator.manipulate(uri);
  let original: ImageRef | null = null;
  let cropping: ReturnType<typeof ImageManipulator.manipulate> | null = null;
  let square: ImageRef | null = null;
  try {
    original = await loading.renderAsync();
    const edge = Math.min(original.width, original.height);
    cropping = ImageManipulator.manipulate(original).crop({
      originX: Math.floor((original.width - edge) / 2),
      originY: Math.floor((original.height - edge) / 2),
      width: edge,
      height: edge,
    });
    square = await cropping.renderAsync();
    return await saveScaled(square, AVATAR_EDGE, 0.85);
  } finally {
    square?.release();
    cropping?.release();
    original?.release();
    loading.release();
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

/** Opens the phone's gallery. Null if the user goes back without choosing. */
export async function choosePhoto(): Promise<{ uri: string; width: number; height: number } | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: "images", quality: 1, exif: false });
  if (result.canceled) return null;
  const { uri, width, height } = result.assets[0];
  return { uri, width, height };
}
