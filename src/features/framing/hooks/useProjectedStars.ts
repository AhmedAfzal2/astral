import { useMemo } from "react";
import { CameraBasis, ProjectedStars, SkyVectors } from "../types";
import { DEG2RAD } from "../utils";

// Project visible stars onto the 2D screen whenever the camera or FOV changes
export default function useProjectedStars(
  skyVectors: SkyVectors,
  mags: Float32Array,
  camera: CameraBasis,
  fov: number,
  screenWidth: number,
  screenHeight: number,
  maxMag: number,
): ProjectedStars {
  const { xs, ys, zs } = skyVectors;

  return useMemo(() => {
    const total = xs.length;

    const indices = new Uint16Array(total);
    const outXs = new Float32Array(total);
    const outYs = new Float32Array(total);
    const outRadii = new Float32Array(total);

    if (total === 0 || screenWidth <= 0 || screenHeight <= 0) {
      return {
        count: 0,
        indices: indices.subarray(0, 0),
        xs: outXs.subarray(0, 0),
        ys: outYs.subarray(0, 0),
        radii: outRadii.subarray(0, 0),
      };
    }

    // Camera axes in East-North-Up from useRotationMatrix: f = forward, r = right, u = up
    const { r, u, f } = camera;
    const fx = f.east, fy = f.north, fz = f.up;
    const rx = r.east, ry = r.north, rz = r.up;
    const ux = u.east, uy = u.north, uz = u.up;

    const cx = screenWidth * 0.5;
    const cy = screenHeight * 0.5;
    const focalPx = cx / Math.tan(fov * DEG2RAD * 0.5);

    const minX = -20;
    const maxX = screenWidth + 20;
    const minY = -20;
    const maxY = screenHeight + 20;

    // Slight radius boost when zoomed in closely
    const zoomRadiusBoost = Math.max(1, Math.min(1.5, 45 / fov));
    const radiusScale = 0.6 * zoomRadiusBoost;

    let count = 0;

    for (let idx = 0; idx < total; idx++) {
      const mag = mags[idx];

      // TODO: SORT CATALOG AND CHANGE THIS TO break
      if (mag > maxMag) continue;

      const vx = xs[idx];
      const vy = ys[idx];
      const vz = zs[idx];

      const zCam = vx * fx + vy * fy + vz * fz;
      if (zCam <= 0.1) continue;

      const xCam = vx * rx + vy * ry + vz * rz;
      const yCam = vx * ux + vy * uy + vz * uz;

      const invZ = focalPx / zCam;
      const sx = cx + xCam * invZ;
      if (sx < minX || sx > maxX) continue;

      const sy = cy - yCam * invZ;
      if (sy < minY || sy > maxY) continue;

      indices[count] = idx;
      outXs[count] = sx;
      outYs[count] = sy;
      outRadii[count] = Math.max(0.9, Math.min(5.5, (6.6 - mag) * radiusScale));
      count++;
    }

    return {
      count,
      indices: indices.subarray(0, count),
      xs: outXs.subarray(0, count),
      ys: outYs.subarray(0, count),
      radii: outRadii.subarray(0, count),
    };
  }, [xs, ys, zs, mags, camera, fov, screenWidth, screenHeight, maxMag]);
}
