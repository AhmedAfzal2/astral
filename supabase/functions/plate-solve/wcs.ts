/**
 * The sky mapping (FITS World Coordinate System) of a solved photo: a
 * gnomonic (TAN) projection with SIP distortion terms. Follows Calabretta & Greisen 2002 (FITS
 * paper II) and Shupe et al. 2005 (the SIP convention). Pixel positions use the FITS convention:
 * the centre of the first pixel is 1, 1.
 */

export type FitsHeader = Record<string, number | string | boolean>;

export type Wcs = {
  crval1: number;
  crval2: number;
  crpix1: number;
  crpix2: number;
  cd1_1: number;
  cd1_2: number;
  cd2_1: number;
  cd2_2: number;
  imageWidth: number;
  imageHeight: number;
  /** Inverse SIP terms, sky to pixel: ap[p][q] multiplies u^p v^q. Empty without distortion. */
  ap: number[][];
  bp: number[][];
  /** Forward SIP terms, pixel to sky. Steersman does not give these, so they are empty for its results. */
  a: number[][];
  b: number[][];
};

const DEG = Math.PI / 180;

/** Reads the 80-character cards of a FITS header up to END. */
export function parseFitsHeader(text: string): FitsHeader {
  const header: FitsHeader = {};
  for (let start = 0; start + 80 <= text.length; start += 80) {
    const card = text.slice(start, start + 80);
    const key = card.slice(0, 8).trim();
    if (key === "END") break;
    if (card.slice(8, 10) !== "= ") continue;
    const raw = card.slice(10);
    if (raw.trimStart().startsWith("'")) {
      const match = /'((?:[^']|'')*)'/.exec(raw);
      if (match) header[key] = match[1].replace(/''/g, "'").trimEnd();
      continue;
    }
    const value = raw.split("/")[0].trim();
    if (value === "T" || value === "F") header[key] = value === "T";
    else if (value !== "") {
      const number = Number(value.replace(/D/i, "E"));
      if (Number.isFinite(number)) header[key] = number;
    }
  }
  return header;
}

function numberOf(header: FitsHeader, key: string): number {
  const value = header[key];
  if (typeof value !== "number") throw new Error(`The sky mapping has no ${key}`);
  return value;
}

function sipTerms(header: FitsHeader, prefix: string): number[][] {
  const order = header[`${prefix}_ORDER`];
  if (typeof order !== "number") return [];
  const terms: number[][] = [];
  for (let p = 0; p <= order; p++) {
    terms.push([]);
    for (let q = 0; q + p <= order; q++) {
      const value = header[`${prefix}_${p}_${q}`];
      terms[p].push(typeof value === "number" ? value : 0);
    }
  }
  return terms;
}

/** Builds the mapping from a header; only TAN projections (with or without SIP) are accepted. */
export function wcsFromHeader(header: FitsHeader): Wcs {
  const ctype1 = String(header.CTYPE1 ?? "");
  const ctype2 = String(header.CTYPE2 ?? "");
  if (!ctype1.startsWith("RA---TAN") || !ctype2.startsWith("DEC--TAN")) {
    throw new Error(`Unsupported sky mapping ${ctype1} ${ctype2}`);
  }
  const hasCd = typeof header.CD1_1 === "number";
  return {
    crval1: numberOf(header, "CRVAL1"),
    crval2: numberOf(header, "CRVAL2"),
    crpix1: numberOf(header, "CRPIX1"),
    crpix2: numberOf(header, "CRPIX2"),
    cd1_1: hasCd ? numberOf(header, "CD1_1") : numberOf(header, "CDELT1"),
    cd1_2: hasCd ? (typeof header.CD1_2 === "number" ? header.CD1_2 : 0) : 0,
    cd2_1: hasCd ? (typeof header.CD2_1 === "number" ? header.CD2_1 : 0) : 0,
    cd2_2: hasCd ? numberOf(header, "CD2_2") : numberOf(header, "CDELT2"),
    imageWidth: numberOf(header, "IMAGEW"),
    imageHeight: numberOf(header, "IMAGEH"),
    ap: sipTerms(header, "AP"),
    bp: sipTerms(header, "BP"),
    a: sipTerms(header, "A"),
    b: sipTerms(header, "B"),
  };
}

function polynomial(terms: number[][], u: number, v: number): number {
  let sum = 0;
  for (let p = 0; p < terms.length; p++) {
    for (let q = 0; q < terms[p].length; q++) {
      if (terms[p][q] !== 0) sum += terms[p][q] * u ** p * v ** q;
    }
  }
  return sum;
}

/** Pixel position of a sky position (degrees, J2000), or null if it is behind the projection. */
export function skyToPixel(wcs: Wcs, raDeg: number, decDeg: number): { x: number; y: number } | null {
  const ra = raDeg * DEG;
  const dec = decDeg * DEG;
  const ra0 = wcs.crval1 * DEG;
  const dec0 = wcs.crval2 * DEG;
  const cosC = Math.sin(dec) * Math.sin(dec0) + Math.cos(dec) * Math.cos(dec0) * Math.cos(ra - ra0);
  if (cosC <= 0) return null;
  const xi = (Math.cos(dec) * Math.sin(ra - ra0)) / cosC / DEG;
  const eta = (Math.sin(dec) * Math.cos(dec0) - Math.cos(dec) * Math.sin(dec0) * Math.cos(ra - ra0)) / cosC / DEG;

  const det = wcs.cd1_1 * wcs.cd2_2 - wcs.cd1_2 * wcs.cd2_1;
  const u = (wcs.cd2_2 * xi - wcs.cd1_2 * eta) / det;
  const v = (-wcs.cd2_1 * xi + wcs.cd1_1 * eta) / det;
  return {
    x: wcs.crpix1 + u + polynomial(wcs.ap, u, v),
    y: wcs.crpix2 + v + polynomial(wcs.bp, u, v),
  };
}

/** Sky position (degrees, J2000) of a pixel position. */
export function pixelToSky(wcs: Wcs, x: number, y: number): { raDeg: number; decDeg: number } {
  const u = x - wcs.crpix1;
  const v = y - wcs.crpix2;
  const du = u + polynomial(wcs.a, u, v);
  const dv = v + polynomial(wcs.b, u, v);
  const xi = (wcs.cd1_1 * du + wcs.cd1_2 * dv) * DEG;
  const eta = (wcs.cd2_1 * du + wcs.cd2_2 * dv) * DEG;

  const ra0 = wcs.crval1 * DEG;
  const dec0 = wcs.crval2 * DEG;
  const denominator = Math.cos(dec0) - eta * Math.sin(dec0);
  const ra = ra0 + Math.atan2(xi, denominator);
  const dec = Math.atan2(Math.sin(dec0) + eta * Math.cos(dec0), Math.hypot(xi, denominator));
  return { raDeg: (((ra / DEG) % 360) + 360) % 360, decDeg: dec / DEG };
}

/** Whether a pixel position lies on the image (pixel centres run from 1 to the size). */
export function isInFrame(wcs: Wcs, position: { x: number; y: number }): boolean {
  return position.x >= 0.5 && position.x <= wcs.imageWidth + 0.5 && position.y >= 0.5 && position.y <= wcs.imageHeight + 0.5;
}
