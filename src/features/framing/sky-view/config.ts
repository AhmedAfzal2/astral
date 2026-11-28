/** Settings for the sky view. Swap `image` for any equirectangular RA/Dec map. */
export const SKY_VIEW_CONFIG = {
  /**
   * Whole-sky image (ideally 2:1). Layout: equirectangular, RA increases to the LEFT
   * (as the sky looks from Earth), +90° Dec at the top, -90° at the bottom.
   * Placeholder until the real star map replaces this layer.
   */
  image: require("../../../../assets/images/sky-placeholder.jpg"),
  /** How many degrees of sky fit across the screen width. */
  fieldOfViewDegrees: 40,
  /** Layout size of one image tile in dp. It is scaled up on the GPU, never re-decoded larger. */
  tileWidth: 512,
} as const;
