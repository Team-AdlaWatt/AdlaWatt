// Formats a duration estimate (hours, fractional) for display.
// There is NO artificial cap: the value is whatever the caller's
// estimate is (measured load, usable Wh above reserve, solar).
// Durations of 48h+ are shown in days ("25d 4h") instead of
// mega-hours so long trickle-load estimates stay readable.
export function formatHours(hours: number): string {
  if (!Number.isFinite(hours) || hours <= 0) return "0m";

  const totalMinutes = Math.round(hours * 60);
  if (totalMinutes <= 0) return "0m";

  if (totalMinutes >= 48 * 60) {
    const days = Math.floor(totalMinutes / (24 * 60));
    const remHours = Math.floor((totalMinutes % (24 * 60)) / 60);
    return remHours > 0 ? `${days}d ${remHours}h` : `${days}d`;
  }

  const h = Math.floor(totalMinutes / 60);
  const min = totalMinutes % 60;

  if (h === 0) return `${min}m`;
  if (min === 0) return `${h}h`;
  return `${h}h ${min}m`;
}
