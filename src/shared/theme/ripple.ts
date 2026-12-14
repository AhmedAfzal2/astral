import { withAlpha } from "./color";
import { palette } from "./palette";

const color = withAlpha(palette.white, 0.15);

/** Android touch feedback for `android_ripple`. iOS ignores it. */
export const ripple = {
  /** Rows and text. */
  row: { color },
  /** Photos, where the ripple has to be drawn on top. */
  photo: { color, foreground: true },
  /** Icons: a circle that spreads past the icon. */
  icon: { color, borderless: true, radius: 24 },
  /** Cream buttons. */
  button: { color: withAlpha(palette.ink, 0.2) },
};
