import data from "@/assets/catalogs/targets.json";

import type { CatalogTarget, PlanetTarget, Target } from "./types";

/** ~400 deep-sky targets bundled with the app (works offline, loads instantly). */
export const CATALOG: readonly CatalogTarget[] = data.targets as CatalogTarget[];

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

/** Everything the user can pick: planets first, then the catalogue. */
export const ALL_TARGETS: readonly Target[] = [...PLANETS, ...CATALOG];

const byId = new Map(ALL_TARGETS.map((t) => [t.id.toLowerCase(), t]));

export function getTarget(id: string): Target | undefined {
  return byId.get(id.toLowerCase());
}
