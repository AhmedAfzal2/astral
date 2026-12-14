import { getDisplayMagLimitWorklet } from "../config";
import { EqjCameraBasis, ProjectedStar } from "../types";

const DEG2RAD = Math.PI / 180;

// Created ONCE per frame (not per star) — keeps helper signatures to 3 args
export interface ProjectionFrame {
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
  halfDiagonal: number;
  fov: number;
}

export function createProjectionFrameWorklet(
  eqjCamera: EqjCameraBasis,
  fov: number,
  sWidth: number,
  sHeight: number,
): ProjectionFrame {
  "worklet";
  const cx = sWidth * 0.5;
  const cy = sHeight * 0.5;
  const focalPx = cx / Math.tan(fov * DEG2RAD * 0.5);
  return {
    f: eqjCamera.f,
    r: eqjCamera.r,
    u: eqjCamera.u,
    cx,
    cy,
    focalPx,
    maxX: sWidth + 20,
    maxY: sHeight + 20,
    maxMag: getDisplayMagLimitWorklet(fov),
    radiusScale: 0.6 * Math.max(1, Math.min(1.5, 45 / fov)),
    halfDiagonal: Math.atan(Math.hypot(cx, cy) / focalPx),
    fov,
  };
}

/**
 * For fading in/out stars while zooming
 */
function getStarRadiusWorklet(
  magMargin: number,
  mag: number,
  radiusScale: number,
) {
  "worklet";
  const fade = Math.min(1, magMargin / 0.8);
  const rad = Math.max(0.9, Math.min(5.5, (6.6 - mag) * radiusScale)) * fade;
  return rad >= 0.35 ? rad : -1;
}

/**
 * Projects a single star to x, y coords. Runs once for every star, every frame
 */
export function projectStarWorklet(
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

  if (magMargin > 0 && sx >= -20 && sx <= maxX && sy >= -20 && sy <= maxY)
    out.radius = getStarRadiusWorklet(magMargin, mag, radiusScale);
  else out.radius = -1;

  return true;
}
