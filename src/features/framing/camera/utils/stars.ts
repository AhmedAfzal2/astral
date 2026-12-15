import { getDisplayMagLimitWorklet } from "../config";
import { EqjCameraBasis, ProjectedStar } from "../types";

const DEG2RAD = Math.PI / 180;

// Off-screen margin in px. The brightest stars have a radius of ~55 at the smallest fov
const MARGIN = 60;

// Created ONCE per frame (not per star) — keeps helper signatures to 3 args
export interface ProjectionFrame {
  f: EqjCameraBasis["f"];
  r: EqjCameraBasis["r"];
  u: EqjCameraBasis["u"];
  cx: number;
  cy: number;
  focalPx: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  maxMag: number;
  halfDiagonal: number;
  fov: number;
  zCamCutoff: number;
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
    minX: -MARGIN,
    minY: -MARGIN,
    maxX: sWidth + MARGIN,
    maxY: sHeight + MARGIN,
    maxMag: getDisplayMagLimitWorklet(fov),
    halfDiagonal: Math.atan(Math.hypot(cx, cy) / focalPx),
    fov,
    zCamCutoff: Math.max(0.1, Math.min(0.5, 0.5 - (fov - 50) * 0.01)),
  };
}

/**
 * Projects a single star to x, y coords. Runs once for every star, every frame.
 * Constellation stars are projected even when off-screen, for the lines.
 */
export function projectStarWorklet(
  vx: number,
  vy: number,
  vz: number,
  isConstellation: boolean,
  frame: ProjectionFrame,
  out: ProjectedStar,
): boolean {
  "worklet";
  const { f, r, u, cx, cy, focalPx, minX, minY, maxX, maxY, zCamCutoff } =
    frame;

  const zCam = vx * f.x + vy * f.y + vz * f.z;
  if (zCam <= zCamCutoff) return false;

  const invZ = focalPx / zCam;
  const sx = cx + (vx * r.x + vy * r.y + vz * r.z) * invZ;
  const sy = cy - (vx * u.x + vy * u.y + vz * u.z) * invZ;
  const onScreen = sx >= minX && sx <= maxX && sy >= minY && sy <= maxY;
  if (!isConstellation && !onScreen) return false;

  out.x = sx;
  out.y = sy;
  out.onScreen = onScreen;
  out.radius = -1; // set when the star is drawn

  return true;
}
