import { useMemo } from "react";
import { ProjectedStar, SkyVector } from "../types";
import { DEG2RAD, formatStarColor } from "../utils";

// Project visible stars onto the 2D screen whenever camera angles or FOV change
export default function useProjectedStars(
  skyVectors: SkyVector[],
  azDeg: number,
  altDeg: number,
  fovDeg: number,
  screenWidth: number,
  screenHeight: number,
  maxMag: number,
) {
  const projectedStars = useMemo(() => {
    const az0 = azDeg * DEG2RAD;
    const alt0 = altDeg * DEG2RAD;

    const fx = Math.cos(alt0) * Math.sin(az0);
    const fy = Math.cos(alt0) * Math.cos(az0);
    const fz = Math.sin(alt0);

    const rx = Math.cos(az0);
    const ry = -Math.sin(az0);
    const rz = 0;

    const ux = ry * fz - rz * fy;
    const uy = rz * fx - rx * fz;
    const uz = rx * fy - ry * fx;

    const focalPx = screenWidth / 2 / Math.tan((fovDeg * DEG2RAD) / 2);
    const cx = screenWidth / 2;
    const cy = screenHeight / 2;

    // Slight radius boost when zoomed in closely
    const zoomRadiusBoost = Math.max(1, Math.min(1.5, 45 / fovDeg));

    const visible: ProjectedStar[] = [];

    for (let idx = 0; idx < skyVectors.length; idx++) {
      const s = skyVectors[idx];

      // Cull stars dimmer than current zoom threshold before doing projection math
      if (s.mag > maxMag) continue;

      const zCam = s.vx * fx + s.vy * fy + s.vz * fz;
      if (zCam <= 0.1) continue;

      const xCam = s.vx * rx + s.vy * ry + s.vz * rz;
      const yCam = s.vx * ux + s.vy * uy + s.vz * uz;

      const sx = cx + focalPx * (xCam / zCam);
      const sy = cy - focalPx * (yCam / zCam);

      if (
        sx < -20 ||
        sx > screenWidth + 20 ||
        sy < -20 ||
        sy > screenHeight + 20
      )
        continue;

      const radius = Math.max(
        0.9,
        Math.min(5.5, (6.6 - s.mag) * 0.6 * zoomRadiusBoost),
      );

      visible.push({
        id: s.id,
        name: s.name,
        x: sx,
        y: sy,
        radius,
        color: formatStarColor(s.tint, s.mag, maxMag),
        mag: s.mag,
      });
    }

    return visible;
  }, [skyVectors, azDeg, altDeg, screenWidth, screenHeight, fovDeg, maxMag]);
  return projectedStars;
}
