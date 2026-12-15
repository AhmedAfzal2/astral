import { SkCanvas, SkFont, SkPaint } from "@shopify/react-native-skia";
import { StarCatalog } from "../../catalog/starReader";
import { MAX_STARS } from "../config";
import { ProjectedStar } from "../types";

const MAX_LABELS = 24;
const LABEL_PAD = 2;

// reused across frames on the UI thread
const labelBoxes = new Float32Array(MAX_LABELS * 4); // [left, top, right, bottom] per placed label
const labelWidths = new Float32Array(MAX_STARS); // measured once per star, 0 = not measured yet

// Created ONCE per frame. `count` lives here because worklets can't persist
// changes to a captured `let` between calls.
export interface LabelFrame {
  catalog: StarCatalog;
  canvas: SkCanvas;
  paint: SkPaint;
  font: SkFont;
  fontSize: number;
  magLimit: number;
  boxes: Float32Array;
  widths: Float32Array;
  count: number; // labels placed so far this frame
}

export function createLabelFrameWorklet(
  catalog: StarCatalog,
  canvas: SkCanvas,
  paint: SkPaint,
  font: SkFont,
  magLimit: number,
): LabelFrame {
  "worklet";
  return {
    catalog,
    canvas,
    paint,
    font,
    fontSize: font.getSize(),
    magLimit,
    boxes: labelBoxes,
    widths: labelWidths,
    count: 0,
  };
}

function measureTextWorklet(font: SkFont, text: string): number {
  "worklet";
  const widths = font.getGlyphWidths(font.getGlyphIDs(text));
  let sum = 0;
  for (let k = 0; k < widths.length; k++) sum += widths[k];
  return sum;
}

function overlapsPlacedWorklet(
  lf: LabelFrame,
  left: number,
  top: number,
  right: number,
  bottom: number,
): boolean {
  "worklet";
  const { boxes, count } = lf;
  for (let k = 0; k < count * 4; k += 4) {
    if (
      left < boxes[k + 2] &&
      right > boxes[k] &&
      top < boxes[k + 3] &&
      bottom > boxes[k + 1]
    )
      return true;
  }
  return false;
}

const FADE_BAND = 0.4;

/**
 * Draws the label for star `i` unless the star isn't drawn, is too faint, or the
 * label would overlap one already placed this frame. Stars must be visited
 * brightest-first so the brighter star wins a collision.
 */
export function tryPlaceLabelWorklet(
  lf: LabelFrame,
  i: number,
  star: ProjectedStar,
): void {
  "worklet";
  const { catalog, boxes, widths, fontSize } = lf;
  const { x, y, radius } = star;

  if (radius <= 0 || lf.count >= MAX_LABELS) return;

  const lx = x + radius + 4;

  let name: string | undefined;
  let w = widths[i];
  if (w === 0) {
    name = catalog.getNameWorklet(i);
    w = widths[i] = measureTextWorklet(lf.font, name);
  }

  const left = lx - LABEL_PAD;
  const right = lx + w + LABEL_PAD;
  const top = y - fontSize * 0.8 - LABEL_PAD; // y is the baseline, so most of the box is above it
  const bottom = y + fontSize * 0.25 + LABEL_PAD;

  if (overlapsPlacedWorklet(lf, left, top, right, bottom)) return;

  const o = lf.count * 4;
  boxes[o] = left;
  boxes[o + 1] = top;
  boxes[o + 2] = right;
  boxes[o + 3] = bottom;
  lf.count++;

  if (name === undefined) name = catalog.getNameWorklet(i);
  const margin = lf.magLimit - catalog.mags[i];
  if (margin > 0) lf.paint.setAlphaf(Math.min(0.5, margin / FADE_BAND));

  lf.canvas.drawText(name, lx, y, lf.paint, lf.font);
}
