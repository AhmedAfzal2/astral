/** Settings for the sky view. Swap `image` for any equirectangular RA/Dec map. */
export const SKY_VIEW_CONFIG = {
  /**
   * Whole-sky image (ideally 2:1). Layout: equirectangular, RA increases to the LEFT
   * (as the sky looks from Earth), +90° Dec at the top, -90° at the bottom.
   * Placeholder until the real star map replaces this layer: generated from the Yale Bright
   * Star Catalogue (9,096 stars, J2000), with an RA/Dec grid and 20 labeled bright stars.
   */
  image: require("../../../../assets/images/starmap-placeholder.jpg"),
  /** How many degrees of sky fit across the screen width at start (pinch changes it). */
  fieldOfViewDegrees: 40,
  /** Zoom limits: ~1° ≈ a typical astrophotography telescope view; 120° ≈ wide naked-eye view. */
  minFieldOfViewDegrees: 1,
  maxFieldOfViewDegrees: 120,
  /** Layout size of one image tile in dp. It is scaled up on the GPU, never re-decoded larger. */
  tileWidth: 512,
} as const;
