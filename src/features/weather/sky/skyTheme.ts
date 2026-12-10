import { mix, palette } from "@/shared/theme";

/**
 * Colours of the header scene, chosen from the Sun's altitude rather than the clock.
 * That way dawn, day, dusk and night look right in any country and any season
 * (e.g. long summer twilight in the north, short twilight near the equator).
 * Every colour is a blend of palette colours, so the scene always stays on-brand.
 */
export type SkyTheme = {
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  /** Soft light near the horizon around the Sun (dawn/dusk), 0..1. */
  glow: number;
  mountainFar: string;
  mountainMid: string;
  mountainNear: string;
  /** 0 = no stars (day), 1 = full night. */
  stars: number;
};

const { ink, deep, tide, cream, char } = palette;

/** Key looks at given Sun altitudes (degrees). Between two keys the colours blend smoothly. */
const KEYS: { sunAlt: number; theme: SkyTheme }[] = [
  {
    sunAlt: -18, // astronomical night
    theme: {
      skyTop: ink, skyMid: mix(ink, deep, 0.6), skyBottom: deep, glow: 0,
      mountainFar: mix(tide, ink, 0.45), mountainMid: mix(deep, ink, 0.25), mountainNear: char,
      stars: 1,
    },
  },
  {
    sunAlt: -12, // nautical twilight
    theme: {
      skyTop: ink, skyMid: deep, skyBottom: mix(deep, tide, 0.6), glow: 0.12,
      mountainFar: mix(tide, ink, 0.35), mountainMid: mix(deep, ink, 0.2), mountainNear: char,
      stars: 0.55,
    },
  },
  {
    sunAlt: -6, // blue hour
    theme: {
      skyTop: deep, skyMid: mix(deep, tide, 0.6), skyBottom: tide, glow: 0.35,
      mountainFar: mix(deep, tide, 0.35), mountainMid: mix(deep, ink, 0.3), mountainNear: char,
      stars: 0.15,
    },
  },
  {
    sunAlt: 0, // sunrise / sunset
    theme: {
      skyTop: deep, skyMid: tide, skyBottom: mix(tide, cream, 0.45), glow: 0.6,
      mountainFar: mix(deep, tide, 0.5), mountainMid: deep, mountainNear: char,
      stars: 0,
    },
  },
  {
    sunAlt: 8, // golden hour
    theme: {
      skyTop: mix(tide, deep, 0.3), skyMid: tide, skyBottom: mix(tide, cream, 0.35), glow: 0.25,
      mountainFar: mix(tide, cream, 0.18), mountainMid: mix(deep, tide, 0.6), mountainNear: deep,
      stars: 0,
    },
  },
  {
    sunAlt: 25, // full day
    theme: {
      skyTop: tide, skyMid: mix(tide, cream, 0.18), skyBottom: mix(tide, cream, 0.42), glow: 0.1,
      mountainFar: mix(tide, cream, 0.3), mountainMid: mix(deep, tide, 0.7), mountainNear: deep,
      stars: 0,
    },
  },
];

const COLOR_KEYS = [
  "skyTop", "skyMid", "skyBottom", "mountainFar", "mountainMid", "mountainNear",
] as const;

function blend(a: SkyTheme, b: SkyTheme, t: number): SkyTheme {
  const out = {
    glow: a.glow + (b.glow - a.glow) * t,
    stars: a.stars + (b.stars - a.stars) * t,
  } as SkyTheme;
  for (const k of COLOR_KEYS) out[k] = mix(a[k], b[k], t);
  return out;
}

export function skyThemeFor(sunAlt: number): SkyTheme {
  if (sunAlt <= KEYS[0].sunAlt) return KEYS[0].theme;
  for (let i = 1; i < KEYS.length; i++) {
    const lo = KEYS[i - 1];
    const hi = KEYS[i];
    if (sunAlt <= hi.sunAlt) {
      return blend(lo.theme, hi.theme, (sunAlt - lo.sunAlt) / (hi.sunAlt - lo.sunAlt));
    }
  }
  return KEYS[KEYS.length - 1].theme;
}
