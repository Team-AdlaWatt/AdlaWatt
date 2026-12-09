export const MAX_DISPLAY_HOURS_LEFT = 12;
export const MAX_DISPLAY_HOURS_LEFT_LABEL = `${MAX_DISPLAY_HOURS_LEFT}h+`;

export function formatHours(hours: number): string {
  if (!Number.isFinite(hours) || hours <= 0) return "0m";
  if (hours >= MAX_DISPLAY_HOURS_LEFT) {
    return MAX_DISPLAY_HOURS_LEFT_LABEL;
  }

  const totalMinutes = Math.round(hours * 60);

  if (totalMinutes >= MAX_DISPLAY_HOURS_LEFT * 60) {
    return MAX_DISPLAY_HOURS_LEFT_LABEL;
  }
  if (totalMinutes <= 0) return "0m";

  const h = Math.floor(totalMinutes / 60);
  const min = totalMinutes % 60;

  if (h === 0) return `${min}m`;
  if (min === 0) return `${h}h`;
  return `${h}h ${min}m`;
}
