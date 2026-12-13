import data from "@/assets/catalogs/targets-offline.json";

import { fromCatalogue, type OfflineRow } from "./fromCatalogue";
import type { CatalogTarget, PlanetTarget, Target } from "./types";

/**
 * ~400 well-known deep-sky targets bundled with the app, so "Best targets" and search work
 * offline and load instantly. They are a copy of rows of the shared targets catalogue (same
 * ids and names), made by scripts/targets/build-offline.js. Search also asks the full online
 * catalogue (~13,000 objects) when there is signal: see useTargetSearch.
 */
export const CATALOG: readonly CatalogTarget[] = (data.targets as OfflineRow[]).map(fromCatalogue);

/** Where the catalogue comes from; show this in the app's credits. */
export const CATALOG_CREDIT = "Deep-sky data: OpenNGC (CC-BY-SA 4.0)";

export const PLANETS: readonly PlanetTarget[] = (
  ["Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Moon"] as const
).map((body) => ({
  id: body.toLowerCase(),
  name: body === "Moon" ? "The Moon" : body,
  aliases: body === "Moon" ? ["Moon", "Luna"] : [],
  kind: body === "Moon" ? "moon" : "planet",
  group: "planet",
  body,
}));

/** Everything bundled: planets first, then the catalogue. */
export const ALL_TARGETS: readonly Target[] = [...PLANETS, ...CATALOG];

const byId = new Map(ALL_TARGETS.map((t) => [t.id.toLowerCase(), t]));

/** A bundled target by id (case does not matter), or undefined if it is only in the online catalogue. */
export function getTarget(id: string): Target | undefined {
  return byId.get(id.toLowerCase());
}
