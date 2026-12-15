/**
 * The target the user has chosen to shoot, as any module sees it (weather, framing,
 * polar alignment, star map, community...). It is a self-contained copy, so a module can
 * use it without importing the weather module or the catalogue.
 */
export type SelectedTarget = {
  /**
   * Stable id. Deep-sky targets use the id of the shared targets catalogue (the Supabase
   * `targets` table and `@/shared/targets`), e.g. "NGC1976" for M42, "MWCore", "Sh2-276",
   * so `/community/target/<id>` opens its page. Planets and the Moon: "jupiter", "moon".
   */
  id: string;
  /** Display name, e.g. "Orion Nebula" (the catalogue's first common name, else its designation). */
  name: string;
  /** Other names and catalogue numbers, e.g. ["M 42", "Great Orion Nebula"]. */
  aliases: string[];
  /** Plain description, e.g. "emission nebula", "galaxy", "planet". */
  kind: string;
  group: "galaxy" | "nebula" | "cluster" | "milkyway" | "planet" | "other";
  /** Constellation abbreviation (deep-sky only), e.g. "Ori". */
  constellation: string | null;
  /**
   * Fixed position, J2000, in DEGREES (deep-sky only; null for planets and the Moon,
   * which move: use `targetPosition()` for those).
   */
  ra: number | null;
  dec: number | null;
  /** Apparent size in arcminutes, major × minor, when known. Handy for framing. */
  sizeArcmin: [number, number] | null;
  /** Visual magnitude (smaller = brighter), when known. */
  magnitude: number | null;
  /** Solar System body name for planets and the Moon, else null. */
  body: "Mercury" | "Venus" | "Mars" | "Jupiter" | "Saturn" | "Uranus" | "Neptune" | "Moon" | null;
  /** When it was chosen (ms since 1970). */
  chosenAt: number;
};
