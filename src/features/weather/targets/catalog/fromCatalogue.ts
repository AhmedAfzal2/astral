import type { Target as CatalogueRow } from "@/shared/targets";

import type { CatalogTarget, TargetGroup } from "./types";

/** A catalogue row as bundled in assets/catalogs/targets-offline.json (a few aliases added). */
export type OfflineRow = CatalogueRow & { aliases?: string[] };

const GROUP_BY_TYPE: Record<string, Exclude<TargetGroup, "planet">> = {
  G: "galaxy", GPair: "galaxy", GTrpl: "galaxy", GGroup: "galaxy",
  HII: "nebula", EmN: "nebula", Neb: "nebula", RfN: "nebula", DrkN: "nebula", SNR: "nebula",
  "Cl+N": "nebula", PN: "nebula",
  OCl: "cluster", GCl: "cluster", "*Ass": "cluster",
  MWay: "milkyway",
};

/**
 * One row of the shared targets catalogue in the shape the weather module scores. The name
 * rule matches `targetName()` in `@/shared/targets`, so both modules show the same name.
 */
export function fromCatalogue(row: OfflineRow): CatalogTarget {
  const numbers: string[] = [];
  if (row.messier != null) numbers.push(`M ${row.messier}`);
  if (row.caldwell != null) numbers.push(`C ${row.caldwell}`);
  const name = row.common_names[0] ?? row.designation;
  const aliases = [...new Set([...numbers, row.designation, ...row.common_names.slice(1), ...(row.aliases ?? [])])].filter(
    (a) => a !== name,
  );
  const major = row.major_axis_arcmin;
  return {
    id: row.id,
    name,
    designation: row.designation,
    aliases,
    type: row.type,
    kind: row.type_label.toLowerCase(),
    group: GROUP_BY_TYPE[row.type] ?? "other",
    con: row.constellation,
    ra: row.ra_deg,
    dec: row.dec_deg,
    mag: row.magnitude,
    size: major != null ? [major, row.minor_axis_arcmin ?? major] : null,
    messier: row.messier,
    caldwell: row.caldwell,
  };
}

/** "M 42 · NGC 1976" style label, as the community pages show under the name. */
export function catalogueLabel(t: Pick<CatalogTarget, "messier" | "caldwell" | "designation" | "name">): string {
  const labels: string[] = [];
  if (t.messier != null) labels.push(`M ${t.messier}`);
  if (t.caldwell != null) labels.push(`C ${t.caldwell}`);
  if (!labels.includes(t.designation) && t.designation !== t.name) labels.push(t.designation);
  return labels.join(" · ");
}
