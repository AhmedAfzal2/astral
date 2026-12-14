import { MAX_STARS } from "../config";
import { ScratchPaths } from "../hooks/useSkyPaths";

// Screen position of every star this frame (NaN = not projected).
// Written by the main star loop, read when building the line segments.
export const xsBuf = new Float32Array(MAX_STARS);
export const ysBuf = new Float32Array(MAX_STARS);

export function addConstellationLinesWorklet(
  lines: Uint16Array,
  xs: Float32Array,
  ys: Float32Array,
  builder: ScratchPaths["constellationBuilder"],
): void {
  "worklet";
  for (let j = 0; j < lines.length; j += 2) {
    const a = lines[j];
    const b = lines[j + 1];
    const ax = xs[a];
    const bx = xs[b];
    if (ax === ax && bx === bx) {
      // Fast NaN check (NaN !== NaN)
      builder.moveTo(ax, ys[a]);
      builder.lineTo(bx, ys[b]);
    }
  }
}
