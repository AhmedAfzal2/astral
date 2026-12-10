const { palette } = require("./src/shared/theme/palette");

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}", "./app/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      // bg-ink, text-cream, bg-tide/40, ... (values live in src/shared/theme/palette.js)
      colors: palette,
    },
  },
  plugins: [],
};
