export type Precision = "seconds" | "minutes";

const pad = (n: number) => String(n).padStart(2, "0");

function sexagesimal(value: number, precision: Precision) {
  const unitsPerWhole = precision === "seconds" ? 3600 : 60;
  const total = Math.round(Math.abs(value) * unitsPerWhole);
  return {
    whole: Math.floor(total / unitsPerWhole),
    minutes: precision === "seconds" ? Math.floor((total % 3600) / 60) : total % 60,
    seconds: precision === "seconds" ? total % 60 : 0,
  };
}

/** Right ascension in hours → "05h 30m 00s" (or "05h 30m"). */
export function formatRA(hours: number, precision: Precision = "seconds"): string {
  const { whole, minutes, seconds } = sexagesimal(hours, precision);
  const base = `${pad(whole % 24)}h ${pad(minutes)}m`;
  return precision === "seconds" ? `${base} ${pad(seconds)}s` : base;
}

/** Declination in degrees → "-12° 30′ 00″" (or "-12° 30′"). */
export function formatDec(degrees: number, precision: Precision = "seconds"): string {
  const { whole, minutes, seconds } = sexagesimal(degrees, precision);
  const base = `${degrees < 0 ? "-" : "+"}${pad(whole)}° ${pad(minutes)}′`;
  return precision === "seconds" ? `${base} ${pad(seconds)}″` : base;
}
