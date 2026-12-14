// This file is very optimized so the code is difficult to read
import { SkFont, Skia } from "@shopify/react-native-skia";
import { StarCatalog, StarTiles } from "../../catalog/starReader";
import { getLabelMagLimitWorklet } from "../config";
import { Paths, ScratchPaths } from "../hooks/useSkyPaths";
import { EqjCameraBasis } from "../types";
import { addConstellationLinesWorklet, xsBuf, ysBuf } from "./constellations";
import { createLabelFrameWorklet, tryPlaceLabelWorklet } from "./labels";
import { createProjectionFrameWorklet, projectStarWorklet } from "./stars";
import { addTileStarsToPathsWorklet } from "./tiles";

function finishPathsWorklet(scratch: ScratchPaths): Paths {
  "worklet";
  return {
    starPaths: scratch.starBuilders.map((b) => b.build()),
    constellationPath: scratch.constellationBuilder.build(),
    labelPicture: scratch.labelRecorder.finishRecordingAsPicture(),
  };
}

/**
 * Builds the star paths to draw on the canvas. Runs once every frame.
 */
export function buildPathsWorklet(
  catalog: StarCatalog | null,
  tiles: StarTiles | null,
  eqjCamera: EqjCameraBasis,
  fov: number,
  sWidth: number,
  sHeight: number,
  scratch: ScratchPaths,
  labelFont: SkFont,
): Paths {
  "worklet";
  const { starBuilders, constellationBuilder, starOut } = scratch;

  for (let t = 0; t < starBuilders.length; t++) starBuilders[t].reset();
  constellationBuilder.reset();

  const labelCanvas = scratch.labelRecorder.beginRecording(
    Skia.XYWHRect(0, 0, sWidth, sHeight),
  );

  if (!catalog || sWidth <= 0 || sHeight <= 0)
    return finishPathsWorklet(scratch);

  const { easts, norths, ups } = catalog.skyVectors;
  const frame = createProjectionFrameWorklet(eqjCamera, fov, sWidth, sHeight);
  const labels = createLabelFrameWorklet(
    catalog,
    labelCanvas,
    scratch.labelPaint,
    labelFont,
    getLabelMagLimitWorklet(fov),
  );

  let labelsDone = false;

  for (let i = 0; i < easts.length; i++) {
    // TODO: change to count from catalog instead of hardcode
    if (i === 973) labelsDone = false;
    const mag = catalog.mags[i];
    const isConstellationStar = catalog.isConstellationStar[i] === 1;
    if (mag > frame.maxMag && !isConstellationStar) break;
    const visible = projectStarWorklet(
      easts[i],
      norths[i],
      ups[i],
      mag,
      isConstellationStar,
      frame,
      starOut,
    );

    if (!visible) {
      xsBuf[i] = NaN;
      continue;
    }

    if (mag > labels.magLimit) labelsDone = true;
    if (!labelsDone) tryPlaceLabelWorklet(labels, i, starOut);

    const { x, y, radius } = starOut;
    xsBuf[i] = x;
    ysBuf[i] = y;

    if (radius > 0) starBuilders[catalog.tints[i]].addCircle(x, y, radius);
  }

  if (tiles) addTileStarsToPathsWorklet(starBuilders, tiles, frame, starOut);

  addConstellationLinesWorklet(
    catalog.lines,
    xsBuf,
    ysBuf,
    constellationBuilder,
  );

  return finishPathsWorklet(scratch);
}
