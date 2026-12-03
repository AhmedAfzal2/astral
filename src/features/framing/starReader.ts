import { Asset } from "expo-asset";
import { File } from "expo-file-system";
import { StarCatalog } from "./types";

export function parseStars(buffer: ArrayBuffer): StarCatalog {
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
  const getName = (i: number) =>
    String.fromCharCode(
      ...namePool.subarray(nameOffsets[i], nameOffsets[i + 1]),
    );

  return { count, ras, decs, mags, hips, tints, getName };
}

// For constellation lines: HIP id -> index into the arrays above
export function buildHipIndex(cat: StarCatalog): Map<number, number> {
  const map = new Map<number, number>();
  for (let i = 0; i < cat.count; i++) if (cat.hips[i]) map.set(cat.hips[i], i);
  return map;
}

let cachedCatalog: StarCatalog | null = null;
let loadPromise: Promise<StarCatalog> | null = null;

export function loadStarCatalog(): Promise<StarCatalog> {
  if (cachedCatalog) return Promise.resolve(cachedCatalog);
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    const asset = Asset.fromModule(
      require("../../../assets/catalogs/stars_catalog.bin"),
    );
    await asset.downloadAsync();

    const file = new File(asset.localUri!);
    const buffer = await file.arrayBuffer();

    cachedCatalog = parseStars(buffer);
    return cachedCatalog;
  })();

  return loadPromise;
}

export function getCachedCatalog(): StarCatalog | null {
  return cachedCatalog;
}
