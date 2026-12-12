import { Skia, SkPath } from "@shopify/react-native-skia";
import { EqjCameraBasis, StarCatalog } from "../../types";

const TINT_COLORS = ["#9bb0ff", "#cad7ff", "#f8f7ff", "#ffe2a8", "#ffb27a"];

// TODO: try to get actual number of max stars
const DEG2RAD = Math.PI / 180;
const MAX_FOV = 90;
const MAX_STARS = 10000;

// Reused across frames on the UI thread (only needed for constellation line endpoints)
const xsBuf = new Float32Array(MAX_STARS);
const ysBuf = new Float32Array(MAX_STARS);

export interface LabelStar {
  index: number;
  x: number;
  y: number;
  text: string;
}

export interface Paths {
  starPaths: SkPath[];
  constellationPath: SkPath;
  labelStars: LabelStar[];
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
}

// Reused scratch output — zero heap allocations inside the 9,000-star loop
interface ProjectedStar {
  x: number;
  y: number;
  radius: number; // -1 if off-screen or too dim to draw as a dot
}

function getMagnitudeLimitWorklet(fovDeg: number): number {
  "worklet";
  const t = Math.max(0, Math.min(1, (MAX_FOV - fovDeg) / (MAX_FOV - 15)));
  return 4.2 + t * (6.5 - 4.2);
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
  if (zCam <= 0.5) return false;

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
): Paths {
  "worklet";
  const starBuilders = TINT_COLORS.map(() => Skia.PathBuilder.Make());
  const labelStars: LabelStar[] = [];

  if (!catalog || sWidth <= 0 || sHeight <= 0)
    return { starPaths: [], constellationPath: Skia.Path.Make(), labelStars };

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
    maxMag: getMagnitudeLimitWorklet(fov),
    radiusScale: 0.6 * Math.max(1, Math.min(1.5, 45 / fov)),
  };

  const starOut: ProjectedStar = { x: 0, y: 0, radius: -1 };

  for (let i = 0; i < total; i++) {
    const isConstellation = catalog.isConstellationStar[i] === 1;
    const visible = projectStarWorklet(
      easts[i],
      norths[i],
      ups[i],
      catalog.mags[i],
      isConstellation,
      frame,
      starOut,
    );

    if (!visible) {
      xsBuf[i] = NaN;
      continue;
    }

    xsBuf[i] = starOut.x;
    ysBuf[i] = starOut.y;

    if (starOut.radius > 0) {
      starBuilders[catalog.tints[i]].addCircle(
        starOut.x,
        starOut.y,
        starOut.radius,
      );
    }
  }

  // Draw constellation segments using xsBuf / ysBuf
  const lines = catalog.lines;
  const constellationBuilder = Skia.PathBuilder.Make();
  for (let j = 0; j < lines.length; j += 2) {
    const a = lines[j];
    const b = lines[j + 1];
    const ax = xsBuf[a];
    const bx = xsBuf[b];
    if (ax === ax && bx === bx) {
      // Fast NaN check (NaN !== NaN)
      const ay = ysBuf[a];
      const by = ysBuf[b];
      if (
        (ax >= -20 && ax <= frame.maxX && ay >= -20 && ay <= frame.maxY) ||
        (bx >= -20 && bx <= frame.maxX && by >= -20 && by <= frame.maxY)
      ) {
        constellationBuilder.moveTo(ax, ay);
        constellationBuilder.lineTo(bx, by);
      }
    }
  }

  return {
    starPaths: starBuilders.map((b) => b.build()),
    constellationPath: constellationBuilder.build(),
    labelStars,
  };
}
