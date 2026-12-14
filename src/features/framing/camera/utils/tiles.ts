import { SkPathBuilder } from "@shopify/react-native-skia";
import { StarTiles } from "../../catalog/starReader";
import { ProjectedStar } from "../types";
import { ProjectionFrame, projectStarWorklet } from "./stars";

/**
 * Adds every visible non-constellation star to the star paths.
 * Runs once per frame. The tile test is inlined with hoisted locals on purpose.
 * Tile cull: a tile may hold visible stars if
 *   dot(center, f) >= cos(halfDiagonal + radius)
 *                  =  cosR*cosH - sinR*sinH
 */
export function addTileStarsToPathsWorklet(
  starBuilders: SkPathBuilder[],
  tiles: StarTiles,
  frame: ProjectionFrame,
  starOut: ProjectedStar,
) {
  "worklet";
  const h = frame.halfDiagonal;
  const sinH = Math.sin(h);
  const cosH = Math.cos(h);
  const f = frame.f;
  const fx = f.x;
  const fy = f.y;
  const fz = f.z;

  const {
    centerX,
    centerY,
    centerZ,
    cosRadii,
    sinRadii,
    first,
    tints,
    mag,
    tileCount,
  } = tiles;
  const { easts, norths, ups } = tiles.skyVectors;

  for (let t = 0; t < tileCount; t++) {
    const dot = centerX[t] * fx + centerY[t] * fy + centerZ[t] * fz;
    if (dot < cosRadii[t] * cosH - sinRadii[t] * sinH) continue;

    const end = first[t + 1];
    for (let s = first[t]; s < end; s++) {
      const sMag = mag[s];
      if (sMag >= frame.maxMag) break; // brightest first within a tile

      const visible = projectStarWorklet(
        easts[s],
        norths[s],
        ups[s],
        sMag,
        false, // never constellation stars
        frame,
        starOut,
      );
      if (!visible) continue;

      const radius = starOut.radius;
      if (radius > 0)
        starBuilders[tints[s]].addCircle(starOut.x, starOut.y, radius);
    }
  }
}
