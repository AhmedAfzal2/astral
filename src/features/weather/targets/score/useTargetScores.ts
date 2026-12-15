import { useMemo } from "react";

import type { Forecast } from "../../api/types";
import { ALL_TARGETS } from "../catalog/catalog";
import type { Target } from "../catalog/types";
import { prepareNight } from "../math/nightGrid";
import { scoreTargets, type TargetScore } from "./score";

export type NightPlace = { night: string; latitude: number; longitude: number; elevation?: number };

/**
 * The night worked out once per place and night (rounded to ~1 km so GPS jitter doesn't
 * redo it).
 */
export function useNightGrid({ night, latitude, longitude, elevation = 0 }: NightPlace) {
  const lat = Math.round(latitude * 100) / 100;
  const lon = Math.round(longitude * 100) / 100;
  return useMemo(() => prepareNight(night, lat, lon, elevation), [night, lat, lon, elevation]);
}

/**
 * Scores for `targets` (default: all of them) on one night, best first.
 * `from` = only count the rest of the night (tonight). Rounded to 10 minutes so the list
 * doesn't re-sort every minute.
 */
export function useTargetScores(
  where: NightPlace,
  forecast: Forecast | undefined,
  from?: Date,
  targets: readonly Target[] = ALL_TARGETS,
): TargetScore[] {
  const grid = useNightGrid(where);
  const fromMs = from ? Math.floor(from.getTime() / 600_000) * 600_000 : null;
  return useMemo(
    () =>
      scoreTargets(targets, grid, { forecast, from: fromMs != null ? new Date(fromMs) : undefined }).sort(
        (a, b) => b.rank - a.rank,
      ),
    [targets, grid, forecast, fromMs],
  );
}
