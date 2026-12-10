export { palette } from "./palette";
export { mix, withAlpha } from "./color";

export type PaletteColor = keyof typeof import("./palette").palette;
