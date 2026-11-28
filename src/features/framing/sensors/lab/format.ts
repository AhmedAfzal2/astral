const pad = (n: number) => String(n).padStart(2, "0");

/** Splits a positive value into whole units, minutes and seconds. */
function sexagesimal(value: number) {
  const totalSeconds = Math.round(Math.abs(value) * 3600);
  return {
    whole: Math.floor(totalSeconds / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
  };
}

/** 5.5 → "05h 30m 00s" */
export function formatRA(hours: number): string {
  const { whole, minutes, seconds } = sexagesimal(hours);
  return `${pad(whole % 24)}h ${pad(minutes)}m ${pad(seconds)}s`;
}

/** -12.5 → "-12° 30′ 00″" */
export function formatDec(deg: number): string {
  const { whole, minutes, seconds } = sexagesimal(deg);
  return `${deg < 0 ? "-" : "+"}${pad(whole)}° ${pad(minutes)}′ ${pad(seconds)}″`;
}

export const fixed = (n: number, digits = 2) => n.toFixed(digits);
