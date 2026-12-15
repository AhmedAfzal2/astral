import { StarTiles } from "../../catalog/starReader";
import { addStarWorklet, StarBatch } from "./starBatch";
import { ProjectionFrame } from "./stars";

// Tile stars are all fainter than mag 3, so their radius stays under 24 px
const TILE_STAR_MARGIN = 24;

// the projection code here is duplicated from stars.ts
// it is more efficient

// the cos identity below allows sinR and cosR to be precomputed for every star
// meaning only cosH and sinH need to be computed once per frame

/**
 * Adds every visible non-constellation star to the batch.
 * Runs once per frame
 * Tile cull: a tile may hold visible stars if
 * dot(center, f) >= cos(halfDiagonal + radius)
 *                 = cosR*cosH - sinR*sinH
 */
export function addTileStarsWorklet(
  batch: StarBatch,
  tiles: StarTiles,
  frame: ProjectionFrame,
) {
  "worklet";
  const { f, r, u, cx, cy, focalPx, maxMag, halfDiagonal, zCamCutoff } = frame;
  const minX = -TILE_STAR_MARGIN;
  const minY = -TILE_STAR_MARGIN;
  const maxX = cx * 2 + TILE_STAR_MARGIN;
  const maxY = cy * 2 + TILE_STAR_MARGIN;

  const sinH = Math.sin(halfDiagonal);
  const cosH = Math.cos(halfDiagonal);

  const fx = f.x;
  const fy = f.y;
  const fz = f.z;
  const rx = r.x;
  const ry = r.y;
  const rz = r.z;
  const ux = u.x;
  const uy = u.y;
  const uz = u.z;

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
    if (
      centerX[t] * fx + centerY[t] * fy + centerZ[t] * fz <
      cosRadii[t] * cosH - sinRadii[t] * sinH
    )
      continue;

    const end = first[t + 1];
    for (let s = first[t]; s < end; s++) {
      const sMag = mag[s];
      if (sMag >= maxMag) break;

      const vx = easts[s];
      const vy = norths[s];
      const vz = ups[s];

      const zCam = vx * fx + vy * fy + vz * fz;
      if (zCam <= zCamCutoff) continue;

      const invZ = focalPx / zCam;
      const sx = cx + (vx * rx + vy * ry + vz * rz) * invZ;
      if (sx < minX || sx > maxX) continue;

      const sy = cy - (vx * ux + vy * uy + vz * uz) * invZ;
      if (sy < minY || sy > maxY) continue;

      addStarWorklet(batch, sx, sy, maxMag - sMag, tints[s]);
    }
  }
}
