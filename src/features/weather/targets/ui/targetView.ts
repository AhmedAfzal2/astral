import { Cloud, Globe, type LucideIcon, Moon, Orbit, Sparkle, Sparkles } from "lucide-react-native";

import { palette } from "@/shared/theme";

import { clock } from "../../tonight/format";
import { isPlanet, type Target, type TargetGroup } from "../catalog/types";
import type { TargetRating, TargetScore } from "../score/score";

/** Rating word and colour. Colour is never the only signal: the word is always shown. */
export const RATING_STYLE: Record<TargetRating, { word: string; color: string }> = {
  great: { word: "Great", color: palette.go },
  good: { word: "Good", color: palette.go },
  fair: { word: "Fair", color: palette.maybe },
  poor: { word: "Poor", color: palette.poor },
  too_low: { word: "Too low", color: palette.poor },
  never_rises: { word: "Not up", color: palette.poor },
};

export const GROUP_LABEL: Record<TargetGroup, string> = {
  galaxy: "Galaxy",
  nebula: "Nebula",
  cluster: "Star cluster",
  milkyway: "Milky Way",
  planet: "Planet",
};

export function groupIcon(t: Target): LucideIcon {
  if (isPlanet(t)) return t.body === "Moon" ? Moon : Globe;
  return { galaxy: Orbit, nebula: Cloud, cluster: Sparkles, milkyway: Sparkle }[t.group];
}

/** "Galaxy · M31" (kind and catalogue number, when the name isn't already the number). */
export function targetSubtitle(t: Target): string {
  const kind = isPlanet(t) ? (t.body === "Moon" ? "Moon" : "Planet") : capital(t.kind);
  const number = !isPlanet(t) && t.name.replace(/\s/g, "").toUpperCase() !== t.id.toUpperCase() ? prettyId(t.id) : null;
  return number ? `${kind} · ${number}` : kind;
}

/** When it can be shot, in plain words: "9 pm – 3 am, highest 62°". */
export function whenLine(s: TargetScore): string {
  const n = s.night;
  if (s.rating === "never_rises") return "Below the horizon all night";
  if (s.rating === "too_low" || !n.usableFrom || !n.usableTo) {
    return n.peakAlt > 0 ? `Stays low (highest ${Math.round(n.peakAlt)}°)` : "Not up while it's dark";
  }
  return `${clock(n.usableFrom)} – ${clock(n.usableTo)}, highest ${Math.round(n.peakAlt)}°`;
}

/** Short reasons for "your target", each one line. */
export function reasonLines(s: TargetScore): string[] {
  const lines: string[] = [];
  if (s.night.usableHours > 0) {
    lines.push(`High enough for ${hoursText(s.night.usableHours)} in a dark sky`);
  }
  if (s.moon === "strong") lines.push("Bright Moon nearby: it will wash out faint detail");
  else if (s.moon === "some") lines.push("Some moonlight while it's up");
  else if (s.night.usableHours > 0) lines.push("Moon not in the way");
  if (s.clearChance != null && s.night.usableHours > 0) {
    lines.push(`${Math.round(s.clearChance * 100)}% chance of clear sky in those hours`);
  }
  return lines;
}

function hoursText(h: number): string {
  const r = Math.round(h * 2) / 2;
  return r === 1 ? "1 hour" : `${r} hours`;
}

function capital(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

/** "NGC7000" → "NGC 7000", "M042" style ids already clean ("M42"). */
function prettyId(id: string): string {
  return id.replace(/^(NGC|IC|Cl|ESO|Sh2-)(\d)/i, "$1 $2");
}
