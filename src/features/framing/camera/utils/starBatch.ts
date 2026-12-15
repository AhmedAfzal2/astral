import { Skia, SkRect, SkRSXform } from "@shopify/react-native-skia";
import {
  LUMINANCE_LEVELS,
  STAR_LEVELS,
  STAR_RADII,
  STAR_STEPS_PER_MAG,
} from "../config";
import { CELL_RADIUS, createStarSpriteRects } from "./starSheet";

/** Props for <Atlas>. Both arrays always have the same length */
export interface StarSprites {
  transforms: SkRSXform[];
  sprites: SkRect[];
}

/**
 * Collects the stars to draw without allocating anything per frame.
 *
 * Frames alternate between two pairs of arrays, so the array reference changes every
 * frame and Reanimated notices the update. Both pairs point to the same pooled
 * transforms, which is safe because Skia copies the values out on every update.
 */
export interface StarBatch {
  spriteRects: SkRect[];
  pool: SkRSXform[]; // grows to the most stars ever shown at once
  buffers: StarSprites[];
  active: number;
  count: number; // stars added so far this frame
}

export function createStarBatch(): StarBatch {
  return {
    spriteRects: createStarSpriteRects(),
    pool: [],
    buffers: [
      { transforms: [], sprites: [] },
      { transforms: [], sprites: [] },
    ],
    active: 0,
    count: 0,
  };
}

export function beginStarBatchWorklet(batch: StarBatch): void {
  "worklet";
  batch.active = 1 - batch.active;
  batch.count = 0;
}

/**
 * Adds one star and returns the radius of its glow.
 * magMargin = how much brighter the star is than the faintest one drawn
 */
export function addStarWorklet(
  batch: StarBatch,
  x: number,
  y: number,
  magMargin: number,
  tint: number,
): number {
  "worklet";
  const step = Math.floor(magMargin * STAR_STEPS_PER_MAG);
  const radius = STAR_RADII[step];
  const scale = radius / CELL_RADIUS;
  const rect = batch.spriteRects[tint * LUMINANCE_LEVELS + STAR_LEVELS[step]];

  const { pool } = batch;
  const { transforms, sprites } = batch.buffers[batch.active];
  const n = batch.count++;

  // the transform places the top left corner of the sprite
  if (n < pool.length) pool[n].set(scale, 0, x - radius, y - radius);
  else pool.push(Skia.RSXform(scale, 0, x - radius, y - radius));

  if (n < transforms.length) {
    sprites[n] = rect; // transforms[n] is already pool[n]
  } else {
    transforms.push(pool[n]);
    sprites.push(rect);
  }
  return radius;
}

/** Drops what is left over from a previous frame that had more stars */
export function finishStarBatchWorklet(batch: StarBatch): StarSprites {
  "worklet";
  const buffer = batch.buffers[batch.active];
  if (buffer.transforms.length > batch.count) {
    buffer.transforms.length = batch.count;
    buffer.sprites.length = batch.count;
  }
  return buffer;
}
