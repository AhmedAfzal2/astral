import { useMemo, useRef } from "react";
import { CameraFrame, ProjectedStars, SkyVectors } from "../types";
import { DEG2RAD } from "../utils";

// Project visible stars onto the 2D screen whenever camera angles or FOV change
export default function useProjectedStars(
  skyVectors: SkyVectors,
  mags: Float32Array,
  cameraFrame: CameraFrame,
  screenWidth: number,
  screenHeight: number,
  maxMag: number,
): ProjectedStars {
  const { xs, ys, zs } = skyVectors;

  const buffersRef = useRef<{
    indices: Uint16Array;
    xs: Float32Array;
    ys: Float32Array;
    radii: Float32Array;
  } | null>(null);

  return useMemo(() => {
    const total = xs.length;

    if (!buffersRef.current || buffersRef.current.xs.length !== total) {
      buffersRef.current = {
        indices: new Uint16Array(total),
        xs: new Float32Array(total),
        ys: new Float32Array(total),
        radii: new Float32Array(total),
      };
    }

    const {
      indices,
      xs: outXs,
      ys: outYs,
      radii: outRadii,
    } = buffersRef.current;

    if (total === 0 || screenWidth <= 0 || screenHeight <= 0) {
      return {
        count: 0,
        indices: indices.subarray(0, 0),
        xs: outXs.subarray(0, 0),
        ys: outYs.subarray(0, 0),
        radii: outRadii.subarray(0, 0),
      };
    }

    const az0 = cameraFrame.az * DEG2RAD;
    const alt0 = cameraFrame.alt * DEG2RAD;

    const sinAz = Math.sin(az0);
    const cosAz = Math.cos(az0);
    const sinAlt = Math.sin(alt0);
    const cosAlt = Math.cos(alt0);

    // Camera forward vector (ENU)
    const fx = cosAlt * sinAz;
    const fy = cosAlt * cosAz;
    const fz = sinAlt;

    // Camera right vector (rz = 0)
    const rx = cosAz;
    const ry = -sinAz;

    // Camera up vector = right x forward (simplified since rz = 0)
    const ux = ry * fz;
    const uy = -rx * fz;
    const uz = rx * fy - ry * fx;

    const cx = screenWidth * 0.5;
    const cy = screenHeight * 0.5;
    const focalPx = cx / Math.tan(cameraFrame.fov * DEG2RAD * 0.5);

    const minX = -20;
    const maxX = screenWidth + 20;
    const minY = -20;
    const maxY = screenHeight + 20;

    // Slight radius boost when zoomed in closely
    const zoomRadiusBoost = Math.max(1, Math.min(1.5, 45 / cameraFrame.fov));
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

      const xCam = vx * rx + vy * ry;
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
  }, [xs, ys, zs, mags, cameraFrame, screenWidth, screenHeight, maxMag]);
}
