import { DEG, RAD } from "./angles";

/**
 * Magnetic declination from the World Magnetic Model (WMM2025, NOAA NCEI and the British
 * Geological Survey; public domain). The same model phones use for "true north".
 * Valid from 2025.0 to 2030.0: replace COEFFICIENTS with WMM2030 when it is published.
 * Source: https://www.ncei.noaa.gov/products/world-magnetic-model (WMM.COF, 13 Nov 2024).
 */

const EPOCH = 2025.0;
const VALID_UNTIL = 2030.0;
const MAX_DEGREE = 12;
/** Geomagnetic reference radius (km). */
const REFERENCE_RADIUS = 6371.2;
/** WGS-84 ellipsoid: equatorial radius (km) and first eccentricity squared. */
const WGS84_A = 6378.137;
const WGS84_E2 = (1 / 298.257223563) * (2 - 1 / 298.257223563);

// WMM-2025, epoch 2025.0. Columns: n, m, g, h (nT), g and h yearly change (nT/year).
const COEFFICIENTS: readonly (readonly [number, number, number, number, number, number])[] = [
  [1, 0, -29351.8, 0, 12, 0],
  [1, 1, -1410.8, 4545.4, 9.7, -21.5],
  [2, 0, -2556.6, 0, -11.6, 0],
  [2, 1, 2951.1, -3133.6, -5.2, -27.7],
  [2, 2, 1649.3, -815.1, -8, -12.1],
  [3, 0, 1361, 0, -1.3, 0],
  [3, 1, -2404.1, -56.6, -4.2, 4],
  [3, 2, 1243.8, 237.5, 0.4, -0.3],
  [3, 3, 453.6, -549.5, -15.6, -4.1],
  [4, 0, 895, 0, -1.6, 0],
  [4, 1, 799.5, 278.6, -2.4, -1.1],
  [4, 2, 55.7, -133.9, -6, 4.1],
  [4, 3, -281.1, 212, 5.6, 1.6],
  [4, 4, 12.1, -375.6, -7, -4.4],
  [5, 0, -233.2, 0, 0.6, 0],
  [5, 1, 368.9, 45.4, 1.4, -0.5],
  [5, 2, 187.2, 220.2, 0, 2.2],
  [5, 3, -138.7, -122.9, 0.6, 0.4],
  [5, 4, -142, 43, 2.2, 1.7],
  [5, 5, 20.9, 106.1, 0.9, 1.9],
  [6, 0, 64.4, 0, -0.2, 0],
  [6, 1, 63.8, -18.4, -0.4, 0.3],
  [6, 2, 76.9, 16.8, 0.9, -1.6],
  [6, 3, -115.7, 48.8, 1.2, -0.4],
  [6, 4, -40.9, -59.8, -0.9, 0.9],
  [6, 5, 14.9, 10.9, 0.3, 0.7],
  [6, 6, -60.7, 72.7, 0.9, 0.9],
  [7, 0, 79.5, 0, -0, 0],
  [7, 1, -77, -48.9, -0.1, 0.6],
  [7, 2, -8.8, -14.4, -0.1, 0.5],
  [7, 3, 59.3, -1, 0.5, -0.8],
  [7, 4, 15.8, 23.4, -0.1, 0],
  [7, 5, 2.5, -7.4, -0.8, -1],
  [7, 6, -11.1, -25.1, -0.8, 0.6],
  [7, 7, 14.2, -2.3, 0.8, -0.2],
  [8, 0, 23.2, 0, -0.1, 0],
  [8, 1, 10.8, 7.1, 0.2, -0.2],
  [8, 2, -17.5, -12.6, 0, 0.5],
  [8, 3, 2, 11.4, 0.5, -0.4],
  [8, 4, -21.7, -9.7, -0.1, 0.4],
  [8, 5, 16.9, 12.7, 0.3, -0.5],
  [8, 6, 15, 0.7, 0.2, -0.6],
  [8, 7, -16.8, -5.2, -0, 0.3],
  [8, 8, 0.9, 3.9, 0.2, 0.2],
  [9, 0, 4.6, 0, -0, 0],
  [9, 1, 7.8, -24.8, -0.1, -0.3],
  [9, 2, 3, 12.2, 0.1, 0.3],
  [9, 3, -0.2, 8.3, 0.3, -0.3],
  [9, 4, -2.5, -3.3, -0.3, 0.3],
  [9, 5, -13.1, -5.2, 0, 0.2],
  [9, 6, 2.4, 7.2, 0.3, -0.1],
  [9, 7, 8.6, -0.6, -0.1, -0.2],
  [9, 8, -8.7, 0.8, 0.1, 0.4],
  [9, 9, -12.9, 10, -0.1, 0.1],
  [10, 0, -1.3, 0, 0.1, 0],
  [10, 1, -6.4, 3.3, 0, 0],
  [10, 2, 0.2, 0, 0.1, -0],
  [10, 3, 2, 2.4, 0.1, -0.2],
  [10, 4, -1, 5.3, -0, 0.1],
  [10, 5, -0.6, -9.1, -0.3, -0.1],
  [10, 6, -0.9, 0.4, 0, 0.1],
  [10, 7, 1.5, -4.2, -0.1, 0],
  [10, 8, 0.9, -3.8, -0.1, -0.1],
  [10, 9, -2.7, 0.9, -0, 0.2],
  [10, 10, -3.9, -9.1, -0, -0],
  [11, 0, 2.9, 0, 0, 0],
  [11, 1, -1.5, 0, -0, -0],
  [11, 2, -2.5, 2.9, 0, 0.1],
  [11, 3, 2.4, -0.6, 0, -0],
  [11, 4, -0.6, 0.2, 0, 0.1],
  [11, 5, -0.1, 0.5, -0.1, -0],
  [11, 6, -0.6, -0.3, 0, -0],
  [11, 7, -0.1, -1.2, -0, 0.1],
  [11, 8, 1.1, -1.7, -0.1, -0],
  [11, 9, -1, -2.9, -0.1, 0],
  [11, 10, -0.2, -1.8, -0.1, 0],
  [11, 11, 2.6, -2.3, -0.1, 0],
  [12, 0, -2, 0, 0, 0],
  [12, 1, -0.2, -1.3, 0, -0],
  [12, 2, 0.3, 0.7, -0, 0],
  [12, 3, 1.2, 1, -0, -0.1],
  [12, 4, -1.3, -1.4, -0, 0.1],
  [12, 5, 0.6, -0, -0, -0],
  [12, 6, 0.6, 0.6, 0.1, -0],
  [12, 7, 0.5, -0.1, -0, -0],
  [12, 8, -0.1, 0.8, 0, 0],
  [12, 9, -0.4, 0.1, 0, -0],
  [12, 10, -0.2, -1, -0.1, -0],
  [12, 11, -1.3, 0.1, -0, 0],
  [12, 12, -0.7, 0.2, -0.1, -0.1],
];

