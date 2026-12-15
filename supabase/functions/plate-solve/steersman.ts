/**
 * Client for the Steersman plate solver (https://solve.steersman.com/api), the second service,
 * used when Astrometry.net is unavailable or finds no match. It needs no key and answers the
 * request itself, so there is nothing to poll.
 */
import type { Calibration } from "./astrometry.ts";
import { skyToPixel, type Wcs } from "./wcs.ts";

const URL = "https://solve.steersman.com/v1/solve";
const TIMEOUT_MS = 45_000;
const DEG = Math.PI / 180;

export type Solution = {
  ra_deg: number;
  dec_deg: number;
  /** How far the top of the image is turned from north, towards west. */
  roll_deg: number;
  focal_length_px: number;
  width: number;
  height: number;
  /** -1 for a mirrored photo. */
  parity?: number;
  /** Brown lens distortion, in units of half the image diagonal. */
  distortion?: { k1: number; p1: number; p2: number };
  axis_y_multiplier?: number;
};

export type Reply = {
  outcome: "solved" | "no_match" | "budget_exhausted";
  solution?: Solution;
  center_pixel_scale_arcsec?: number;
  /** The image's edge as RA, Dec pairs, starting at the top left corner. */
  sky_footprint?: { boundary: [number, number][] };
};

/** Sends a photo to be solved. Throws if the service cannot be used at the moment. */
export async function solve(image: Blob): Promise<Reply> {
  const response = await fetch(URL, {
    method: "POST",
    headers: { "Content-Type": "application/octet-stream" },
    body: await image.arrayBuffer(),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  // The service cannot read this photo (too large or unsupported), so trying again will not help.
  if (response.status === 413 || response.status === 422) return { outcome: "no_match" };
  if (!response.ok) throw new Error(`Steersman answered ${response.status}`);
  return (await response.json()) as Reply;
}

/**
 * The sky mapping of a solution. Steersman's first pixel is centred on 0.5, 0.5 and FITS's on
 * 1, 1. Its distortion goes from sky to pixel, so only the inverse SIP terms are filled in.
 */
export function wcsFromSolution(solution: Solution): Wcs {
  const { width, height } = solution;
  const parity = solution.parity ?? 1;
  const yScale = 1 / (solution.axis_y_multiplier ?? 1);
  const { k1, p1, p2 } = solution.distortion ?? { k1: 0, p1: 0, p2: 0 };
  const degPerPixel = 1 / solution.focal_length_px / DEG;
  const cos = Math.cos(solution.roll_deg * DEG) * degPerPixel;
  const sin = Math.sin(solution.roll_deg * DEG) * degPerPixel;
  const h = Math.hypot(width, height) / 2;
  return {
    crval1: solution.ra_deg,
    crval2: solution.dec_deg,
    crpix1: width / 2 + 0.5,
    crpix2: height / 2 + 0.5,
    cd1_1: parity * cos,
    cd1_2: -sin,
    cd2_1: parity * sin,
    cd2_2: cos,
    imageWidth: width,
    imageHeight: height,
    ap: [
      [0, 0, (parity * p2) / h, 0],
      [0, (2 * p1) / h, k1 / h ** 2],
      [(3 * parity * p2) / h, 0],
      [k1 / h ** 2],
    ],
    bp: [
      [0, yScale - 1, (3 * yScale * p1) / h, (yScale * k1) / h ** 2],
      [0, (2 * parity * yScale * p2) / h, 0],
      [(yScale * p1) / h, (yScale * k1) / h ** 2],
      [0],
    ],
    a: [],
    b: [],
  };
}

function separationDeg(ra1: number, dec1: number, ra2: number, dec2: number): number {
  const a =
    Math.sin(((dec2 - dec1) * DEG) / 2) ** 2 +
    Math.cos(dec1 * DEG) * Math.cos(dec2 * DEG) * Math.sin(((ra2 - ra1) * DEG) / 2) ** 2;
  return (2 * Math.asin(Math.min(1, Math.sqrt(a)))) / DEG;
}

/** The sky mapping and position of a solved photo, in the same form as Astrometry.net's. */
export function readSolved(reply: Reply): { wcs: Wcs; calibration: Calibration } {
  const { solution, center_pixel_scale_arcsec: pixscale, sky_footprint: footprint } = reply;
  if (!solution || pixscale === undefined || !footprint) throw new Error("Steersman's answer is incomplete");
  const wcs = wcsFromSolution(solution);

  // Steersman can add new camera terms to its answer. If the mapping no longer puts the image's
  // corner in the corner, it must not be saved.
  const corner = skyToPixel(wcs, ...footprint.boundary[0]);
  if (!corner || Math.hypot(corner.x - 0.5, corner.y - 0.5) > 2) {
    throw new Error("Steersman's answer does not match its own image outline");
  }

  const angle = (pixels: number) => (2 * Math.atan(pixels / 2 / solution.focal_length_px)) / DEG;
  return {
    wcs,
    calibration: {
      ra: solution.ra_deg,
      dec: solution.dec_deg,
      radius: Math.max(...footprint.boundary.map(([ra, dec]) => separationDeg(solution.ra_deg, solution.dec_deg, ra, dec))),
      pixscale,
      orientation: -solution.roll_deg,
      parity: solution.parity ?? 1,
      width_arcsec: angle(solution.width) * 3600,
      height_arcsec: angle(solution.height * (solution.axis_y_multiplier ?? 1)) * 3600,
    },
  };
}
