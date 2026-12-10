/**
 * The nights the user can pick: tonight plus the next few.
 * Before noon, "tonight" still means the night that just ended
 * (someone checking at 2 am is still in that night).
 */
export function upcomingNights(now: Date, count: number): Date[] {
  const start = new Date(now);
  if (start.getHours() < 12) start.setDate(start.getDate() - 1);
  start.setHours(12, 0, 0, 0);
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return d;
  });
}

/** "Tonight", then short weekday + day in the phone's own language, e.g. "Thu 10". */
export function nightLabel(night: Date, index: number): string {
  if (index === 0) return "Tonight";
  return night.toLocaleDateString(undefined, { weekday: "short", day: "numeric" });
}
