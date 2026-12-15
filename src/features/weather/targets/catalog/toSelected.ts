import type { SelectedTarget } from "@/shared/selected-target";

import { getTarget, PLANETS } from "./catalog";
import { isPlanet, type Target } from "./types";

/** Copy of a catalogue entry in the app-wide shape, ready for `setTarget()`. */
export function toSelected(t: Target): Omit<SelectedTarget, "chosenAt"> {
  if (isPlanet(t)) {
    return {
      id: t.id, name: t.name, aliases: t.aliases, kind: t.kind, group: "planet",
      constellation: null, ra: null, dec: null, sizeArcmin: null, magnitude: null, body: t.body,
    };
  }
  return {
    id: t.id, name: t.name, aliases: t.aliases, kind: t.kind, group: t.group,
    constellation: t.con, ra: t.ra, dec: t.dec, sizeArcmin: t.size, magnitude: t.mag, body: null,
  };
}

/**
 * The scorable target behind the app-wide choice. Bundled targets come back as they are; a
 * target picked from the online catalogue is rebuilt from the saved copy, so it is still
 * rated offline. Null if the saved copy has no position.
 */
export function fromSelected(s: SelectedTarget): Target | null {
  const bundled = getTarget(s.id);
  if (bundled) return bundled;
  if (s.body) return PLANETS.find((p) => p.body === s.body) ?? null;
  if (s.ra == null || s.dec == null) return null;
  const messier = s.aliases.map((a) => /^M (\d+)$/.exec(a)).find(Boolean);
  const caldwell = s.aliases.map((a) => /^C (\d+)$/.exec(a)).find(Boolean);
  return {
    id: s.id,
    name: s.name,
    designation: s.aliases.find((a) => /^(NGC|IC) /.test(a)) ?? s.name,
    aliases: s.aliases,
    type: "",
    kind: s.kind,
    group: s.group === "planet" ? "other" : s.group,
    con: s.constellation,
    ra: s.ra,
    dec: s.dec,
    mag: s.magnitude,
    size: s.sizeArcmin,
    messier: messier ? Number(messier[1]) : null,
    caldwell: caldwell ? Number(caldwell[1]) : null,
  };
}
