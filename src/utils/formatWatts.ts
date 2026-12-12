// ============================================================
// WATT DISPLAY / STORAGE
//
// Hardware and Postgres both return long floats
// (`23.000000000000000`). Every user-facing watt value is
// shown and stored as a whole watt, so the app never renders
// raw float noise.
// ============================================================

/** Whole-watt value; invalid or negative input becomes 0. */
export function roundWatts(
  value: number | null | undefined,
): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return 0;
  }

  return Math.max(0, Math.round(value));
}

/** Compact label used across the electronics UI. */
export function formatWatts(
  value: number | null | undefined,
): string {
  return `${roundWatts(value)} W`;
}

/** Watt-hour label for battery / remaining energy values. */
export function formatWh(
  value: number | null | undefined,
): string {
  return `${roundWatts(value)} Wh`;
}
