import {
  AlphaType,
  ColorType,
  Skia,
  SkImage,
  SkRect,
} from "@shopify/react-native-skia";
import { getLevelAlpha, LUMINANCE_LEVELS, TINT_COLORS } from "../config";

// One glow per tint (rows) and luminance level (columns). Colors are baked in because
// passing a color per star to <Atlas> is much slower than picking a sprite.

const CELL_SIZE = 32;
export const CELL_RADIUS = CELL_SIZE / 2;

// Tight solid core + sharp drop-off + subtle outer halo (Stellarium-style PSF)
const GLOW_STOPS: readonly (readonly [number, number])[] = [
  [0.0, 1.0],
  [0.28, 1.0], // flat, solid pinpoint core (not a soft pyramid)
  [0.42, 0.55], // steep shoulder
  [0.62, 0.16], // faint inner halo
  [0.85, 0.03], // whisper-thin outer glow
  [1.0, 0.0],
];

function getGlow(distance: number): number {
  if (distance >= 1) return 0;
  if (distance <= 0) return 1;

  for (let i = 1; i < GLOW_STOPS.length; i++) {
    const [d1, b1] = GLOW_STOPS[i];
    if (distance <= d1) {
      const [d0, b0] = GLOW_STOPS[i - 1];
      const t = (distance - d0) / (d1 - d0);
      return b0 + (b1 - b0) * t;
    }
  }
  return 0;
}

export function createStarSheet(): SkImage | null {
  const width = CELL_SIZE * LUMINANCE_LEVELS;
  const height = CELL_SIZE * TINT_COLORS.length;
  const pixels = new Uint8Array(width * height * 4);
  const tints = TINT_COLORS.map((color) => Skia.Color(color));

  for (let y = 0; y < height; y++) {
    const tint = tints[Math.floor(y / CELL_SIZE)];
    const dy = (y % CELL_SIZE) + 0.5 - CELL_RADIUS;

    for (let x = 0; x < width; x++) {
      const dx = (x % CELL_SIZE) + 0.5 - CELL_RADIUS;
      const levelAlpha = getLevelAlpha(Math.floor(x / CELL_SIZE));
      const glow = getGlow(Math.hypot(dx, dy) / CELL_RADIUS);

      // Keep core opaque on medium/bright stars; only fade core on the faintest levels
      const coreBoost = glow > 0.7 ? Math.min(1, levelAlpha * 2.2) : levelAlpha;
      const alpha = glow * coreBoost;

      // Blend core toward pure white so the star reads as a bright point with a colored halo
      const whiteMix = glow > 0.65 ? (glow - 0.65) * 2.2 : 0; // 0..0.77 toward white
      const r = tint[0] + (1 - tint[0]) * whiteMix;
      const g = tint[1] + (1 - tint[1]) * whiteMix;
      const b = tint[2] + (1 - tint[2]) * whiteMix;

      const o = (y * width + x) * 4;
      pixels[o] = Math.round(r * alpha * 255);
      pixels[o + 1] = Math.round(g * alpha * 255);
      pixels[o + 2] = Math.round(b * alpha * 255);
      pixels[o + 3] = Math.round(alpha * 255);
    }
  }

  return Skia.Image.MakeImage(
    {
      width,
      height,
      alphaType: AlphaType.Premul,
      colorType: ColorType.RGBA_8888,
    },
    Skia.Data.fromBytes(pixels),
    width * 4,
  );
}

/** Where each sprite is in the sheet: index = tint * LUMINANCE_LEVELS + level */
export function createStarSpriteRects(): SkRect[] {
  return TINT_COLORS.flatMap((_, tint) =>
    Array.from({ length: LUMINANCE_LEVELS }, (_, level) =>
      Skia.XYWHRect(level * CELL_SIZE, tint * CELL_SIZE, CELL_SIZE, CELL_SIZE),
    ),
  );
}
