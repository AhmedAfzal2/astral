import { Skia, type SkPath } from "@shopify/react-native-skia";
import { useEffect, useMemo, useRef } from "react";
import {
  type SharedValue,
  useSharedValue,
} from "react-native-reanimated";
import type { ProjectedStars, StarCatalog } from "../types";

export const TINT_COLORS = [
  "#9bb0ff",
  "#cad7ff",
  "#f8f7ff",
  "#ffe2a8",
  "#ffb27a",
];

export interface LabelStar {
  index: number;
  x: number;
  y: number;
  text: string;
}

interface StarPathsResult {
  starPaths: SkPath[];
  constellationPath: SkPath;
  labelStars: LabelStar[];
}

interface SharedStarPathsResult {
  starPaths: SharedValue<SkPath[]>;
  constellationPath: SharedValue<SkPath>;
  canvasRevision: SharedValue<number>;
  labelStars: LabelStar[];
}

function buildPaths(
  catalog: StarCatalog | null,
  projectedStars: ProjectedStars,
  labelMagLimit: number,
): StarPathsResult {
  if (!catalog)
    return {
      starPaths: TINT_COLORS.map(() => Skia.Path.Make()),
      constellationPath: Skia.Path.Make(),
      labelStars: [],
    };

  const { xs, ys, radii } = projectedStars;
  const starBuilders = TINT_COLORS.map(() => Skia.PathBuilder.Make());
  const labels: LabelStar[] = [];

  for (let i = 0; i < xs.length; i++) {
    const r = radii[i];
    if (r <= 0) continue;

    const x = xs[i];
    const y = ys[i];

    starBuilders[catalog.tints[i]].addCircle(x, y, r);

    if (catalog.mags[i] < labelMagLimit) {
      const text = catalog.getName(i);
      if (text) {
        labels.push({
          index: i,
          x: x + r + 4,
          y: y + 4,
          text,
        });
      }
    }
  }

  const lineBuilder = Skia.PathBuilder.Make();
  const segments = catalog.lines;

  for (let i = 0; i < segments.length; i += 2) {
    const idxA = segments[i];
    const idxB = segments[i + 1];

    const x1 = xs[idxA];
    const x2 = xs[idxB];

    if (!Number.isFinite(x1) || !Number.isFinite(x2)) continue;

    lineBuilder.moveTo(x1, ys[idxA]);
    lineBuilder.lineTo(x2, ys[idxB]);
  }

  return {
    starPaths: starBuilders.map((b) => b.build()),
    constellationPath: lineBuilder.build(),
    labelStars: labels,
  };
}

export default function useStarPaths(
  catalog: StarCatalog | null,
  projectedStars: ProjectedStars,
  labelMagLimit: number,
): SharedStarPathsResult {
  const starPaths = useSharedValue<SkPath[]>(
    () => TINT_COLORS.map(() => Skia.Path.Make()),
  );
  const constellationPath = useSharedValue<SkPath>(() => Skia.Path.Make());
  const canvasRevision = useSharedValue(0);
  const revision = useRef(0);
  const builtPaths = useMemo(
    () => buildPaths(catalog, projectedStars, labelMagLimit),
    [catalog, projectedStars, labelMagLimit],
  );

  useEffect(() => {
    starPaths.set(builtPaths.starPaths);
    constellationPath.set(builtPaths.constellationPath);
    revision.current += 1;
    canvasRevision.set(revision.current);
  }, [builtPaths, canvasRevision, constellationPath, starPaths]);

  return {
    starPaths,
    constellationPath,
    canvasRevision,
    labelStars: builtPaths.labelStars,
  };
}
