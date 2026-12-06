import { authErrorMessage, type Result } from "@/shared/auth";
import { supabase } from "../backend/supabase";
import type { NearbyTarget, Target, TargetCategory } from "./types";

/** Finds targets by catalogue number ("M 31", "ngc224", "C20") or name, typos allowed. */
export async function searchTargets(query: string, maxResults = 20): Promise<Result<Target[]>> {
  if (query.trim() === "") return { ok: true, value: [] };
  const { data, error } = await supabase.rpc("search_targets", { query, max_results: maxResults });
  return error ? { ok: false, message: authErrorMessage(error), code: error.code } : { ok: true, value: data as Target[] };
}

const TARGET_COLUMNS =
  "id, designation, type, type_label, ra_deg, dec_deg, constellation, magnitude, magnitude_band, major_axis_arcmin, minor_axis_arcmin, messier, caldwell, common_names";

/** One target by its id ("NGC1976"). */
export async function fetchTarget(id: string): Promise<Result<Target>> {
  const { data, error } = await supabase.from("targets").select(TARGET_COLUMNS).eq("id", id).single<Target>();
  return error ? { ok: false, message: authErrorMessage(error), code: error.code } : { ok: true, value: data };
}

/** Targets within radiusDeg (up to 30) of a J2000 sky position, nearest first. */
export async function targetsNear(
  raDeg: number,
  decDeg: number,
  radiusDeg: number,
  maxResults = 50,
): Promise<Result<NearbyTarget[]>> {
  const { data, error } = await supabase.rpc("targets_near", {
    center_ra_deg: raDeg,
    center_dec_deg: decDeg,
    radius_deg: radiusDeg,
    max_results: maxResults,
  });
  return error ? { ok: false, message: authErrorMessage(error), code: error.code } : { ok: true, value: data as NearbyTarget[] };
}

/** The name to show for a target: its first common name, or its catalogue designation. */
export function targetName(target: Pick<Target, "designation" | "common_names">): string {
  return target.common_names[0] ?? target.designation;
}

/** "M 42 · NGC 1976" style label of the catalogue numbers, for under the name. */
export function targetCatalogueLabel(target: Pick<Target, "designation" | "messier" | "caldwell">): string {
  const labels = [];
  if (target.messier !== null) labels.push(`M ${target.messier}`);
  if (target.caldwell !== null) labels.push(`C ${target.caldwell}`);
  if (!labels.includes(target.designation)) labels.push(target.designation);
  return labels.join(" · ");
}

export const TARGET_CATEGORY_LABELS: Record<TargetCategory, string> = {
  galaxy: "Galaxies",
  nebula: "Nebulae",
  planetary_nebula: "Planetary nebulae",
  cluster: "Clusters",
  star: "Stars",
  other: "Other",
};
