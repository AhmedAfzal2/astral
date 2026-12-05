import type { CameraBasis } from "./types";

export const DEG2RAD = Math.PI / 180;
export const MIN_FOV = 5;
export const MAX_FOV = 90;

const STAR_TINT_RGB: readonly [number, number, number][] = [
  [155, 184, 255], // 0: Deep Blue (#9BB8FF)
  [202, 216, 255], // 1: Blue-White (#CAD8FF)
  [248, 247, 255], // 2: Pure White (#F8F7FF)
  [255, 242, 194], // 3: Warm Yellow (#FFF2C2)
  [255, 184, 112], // 4: Orange-Red (#FFB870)
];

// convert catalog star tint into usable color
// also uses alpha to fade out based on fov
export function formatStarColor(
  tint: number,
  mag: number,
  maxMag: number,
): string {
  const fadeMargin = 0.6; // how far from max mag to start fading
  const zoomFade = Math.max(0, Math.min(1, (maxMag - mag) / fadeMargin));
  const baseAlpha = Math.max(0.3, Math.min(1, 1.15 - mag * 0.12));
  const alpha = baseAlpha * zoomFade;

  const [r, g, b] = STAR_TINT_RGB[tint] ?? STAR_TINT_RGB[2];

  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(2)})`;
}

// Compute approximate Local Sidereal Time (in radians) for observer longitude
export function getLocalSiderealTimeRad(date: Date, lonDeg: number): number {
  const jd = date.getTime() / 86400000 + 2440587.5;
  const d = jd - 2451545.0;
  const gmstDeg = (280.46061837 + 360.98564736629 * d) % 360;
  const lstDeg = (((gmstDeg + lonDeg) % 360) + 360) % 360;
  return lstDeg * DEG2RAD;
}

// Level camera (screen top toward the zenith) looking at azimuth/altitude in degrees
export function cameraFromAzAlt(azDeg: number, altDeg: number): CameraBasis {
  const sinAz = Math.sin(azDeg * DEG2RAD);
  const cosAz = Math.cos(azDeg * DEG2RAD);
  const sinAlt = Math.sin(altDeg * DEG2RAD);
  const cosAlt = Math.cos(altDeg * DEG2RAD);
  return {
    f: { east: cosAlt * sinAz, north: cosAlt * cosAz, up: sinAlt },
    r: { east: cosAz, north: -sinAz, up: 0 },
    u: { east: -sinAlt * sinAz, north: -sinAlt * cosAz, up: cosAlt },
  };
}

// Azimuth/altitude in degrees of where the camera looks
export function azAltFromCamera({ f }: CameraBasis): { az: number; alt: number } {
  const az = (Math.atan2(f.east, f.north) / DEG2RAD + 360) % 360;
  const alt = Math.asin(Math.max(-1, Math.min(1, f.up))) / DEG2RAD;
  return { az, alt };
}
