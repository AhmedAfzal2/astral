/**
 * Targets: the deep-sky object catalogue (OpenNGC with our names). Other modules import only
 * from here.
 */
export { constellationName } from "./constellations";
export { formatDec, formatMagnitude, formatRa, formatSize } from "./format";
export { fetchTarget, searchTargets, TARGET_CATEGORY_LABELS, targetCatalogueLabel, targetName, targetsNear } from "./targetsApi";
export type { NearbyTarget, Target, TargetCategory } from "./types";
