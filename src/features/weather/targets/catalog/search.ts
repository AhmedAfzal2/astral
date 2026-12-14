import { ALL_TARGETS } from "./catalog";
import type { Target } from "./types";

/** Lower case, no spaces or punctuation: "NGC 7000" -> "ngc7000", "M 42" -> "m42". */
function squash(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** Understands "messier 42", "m-42", "ngc 7000", "caldwell 14". */
function normaliseQuery(q: string): string {
  return squash(q.replace(/messier/i, "m").replace(/caldwell/i, "c"));
}

type Indexed = { target: Target; id: string; names: string[]; words: string[] };

const INDEX: Indexed[] = ALL_TARGETS.map((target) => {
  const names = [target.name, ...target.aliases];
  // "M42" also finds M42 now that ids are catalogue ids ("NGC1976"): the "M 42" alias covers it.
  return {
    target,
    id: squash(target.id),
    names: names.map(squash),
    words: names.flatMap((n) => n.toLowerCase().split(/[^a-z0-9]+/)).filter(Boolean),
  };
});

function score(entry: Indexed, q: string, raw: string): number {
  if (entry.id === q || entry.names.includes(q)) return 100; // exact id or name
  if (entry.id.startsWith(q)) return 80 - (entry.id.length - q.length); // "m4" -> M4 before M42
  if (entry.names.some((n) => n.startsWith(q))) return 60;
  if (entry.words.some((w) => w.startsWith(raw))) return 40; // "andro" -> Andromeda Galaxy
  if (q.length >= 4 && entry.names.some((n) => n.includes(q))) return 20;
  return 0;
}

/**
 * Search the bundled targets by Messier/NGC/IC/Caldwell number or name. Instant and offline.
 * useTargetSearch adds the full online catalogue on top when there is signal.
 * Best matches first; ties keep the catalogue order (planets, then Messier, then brightest).
 */
export function searchTargets(query: string, limit = 20): Target[] {
  const raw = query.trim().toLowerCase();
  const q = normaliseQuery(query);
  if (!q) return [];
  return INDEX.map((e, i) => ({ e, i, s: score(e, q, raw) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.e.target);
}
