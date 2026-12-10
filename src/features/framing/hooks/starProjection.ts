import { EqjCameraBasis, ProjectedStars, SkyVectors } from "../types";
import { DEG2RAD } from "../utils";

const MAX_STARS = 10000;
const outXs = new Float32Array(MAX_STARS);
const outYs = new Float32Array(MAX_STARS);
const outRadii = new Float32Array(MAX_STARS);

export function projectStarsToScreen(
  skyVectors: SkyVectors,
  mags: Float32Array,
  isConstellationStar: Uint8Array,
  camera: EqjCameraBasis,
  fov: number,
  screenWidth: number,
  screenHeight: number,
  maxMag: number,
): ProjectedStars {
  const { easts, norths, ups } = skyVectors;
  const total = easts.length;
  const xs = outXs.subarray(0, total);
  const ys = outYs.subarray(0, total);
  const radii = outRadii.subarray(0, total);
  xs.fill(NaN);
  radii.fill(-1);

  if (total === 0 || screenWidth <= 0 || screenHeight <= 0)
    return { xs, ys, radii };

  const { f, r, u } = camera;

  const cx = screenWidth * 0.5;
  const cy = screenHeight * 0.5;
  const focalPx = cx / Math.tan(fov * DEG2RAD * 0.5);
  const radiusScale = 0.6 * Math.max(1, Math.min(1.5, 45 / fov));

  const maxX = screenWidth + 20;
  const maxY = screenHeight + 20;

  for (let i = 0; i < total; i++) {
    const isBright = mags[i] <= maxMag;
    const isConstellation = isConstellationStar[i] === 1;

    // skip dim stars that are not part of any constellation
    if (!isBright && !isConstellation) continue;

    // skip stars behind the camera
    const vx = easts[i],
      vy = norths[i],
      vz = ups[i];
    const zCam = vx * f.x + vy * f.y + vz * f.z;
    if (zCam <= 0.5) continue;

    const invZ = focalPx / zCam;
    const sx = cx + (vx * r.x + vy * r.y + vz * r.z) * invZ;
    if (!isConstellation && (sx < -20 || sx > maxX)) continue;

    const sy = cy - (vx * u.x + vy * u.y + vz * u.z) * invZ;
    if (!isConstellation && (sy < -20 || sy > maxY)) continue;

    outXs[i] = sx;
    outYs[i] = sy;

    if (isBright && sx >= -20 && sx <= maxX && sy >= -20 && sy <= maxY)
      outRadii[i] = Math.max(0.9, Math.min(5.5, (6.6 - mags[i]) * radiusScale));
  }
  return { xs, ys, radii };
}
