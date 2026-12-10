/**
 * Astral colour palette: the ONE place the hex values live.
 *
 * Plain CommonJS on purpose: tailwind.config.js `require()`s it for class names
 * (bg-ink, text-cream, ...), and TypeScript code imports it (typed by palette.d.ts)
 * for places that can't take a class name (Skia drawings, navigation options).
 *
 * Rules:
 * - maroon: ONLY the framing box and polar alignment.
 * - go / maybe / poor: ONLY the night rating (always next to the word, never alone).
 * - tide: fills and borders only. Too dark to be text on the dark backgrounds.
 */
const palette = {
  ink: "#07101B", // cards, tab bar
  char: "#131415", // screen background
  deep: "#0D2944", // sky, illustration
  tide: "#12506F", // fills, selected states, sky
  cream: "#EBDFB7", // text, icons, primary highlight
  white: "#FFFFFF", // community text
  maroon: "#5D0205", // restricted, see above
  go: "#8FB39A",
  maybe: "#D9A441",
  poor: "#D48C7E",
};

module.exports = { palette };
