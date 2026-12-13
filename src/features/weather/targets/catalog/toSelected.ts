import type { SelectedTarget } from "@/shared/target";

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