const index = (n: number, m: number) => (n * (n + 1)) / 2 + m;

/** Decimal year (e.g. 2026.5) of a date, in UTC. */
function decimalYear(date: Date): number {
  const year = date.getUTCFullYear();
  const start = Date.UTC(year, 0, 1);
  const end = Date.UTC(year + 1, 0, 1);
  return year + (date.getTime() - start) / (end - start);
}

/**
 * Schmidt semi-normalised associated Legendre functions P(n, m) of sin(latitude) and their
 * derivatives with respect to latitude, up to MAX_DEGREE (WMM technical report, eq. 4 to 6).
 */
function legendre(sinLat: number, cosLat: number) {
  const size = index(MAX_DEGREE, MAX_DEGREE) + 1;
  const p = new Array<number>(size).fill(0);
  const dp = new Array<number>(size).fill(0);
  p[0] = 1;
  for (let n = 1; n <= MAX_DEGREE; n++) {
    for (let m = 0; m <= n; m++) {
      const i = index(n, m);
      if (n === m) {
        const j = index(n - 1, m - 1);
        p[i] = cosLat * p[j];
        dp[i] = cosLat * dp[j] + sinLat * p[j];
      } else if (n === 1 || m > n - 2) {
        const j = index(n - 1, m);
        p[i] = sinLat * p[j];
        dp[i] = sinLat * dp[j] - cosLat * p[j];
      } else {
        const j = index(n - 1, m);
        const k = index(n - 2, m);
        const c = ((n - 1) * (n - 1) - m * m) / ((2 * n - 1) * (2 * n - 3));
        p[i] = sinLat * p[j] - c * p[k];
        dp[i] = sinLat * dp[j] - cosLat * p[j] - c * dp[k];
      }
    }
  }
  // Gauss to Schmidt semi-normalisation.
  const schmidt = new Array<number>(size).fill(1);
  for (let n = 1; n <= MAX_DEGREE; n++) {
    schmidt[index(n, 0)] = (schmidt[index(n - 1, 0)] * (2 * n - 1)) / n;
    for (let m = 1; m <= n; m++) {
      const factor = ((n - m + 1) * (m === 1 ? 2 : 1)) / (n + m);
      schmidt[index(n, m)] = schmidt[index(n, m - 1)] * Math.sqrt(factor);
    }
  }
  for (let i = 0; i < size; i++) {
    p[i] *= schmidt[i];
    dp[i] *= -schmidt[i];
  }
  return { p, dp };
}

