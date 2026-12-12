/** Filter groups shown as chips in the app. */
export type TargetGroup = "galaxy" | "nebula" | "cluster" | "milkyway" | "planet";

/** A deep-sky object from assets/catalogs/targets.json (built by scripts/build-target-catalog.py). */
export type CatalogTarget = {
  id: string; // "M42", "NGC7000", "MW-CORE"
  name: string; // "Orion Nebula"
  aliases: string[]; // ["NGC 1976", "Great Orion Nebula"]
  kind: string; // "emission nebula", "galaxy", ...
  group: Exclude<TargetGroup, "planet">;
  con: string; // constellation abbreviation, e.g. "Ori"
  ra: number; // J2000, degrees
  dec: number; // J2000, degrees
  mag: number | null; // visual (or blue) magnitude, smaller = brighter
  size: [number, number] | null; // arcminutes, major × minor
  sb: number | null; // surface brightness, mag/arcsec², when known
};

/** A Solar System body; its position is calculated for each moment because it moves. */
export type PlanetTarget = {
  id: string; // "jupiter"
  name: string; // "Jupiter"
  aliases: string[];
  kind: "planet" | "moon";
  group: "planet";
  body: "Mercury" | "Venus" | "Mars" | "Jupiter" | "Saturn" | "Uranus" | "Neptune" | "Moon";
};

export type Target = CatalogTarget | PlanetTarget;

export const isPlanet = (t: Target): t is PlanetTarget => t.group === "planet";
