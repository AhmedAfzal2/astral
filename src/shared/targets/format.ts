/** Right ascension in hours, minutes and seconds: "05h 35m 17s". */
export function formatRa(raDeg: number): string {
  const total = Math.round((raDeg / 15) * 3600) % (24 * 3600);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(total / 3600))}h ${pad(Math.floor((total % 3600) / 60))}m ${pad(total % 60)}s`;
}

/** Declination in degrees, arcminutes and arcseconds: "−05° 23′ 28″". */
export function formatDec(decDeg: number): string {
  const total = Math.round(Math.abs(decDeg) * 3600);
  const pad = (n: number) => String(n).padStart(2, "0");
  const sign = decDeg < 0 && total > 0 ? "−" : "+";
  return `${sign}${pad(Math.floor(total / 3600))}° ${pad(Math.floor((total % 3600) / 60))}′ ${pad(total % 60)}″`;
}

type AngleUnit = "deg" | "arcmin" | "arcsec";

function angleUnit(arcmin: number): AngleUnit {
  if (arcmin >= 60) return "deg";
  if (arcmin >= 1) return "arcmin";
  return "arcsec";
}

function formatAngle(arcmin: number, unit: AngleUnit): string {
  if (unit === "deg") return `${Number((arcmin / 60).toFixed(1))}°`;
  if (unit === "arcmin") return `${Number(arcmin.toFixed(1))}′`;
  return `${Math.max(1, Math.round(arcmin * 60))}″`;
}

/**
 * Apparent size, "3.2° × 1°", "65′ × 60′" or "45″" for a round or unmeasured minor axis. Both
 * axes use the unit that suits the larger one.
 */
export function formatSize(majorArcmin: number | null, minorArcmin: number | null): string | null {
  if (majorArcmin === null) return null;
  const unit = angleUnit(Math.max(majorArcmin, minorArcmin ?? 0));
  const major = formatAngle(majorArcmin, unit);
  if (minorArcmin === null) return major;
  const minor = formatAngle(minorArcmin, unit);
  return minor === major ? major : `${major} × ${minor}`;
}

/** Brightness with its band: "4.0 (V)". Lower is brighter. */
export function formatMagnitude(magnitude: number | null, band: "V" | "B" | null): string | null {
  if (magnitude === null) return null;
  return `${magnitude.toFixed(1)}${band ? ` (${band})` : ""}`;
}
