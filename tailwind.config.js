const { palette } = require("./src/shared/theme/palette");

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}", "./app/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      // bg-ink, text-cream, bg-tide/40, ... (values live in src/shared/theme/palette.js)
      colors: palette,
      // Android's standard text sizes, in px. The built-in text-sm, text-base, ... come out 12% smaller on phones.
      fontSize: {
        caption: ["12px", "16px"],
        label: ["14px", "20px"],
        body: ["16px", "24px"],
        heading: ["18px", "28px"],
        title: ["20px", "28px"],
        display: ["24px", "32px"],
      },
    },
  },
  plugins: [],
};
