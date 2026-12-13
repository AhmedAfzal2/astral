/** Filter groups shown as chips in the app. */
export type TargetGroup = "galaxy" | "nebula" | "cluster" | "milkyway" | "planet" | "other";

/**
 * A deep-sky object as the weather module works with it. It is made from a row of the shared
 * targets catalogue (`@/shared/targets`, the Supabase `targets` table) by `fromCatalogue()`,
 * so ids, names and numbers are the same everywhere in the app.
 */
export type CatalogTarget = {
  id: string; // catalogue id: "NGC1976" (M42), "MWCore", "Sh2-276"
  name: string; // "Orion Nebula" (first common name, else the designation)
  designation: string; // "NGC 1976"
  aliases: string[]; // ["M 42", "Great Orion Nebula", ...]
  type: string; // OpenNGC type code: "Cl+N", "G", "EmN", ... ("MWay" for the Milky Way core)
  kind: string; // "star cluster and nebula", "galaxy", ... (the catalogue's type label)
  group: Exclude<TargetGroup, "planet">;
  con: string | null; // constellation abbreviation, e.g. "Ori"
  ra: number; // J2000, degrees
  dec: number; // J2000, degrees
  mag: number | null; // visual (or blue) magnitude, smaller = brighter
  size: [number, number] | null; // arcminutes, major × minor
  messier: number | null;
  caldwell: number | null;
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
