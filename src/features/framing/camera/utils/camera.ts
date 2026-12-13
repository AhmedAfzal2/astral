import { EnuCameraBasis, EqjCameraBasis, PanCamera, Vec3 } from "../types";

const DEG2RAD = Math.PI / 180;

export function getLocalSiderealTimeRad(
  timestampMs: number,
  lonDeg: number,
): number {
  "worklet";
  const jd = timestampMs / 86400000 + 2440587.5;
  const d = jd - 2451545.0;
  const gmstDeg = (280.46061837 + 360.98564736629 * d) % 360;
  const lstDeg = (((gmstDeg + lonDeg) % 360) + 360) % 360;
  return lstDeg * DEG2RAD;
}

// the precession matrix below is provided by astronomy-engine as well, but since this needs to be a worklet on the UI thread, its written manually
/**
 * Converts the ENU camera basis to EQJ. Runs once at the start of every frame.
 */
export function cameraToJ2000Worklet(
  cameraEnu: EnuCameraBasis,
  timestampMs: number,
  latDeg: number,
  lonDeg: number,
): EqjCameraBasis {
  "worklet";
  const lst = getLocalSiderealTimeRad(timestampMs, lonDeg);
  const lat = latDeg * DEG2RAD;

  const sinLst = Math.sin(lst);
  const cosLst = Math.cos(lst);
  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);

  // Local ENU unit axes expressed in True-of-Date Equatorial (JNow) XYZ:
  const ex = -sinLst,
    ey = cosLst,
    ez = 0;
  const nx = -sinLat * cosLst,
    ny = -sinLat * sinLst,
    nz = cosLat;
  const ux = cosLat * cosLst,
    uy = cosLat * sinLst,
    uz = sinLat;

  // Precession JNow -> J2000 (standard IAU 1976/2006 secular terms)
  const T = (timestampMs / 86400000 + 2440587.5 - 2451545.0) / 36525.0;
  const zeta =
    (2306.2181 * T + 0.30188 * T * T + 0.017998 * T * T * T) * (DEG2RAD / 3600);
  const z =
    (2306.2181 * T + 1.09468 * T * T + 0.018203 * T * T * T) * (DEG2RAD / 3600);
  const theta =
    (2004.3109 * T - 0.42665 * T * T - 0.041833 * T * T * T) * (DEG2RAD / 3600);

  const cZeta = Math.cos(zeta),
    sZeta = Math.sin(zeta);
  const cZ = Math.cos(z),
    sZ = Math.sin(z);
  const cT = Math.cos(theta),
    sT = Math.sin(theta);

  // Inverse precession matrix (JNow -> J2000)
  const p00 = cZeta * cT * cZ - sZeta * sZ;
  const p01 = cZeta * cT * sZ + sZeta * cZ;
  const p02 = cZeta * sT;

  const p10 = -sZeta * cT * cZ - cZeta * sZ;
  const p11 = -sZeta * cT * sZ + cZeta * cZ;
  const p12 = -sZeta * sT;

  const p20 = -sT * cZ;
  const p21 = -sT * sZ;
  const p22 = cT;

  const rotateEnuVec = (v: {
    east: number;
    north: number;
    up: number;
  }): Vec3 => {
    // 1. ENU -> JNow
    const jx = v.east * ex + v.north * nx + v.up * ux;
    const jy = v.east * ey + v.north * ny + v.up * uy;
    const jz = v.east * ez + v.north * nz + v.up * uz;

    // 2. JNow -> J2000
    return {
      x: p00 * jx + p01 * jy + p02 * jz,
      y: p10 * jx + p11 * jy + p12 * jz,
      z: p20 * jx + p21 * jy + p22 * jz,
    };
  };

  return {
    f: rotateEnuVec(cameraEnu.f),
    r: rotateEnuVec(cameraEnu.r),
    u: rotateEnuVec(cameraEnu.u),
  };
}

// Level camera (screen top toward the zenith) looking at azimuth/altitude in degrees
export function cameraFromAzAltWorklet(camera: PanCamera): EnuCameraBasis {
  "worklet";
  const { az, alt } = camera;
  const sinAz = Math.sin(az * DEG2RAD);
  const cosAz = Math.cos(az * DEG2RAD);
  const sinAlt = Math.sin(alt * DEG2RAD);
  const cosAlt = Math.cos(alt * DEG2RAD);
  return {
    f: { east: cosAlt * sinAz, north: cosAlt * cosAz, up: sinAlt },
    r: { east: cosAz, north: -sinAz, up: 0 },
    u: { east: -sinAlt * sinAz, north: -sinAlt * cosAz, up: cosAlt },
  };
}

export function azAltFromCameraWorklet({ f }: EnuCameraBasis): {
  az: number;
  alt: number;
} {
  "worklet";
  const az = (Math.atan2(f.east, f.north) / DEG2RAD + 360) % 360;
  const alt = Math.asin(Math.max(-1, Math.min(1, f.up))) / DEG2RAD;
  return { az, alt };
}
