// ============================================================
// WATT DISPLAY / STORAGE
//
// Hardware and Postgres both return long floats
// (`10.29203203`). Every user-facing/stored watt value is
// normalized to max 2 decimals, so the app never renders or
// writes raw float noise.
// ============================================================

/** Normalized watt value (max 2 decimals); invalid/negative => 0. */
export function roundWatts(
  value: number | null | undefined,
): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return 0;
  }

  return Math.max(0, Math.round(value * 100) / 100);
}

/** Fixed 2-decimal watt label used across the electronics UI. */
export function formatWatts(
  value: number | null | undefined,
): string {
  return `${roundWatts(value).toFixed(2)} W`;
}

/** Fixed 2-decimal watt-hour label for battery / remaining energy values. */
export function formatWh(
  value: number | null | undefined,
): string {
  return `${roundWatts(value).toFixed(2)} Wh`;
}
