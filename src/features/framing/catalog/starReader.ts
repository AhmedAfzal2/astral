import { Asset } from "expo-asset";
import { File } from "expo-file-system";

export interface SkyVectors {
  easts: Float32Array;
  norths: Float32Array;
  ups: Float32Array;
}

export interface StarCatalog {
  count: number;
  skyVectors: SkyVectors;
  mags: Float32Array;
  hips: Uint32Array; // 0 = no HIP id
  tints: Uint8Array; // 0..4
  lines: Uint16Array; // idxA, idxB...
  isConstellationStar: Uint8Array;
  getNameWorklet: (index: number) => string;
}

// Converts RA/Dec (radians) to J2000 equatorial vectors once at startup
function buildJ2000Vectors(ras: Float32Array, decs: Float32Array): SkyVectors {
  const count = ras.length;
  const easts = new Float32Array(count);
  const norths = new Float32Array(count);
  const ups = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const raRad = ras[i];
    const decRad = decs[i];
    const cosDec = Math.cos(decRad);

    easts[i] = cosDec * Math.cos(raRad);
    norths[i] = cosDec * Math.sin(raRad);
    ups[i] = Math.sin(decRad);
  }

  return { easts, norths, ups };
}

function parseConstellationLines(
  buffer: ArrayBuffer,
  expectedStarCount: number,
): { lines: Uint16Array; isConstellationStar: Uint8Array } {
  const view = new DataView(buffer);
  const magic = String.fromCharCode(
    view.getUint8(0),
    view.getUint8(1),
    view.getUint8(2),
    view.getUint8(3),
  );
  if (magic !== "ACST") throw new Error("Not an Astral constellation file");

  const segmentCount = view.getUint16(4, true);
  const starCount = view.getUint16(6, true);
  if (starCount !== expectedStarCount) {
    throw new Error(
      `Constellation star count (${starCount}) does not match catalog (${expectedStarCount})`,
    );
  }

  const pairsLen = segmentCount * 2;
  const pairsBytes = pairsLen * 2;

  const lines = new Uint16Array(buffer, 8, pairsLen);
  const isConstellationStar = new Uint8Array(buffer, 8 + pairsBytes, starCount);

  return { lines, isConstellationStar };
}

export function parseStars(
  buffer: ArrayBuffer,
  linesBuffer: ArrayBuffer,
): StarCatalog {
  const view = new DataView(buffer);
  const magic = String.fromCharCode(
    view.getUint8(0),
    view.getUint8(1),
    view.getUint8(2),
    view.getUint8(3),
  );
  if (magic !== "ASTR") throw new Error("Not an Astral star file");
  if (view.getUint16(4, true) !== 1) throw new Error("Unsupported version");

  const count = view.getUint32(8, true);
  const poolUnits = view.getUint32(12, true);

  let off = 16;
  const take = <T>(
    Ctor: new (b: ArrayBuffer, o: number, l: number) => T,
    len: number,
    bytes: number,
  ) => {
    const arr = new Ctor(buffer, off, len);
    off += bytes;
    return arr;
  };

  const ras = take(Float32Array, count, count * 4);
  const decs = take(Float32Array, count, count * 4);
  const mags = take(Float32Array, count, count * 4);
  const hips = take(Uint32Array, count, count * 4);
  const nameOffsets = take(Uint32Array, count + 1, (count + 1) * 4);
  const namePool = take(Uint16Array, poolUnits, Math.ceil(poolUnits / 2) * 4);
  const tints = take(Uint8Array, count, count);

  // Names are decoded lazily, only when you actually draw a label
  function getNameWorklet(index: number) {
    "worklet";
    return String.fromCharCode(
      ...namePool.subarray(nameOffsets[index], nameOffsets[index + 1]),
    );
  }

  const skyVectors = buildJ2000Vectors(ras, decs);
  const { lines, isConstellationStar } = parseConstellationLines(
    linesBuffer,
    count,
  );

  return {
    count,
    skyVectors,
    mags,
    hips,
    tints,
    lines,
    isConstellationStar,
    getNameWorklet,
  };
}

let cachedCatalog: StarCatalog | null = null;
let loadPromise: Promise<StarCatalog> | null = null;

async function loadBinary(moduleId: number): Promise<ArrayBuffer> {
  const asset = Asset.fromModule(moduleId);
  await asset.downloadAsync();
  return new File(asset.localUri!).arrayBuffer();
}

export function loadStarCatalog(): Promise<StarCatalog> {
  if (cachedCatalog) return Promise.resolve(cachedCatalog);
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    // prettier-ignore
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const starsAsset = require("@/assets/catalogs/stars_catalog.bin");
    // prettier-ignore
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const linesAsset = require("@/assets/catalogs/constellation_lines.bin");

    const [starsBuffer, linesBuffer] = await Promise.all([
      loadBinary(starsAsset),
      loadBinary(linesAsset),
    ]);

    cachedCatalog = parseStars(starsBuffer, linesBuffer);
    return cachedCatalog;
  })();

  return loadPromise;
}

export function getCachedCatalog(): StarCatalog | null {
  return cachedCatalog;
}