/**
 * Magnetic declination in degrees (east positive) at a place and time, or null outside the
 * model's valid years. Latitude/longitude are geodetic (GPS) degrees, height is metres above
 * the WGS-84 ellipsoid (what GPS reports).
 */
export function magneticDeclination(
  latitude: number,
  longitude: number,
  heightMeters: number,
  date: Date,
): number | null {
  const year = decimalYear(date);
  if (!(year >= EPOCH && year < VALID_UNTIL)) return null;
  const dt = year - EPOCH;
  const height = heightMeters / 1000;

  // Geodetic to geocentric spherical coordinates.
  const lat = latitude * DEG;
  const sinLat = Math.sin(lat);
  const rc = WGS84_A / Math.sqrt(1 - WGS84_E2 * sinLat * sinLat);
  const xp = (rc + height) * Math.cos(lat);
  const zp = (rc * (1 - WGS84_E2) + height) * sinLat;
  const r = Math.hypot(xp, zp);
  const geocentricLat = Math.asin(zp / r);

  const { p, dp } = legendre(Math.sin(geocentricLat), Math.cos(geocentricLat));
  const lon = longitude * DEG;
  let north = 0;
  let east = 0;
  let down = 0;
  for (const [n, m, g0, h0, gDot, hDot] of COEFFICIENTS) {
    const g = g0 + dt * gDot;
    const h = h0 + dt * hDot;
    const radius = (REFERENCE_RADIUS / r) ** (n + 2);
    const cosM = Math.cos(m * lon);
    const sinM = Math.sin(m * lon);
    const i = index(n, m);
    north -= radius * (g * cosM + h * sinM) * dp[i];
    east += radius * m * (g * sinM - h * cosM) * p[i];
    down -= radius * (n + 1) * (g * cosM + h * sinM) * p[i];
  }
  const cosGeocentric = Math.cos(geocentricLat);
  if (Math.abs(cosGeocentric) > 1e-10) east /= cosGeocentric;

  // Rotate from geocentric back to geodetic north.
  const psi = geocentricLat - lat;
  const northGeodetic = north * Math.cos(psi) - down * Math.sin(psi);
  return Math.atan2(east, northGeodetic) * RAD;
}
