import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { fromCatalogue } from "./fromCatalogue";
import { searchTargets } from "./search";
import type { Target } from "./types";

export type TargetSearch = {
  /** Best matches: the bundled targets first (instant), then extra ones from the online catalogue. */
  results: Target[] | undefined;
  /** The online catalogue is being asked. */
  searchingOnline: boolean;
  /** The online catalogue could not be reached (no signal, or Supabase not set up). */
  offline: boolean;
};

/**
 * Target search for the chooser. The ~400 bundled targets answer at once and offline; the
 * full shared catalogue (~13,000 objects, `searchTargets` in `@/shared/targets`) adds the rest
 * when there is signal. Same ids either way, so a target is never listed twice.
 */
export function useTargetSearch(query: string, limit = 60): TargetSearch {
  const q = query.trim();
  const local = useMemo(() => (q ? searchTargets(q, limit) : undefined), [q, limit]);

  const online = useQuery({
    queryKey: ["targets", "search", q, 20],
    queryFn: async () => {
      // Loaded on first use, so the Weather tab never needs the online catalogue to open.
      const catalogue = await import("@/shared/targets");
      const result = await catalogue.searchTargets(q, 20);
      if (!result.ok) throw new Error(result.message);
      return result.value.map(fromCatalogue);
    },
    enabled: q.length > 0,
    staleTime: Infinity,
    retry: false,
  });

  const results = useMemo(() => {
    if (!local) return undefined;
    if (!online.data) return local;
    const seen = new Set(local.map((t) => t.id.toLowerCase()));
    return [...local, ...online.data.filter((t) => !seen.has(t.id.toLowerCase()))];
  }, [local, online.data]);

  return { results, searchingOnline: online.isFetching, offline: online.isError };
}
