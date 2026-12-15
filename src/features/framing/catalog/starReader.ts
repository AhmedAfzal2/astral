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
  lines: Uint16Array; // idxA, idxB, ...
  isConstellationStar: Uint8Array;
  getNameWorklet: (index: number) => string;
}

export interface StarTiles {
  tileCount: number;
  starCount: number;
  // Per tile (length tileCount)
  centerX: Float32Array;
  centerY: Float32Array;
  centerZ: Float32Array;
  radii: Float32Array; // radians
  sinRadii: Float32Array;
  cosRadii: Float32Array;
  first: Uint32Array; // length tileCount + 1; tile t = [first[t], first[t + 1])
  // Per star (length starCount), brightest first inside each tile
  ids: Uint32Array;
  skyVectors: SkyVectors;
  mag: Float32Array;
  tints: Uint8Array; // 0..4
}

// ---------- binary helpers ----------

function readMagic(view: DataView): string {
  return String.fromCharCode(
    view.getUint8(0),
    view.getUint8(1),
    view.getUint8(2),
    view.getUint8(3),
  );
}

/** Hands out consecutive typed-array views over one buffer. */
function createReader(buffer: ArrayBuffer, startOffset: number) {
  let offset = startOffset;
  return function take<T extends ArrayBufferView>(
    Ctor: {
      new (b: ArrayBuffer, o: number, l: number): T;
      BYTES_PER_ELEMENT: number;
    },
    length: number,
  ): T {
    const arr = new Ctor(buffer, offset, length);
    // Keep the next view 4-byte aligned (matters for the name pool).
    offset += Math.ceil((length * Ctor.BYTES_PER_ELEMENT) / 4) * 4;
    return arr;
  };
}

// Converts RA/Dec (radians) to J2000 equatorial vectors once at startup
function buildJ2000Vectors(ras: Float32Array, decs: Float32Array): SkyVectors {
  const count = ras.length;
  const easts = new Float32Array(count);
  const norths = new Float32Array(count);
  const ups = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const cosDec = Math.cos(decs[i]);
    easts[i] = cosDec * Math.cos(ras[i]);
    norths[i] = cosDec * Math.sin(ras[i]);
    ups[i] = Math.sin(decs[i]);
  }

  return { easts, norths, ups };
}

// ---------- stars_catalog.bin + constellation_lines.bin ----------

function parseConstellationLines(
  buffer: ArrayBuffer,
  expectedStarCount: number,
): { lines: Uint16Array; isConstellationStar: Uint8Array } {
  const view = new DataView(buffer);
  if (readMagic(view) !== "ACST")
    throw new Error("Not an Astral constellation file");

  const segmentCount = view.getUint16(4, true);
  const starCount = view.getUint16(6, true);
  if (starCount !== expectedStarCount) {
    throw new Error(
      `Constellation star count (${starCount}) does not match catalog (${expectedStarCount})`,
    );
  }

  const pairsLen = segmentCount * 2;
  const lines = new Uint16Array(buffer, 8, pairsLen);
  const isConstellationStar = new Uint8Array(
    buffer,
    8 + pairsLen * 2,
    starCount,
  );

  return { lines, isConstellationStar };
}

export function parseStars(
  buffer: ArrayBuffer,
  linesBuffer: ArrayBuffer,
): StarCatalog {
  const view = new DataView(buffer);
  if (readMagic(view) !== "ASTR") throw new Error("Not an Astral star file");
  if (view.getUint16(4, true) !== 1) throw new Error("Unsupported version");

  const count = view.getUint32(8, true);
  const poolUnits = view.getUint32(12, true);

  const take = createReader(buffer, 16);
  const ras = take(Float32Array, count);
  const decs = take(Float32Array, count);
  const mags = take(Float32Array, count);
  const hips = take(Uint32Array, count);
  const nameOffsets = take(Uint32Array, count + 1);
  const namePool = take(Uint16Array, poolUnits);
  const tints = take(Uint8Array, count);

  // Names are decoded lazily, only when you actually draw a label
  function getNameWorklet(index: number) {
    "worklet";
    return String.fromCharCode(
      ...namePool.subarray(nameOffsets[index], nameOffsets[index + 1]),
    );
  }

  const { lines, isConstellationStar } = parseConstellationLines(
    linesBuffer,
    count,
  );

  return {
    count,
    skyVectors: buildJ2000Vectors(ras, decs),
    mags,
    hips,
    tints,
    lines,
    isConstellationStar,
    getNameWorklet,
  };
}

