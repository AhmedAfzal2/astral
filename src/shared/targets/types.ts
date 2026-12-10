/** A grouping of object types, shared by filters across the app (column targets.category). */
export type TargetCategory = "galaxy" | "nebula" | "planetary_nebula" | "cluster" | "star" | "other";

/** A deep-sky object as returned by the search and nearby lookups. */
export type Target = {
  id: string;
  designation: string;
  type: string;
  type_label: string;
  ra_deg: number;
  dec_deg: number;
  constellation: string | null;
  magnitude: number | null;
  magnitude_band: "V" | "B" | null;
  major_axis_arcmin: number | null;
  minor_axis_arcmin: number | null;
  messier: number | null;
  caldwell: number | null;
  /** The first name is the one to show (see targetName). */
  common_names: string[];
};

export type NearbyTarget = Target & { distance_deg: number };
