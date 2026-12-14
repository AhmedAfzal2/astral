// This file is very optimized so the code is difficult to read
import { SkFont, Skia } from "@shopify/react-native-skia";
import { StarCatalog } from "../../catalog/starReader";
import { getDisplayMagLimitWorklet, getLabelMagLimitWorklet } from "../config";
import { Paths, ScratchPaths } from "../hooks/useSkyPaths";
import { EqjCameraBasis, ProjectedStar } from "../types";

// TODO: try to get actual number of max stars
const DEG2RAD = Math.PI / 180;
const MAX_STARS = 10000;

// Reused across frames on the UI thread (only needed for constellation line endpoints)
const xsBuf = new Float32Array(MAX_STARS);
const ysBuf = new Float32Array(MAX_STARS);

const MAX_LABELS = 32;
const LABEL_PAD = 2;
const labelBoxes = new Float32Array(MAX_LABELS * 4); // [left, top, right, bottom] per placed label
const labelWidths = new Float32Array(MAX_STARS); // measured once per star, 0 = not measured yet

function overlapsPlacedWorklet(
  left: number,
  top: number,
  right: number,
  bottom: number,
  count: number,
): boolean {
  "worklet";
  for (let k = 0; k < count * 4; k += 4) {
    if (
      left < labelBoxes[k + 2] &&
      right > labelBoxes[k] &&
      top < labelBoxes[k + 3] &&
      bottom > labelBoxes[k + 1]
    ) {
      return true;
    }
  }
  return false;
}

// Created ONCE per frame (not per star) — keeps helper signatures to 3 args
interface ProjectionFrame {
  f: EqjCameraBasis["f"];
  r: EqjCameraBasis["r"];
  u: EqjCameraBasis["u"];
  cx: number;
  cy: number;
  focalPx: number;
  maxX: number;
  maxY: number;
  maxMag: number;
  radiusScale: number;
  fov: number;
}

/**
 * Projects a single star to x, y coords. Runs once for every star, every frame
 */
function projectStarWorklet(
  vx: number,
  vy: number,
  vz: number,
  mag: number,
  isConstellation: boolean,
  frame: ProjectionFrame,
  out: ProjectedStar,
): boolean {
  "worklet";
  const { f, r, u, cx, cy, focalPx, maxX, maxY, maxMag, radiusScale } = frame;
  const magMargin = maxMag - mag;

  if (magMargin <= 0 && !isConstellation) return false;

  const zCam = vx * f.x + vy * f.y + vz * f.z;
  const zCamCutoff = Math.max(
    0.1,
    Math.min(0.5, 0.5 - (frame.fov - 50) * 0.01),
  );
  if (zCam <= zCamCutoff) return false;

  const invZ = focalPx / zCam;
  const sx = cx + (vx * r.x + vy * r.y + vz * r.z) * invZ;
  if (!isConstellation && (sx < -20 || sx > maxX)) return false;

  const sy = cy - (vx * u.x + vy * u.y + vz * u.z) * invZ;
  if (!isConstellation && (sy < -20 || sy > maxY)) return false;

  out.x = sx;
  out.y = sy;

  if (magMargin > 0 && sx >= -20 && sx <= maxX && sy >= -20 && sy <= maxY) {
    const fade = Math.min(1, magMargin / 0.8);
    const rad = Math.max(0.9, Math.min(5.5, (6.6 - mag) * radiusScale)) * fade;
    out.radius = rad >= 0.35 ? rad : -1;
  } else out.radius = -1;

  return true;
}

/**
 * Builds the star paths to draw on the canvas. Runs once every frame.
 */
export function buildPathsWorklet(
  catalog: StarCatalog | null,
  eqjCamera: EqjCameraBasis,
  fov: number,
  sWidth: number,
  sHeight: number,
  scratch: ScratchPaths,
  labelFont: SkFont,
): Paths {
  "worklet";
  const { starBuilders, constellationBuilder, starOut } = scratch;

  for (let t = 0; t < starBuilders.length; t++) starBuilders[t].reset();
  constellationBuilder.reset();

  const labelCanvas = scratch.labelRecorder.beginRecording(
    Skia.XYWHRect(0, 0, sWidth, sHeight),
  );

  if (!catalog || sWidth <= 0 || sHeight <= 0)
    return {
      starPaths: starBuilders.map((b) => b.build()),
      constellationPath: constellationBuilder.build(),
      labelPicture: scratch.labelRecorder.finishRecordingAsPicture(),
    };

  const { easts, norths, ups } = catalog.skyVectors;
  const total = easts.length;
  const cx = sWidth * 0.5;
  const cy = sHeight * 0.5;

  const frame: ProjectionFrame = {
    f: eqjCamera.f,
    r: eqjCamera.r,
    u: eqjCamera.u,
    cx,
    cy,
    focalPx: cx / Math.tan(fov * DEG2RAD * 0.5),
    maxX: sWidth + 20,
    maxY: sHeight + 20,
    maxMag: getDisplayMagLimitWorklet(fov),
    radiusScale: 0.6 * Math.max(1, Math.min(1.5, 45 / fov)),
    fov,
  };

  const labelMagLimit = getLabelMagLimitWorklet(fov);
  const labelH = labelFont.getSize();
  let labelCount = 0;

  for (let i = 0; i < total; i++) {
    const isConstellation = catalog.isConstellationStar[i] === 1;
    const mag = catalog.mags[i];
    const visible = projectStarWorklet(
      easts[i],
      norths[i],
      ups[i],
      mag,
      isConstellation,
      frame,
      starOut,
    );

    const { x, y, radius } = starOut;

    if (!visible) {
      xsBuf[i] = NaN;
      continue;
    }

    // TODO: break here after sorted stars
    if (radius > 0 && mag < labelMagLimit && labelCount < MAX_LABELS) {
      const lx = x + radius + 4;

      let name: string | undefined;
      let w = labelWidths[i];
      if (w === 0) {
        name = catalog.getNameWorklet(i);
        w = labelWidths[i] = labelFont.getTextWidth(name);
      }

      const left = lx - LABEL_PAD;
      const right = lx + w + LABEL_PAD;
      const top = y - labelH * 0.8 - LABEL_PAD; // y is the baseline, so most of the box is above it
      const bottom = y + labelH * 0.25 + LABEL_PAD;

      if (!overlapsPlacedWorklet(left, top, right, bottom, labelCount)) {
        const o = labelCount * 4;
        labelBoxes[o] = left;
        labelBoxes[o + 1] = top;
        labelBoxes[o + 2] = right;
        labelBoxes[o + 3] = bottom;
        labelCount++;

        if (name === undefined) name = catalog.getNameWorklet(i);
        labelCanvas.drawText(name, lx, y, scratch.labelPaint, labelFont);
      }
    }

    xsBuf[i] = x;
    ysBuf[i] = y;

    if (radius > 0) starBuilders[catalog.tints[i]].addCircle(x, y, radius);
  }

  // Draw constellation segments using xsBuf / ysBuf
  const lines = catalog.lines;
  for (let j = 0; j < lines.length; j += 2) {
    const a = lines[j];
    const b = lines[j + 1];
    const ax = xsBuf[a];
    const bx = xsBuf[b];
    if (ax === ax && bx === bx) {
      // Fast NaN check (NaN !== NaN)
      constellationBuilder.moveTo(ax, ysBuf[a]);
      constellationBuilder.lineTo(bx, ysBuf[b]);
    }
  }

  return {
    starPaths: starBuilders.map((b) => b.build()),
    constellationPath: constellationBuilder.build(),
    labelPicture: scratch.labelRecorder.finishRecordingAsPicture(),
  };
}