// ---------- star_tiles.bin ----------

const TILES_HEADER_BYTES = 16;

export function parseStarTiles(buffer: ArrayBuffer): StarTiles {
  const view = new DataView(buffer);
  if (readMagic(view) !== "ATIL") throw new Error("Not an Astral tiles file");
  if (view.getUint16(4, true) !== 1) throw new Error("Unsupported version");

  const tileCount = view.getUint32(8, true);
  const starCount = view.getUint32(12, true);

  // 4 float32 per tile, T+1 uint32, then per star: id(4) + xyz(12) + mag(2) + tint(1)
  const expectedBytes =
    TILES_HEADER_BYTES + 20 * tileCount + 4 + 19 * starCount;
  if (buffer.byteLength < expectedBytes) {
    throw new Error(
      `Tiles file is too small (${buffer.byteLength} < ${expectedBytes})`,
    );
  }

  // Fields are packed with no padding. Everything before mag100 is a
  // multiple of 4 bytes, so the Int16 view is aligned.
  let off = TILES_HEADER_BYTES;
  const f32 = (n: number) => {
    const a = new Float32Array(buffer, off, n);
    off += n * 4;
    return a;
  };

  const centerX = f32(tileCount);
  const centerY = f32(tileCount);
  const centerZ = f32(tileCount);
  const radii = f32(tileCount);

  const first = new Uint32Array(buffer, off, tileCount + 1);
  off += (tileCount + 1) * 4;

  const ids = new Uint32Array(buffer, off, starCount);
  off += starCount * 4;

  const easts = f32(starCount);
  const norths = f32(starCount);
  const ups = f32(starCount);

  const mag100 = new Int16Array(buffer, off, starCount);
  off += starCount * 2;

  const tints = new Uint8Array(buffer, off, starCount);

  // precompute sin(radius) and cos(radius)
  // this is used in the tile check through cos(halfDiagonal+radius[i]) = cos(a)sin(a) + cos(b)sin(b)
  const sinRadii = new Float32Array(tileCount);
  const cosRadii = new Float32Array(tileCount);

  const mag = new Float32Array(starCount);
  const tileMinMag = new Float32Array(tileCount);

  for (let i = 0; i < starCount; i++) mag[i] = mag100[i] * 0.01;

  for (let i = 0; i < tileCount; i++) {
    sinRadii[i] = Math.sin(radii[i]);
    cosRadii[i] = Math.cos(radii[i]);
    tileMinMag[i] = 0;
  }

  return {
    tileCount,
    starCount,
    centerX,
    centerY,
    centerZ,
    radii,
    sinRadii,
    cosRadii,
    first,
    ids,
    skyVectors: { easts, norths, ups },
    mag,
    tints,
  };
}

/** 0 = no id, < 131072 = HIP number, otherwise Tycho-2. */
export function formatStarId(id: number): string {
  "worklet";
  if (id === 0) return "";
  if (id < 131072) return `HIP ${id}`;
  return `TYC ${id >>> 17}-${(id >>> 3) & 16383}-${id & 7}`;
}

// ---------- loading ----------

async function loadBinary(moduleId: number): Promise<ArrayBuffer> {
  const asset = Asset.fromModule(moduleId);
  await asset.downloadAsync();
  return new File(asset.localUri!).arrayBuffer();
}

/** Runs `load` once, then serves the cached result. */
function createCachedLoader<T>(load: () => Promise<T>) {
  let cached: T | null = null;
  let pending: Promise<T> | null = null;

  return {
    load(): Promise<T> {
      if (cached) return Promise.resolve(cached);
      pending ??= load()
        .then((value) => (cached = value))
        .catch((error) => {
          pending = null; // allow a retry after a failure
          throw error;
        });
      return pending;
    },
    get: () => cached,
  };
}

const catalogLoader = createCachedLoader<StarCatalog>(async () => {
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
  return parseStars(starsBuffer, linesBuffer);
});

const tilesLoader = createCachedLoader<StarTiles>(async () => {
  // prettier-ignore
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const tilesAsset = require("@/assets/catalogs/star_tiles.bin");
  return parseStarTiles(await loadBinary(tilesAsset));
});

export const loadStarCatalog = catalogLoader.load;
export const getCachedCatalog = catalogLoader.get;
export const loadStarTiles = tilesLoader.load;
export const getCachedStarTiles = tilesLoader.get;
