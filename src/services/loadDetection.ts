import {
  LOAD_ACTIVE_MIN_W,
  LOAD_JUMP_MULTIPLIER,
  LOAD_STABLE_TOLERANCE_PCT,
  LOAD_STABLE_TOLERANCE_W,
  LOAD_STABLE_WINDOW_MS,
  LOAD_VERIFICATION_MS,
  LOAD_ZERO_HOLD_MS,
} from "@/constants/battery";

// ============================================================
// LOAD DETECTION (raw hardware load)
//
// A load counts as plugged in when the outlet reports at least
// `LOAD_ACTIVE_MIN_W`. Registration waits until the reading is
// stable (a full sliding window with a small spread) and uses
// the window median, never the first sample of a surge.
//
// A later rise is suspicious when the stable load exceeds the
// last acknowledged level by more than the stability deadband
// (see `isStableRise`): any real increase means the user most
// likely plugged in another electronics.
// ============================================================

export interface LoadSample {
  at: number;
  loadW: number;
}

export interface StableWindowOptions {
  windowMs?: number;
  toleranceW?: number;
  tolerancePct?: number;
}

export interface StableWindowResult {
  stable: boolean;
  medianW: number;
  spreadW: number;
  toleranceW: number;
  sampleCount: number;
  coveredMs: number;
}

const toFinite = (
  value: number | null | undefined,
): number | null =>
  typeof value === "number" &&
  Number.isFinite(value)
    ? value
    : null;

export const isLoadActive = (
  loadW: number | null | undefined,
  thresholdW: number = LOAD_ACTIVE_MIN_W,
): boolean => {
  const current = toFinite(loadW);

  return current !== null && current >= thresholdW;
};

export const isZeroLoad = (
  loadW: number | null | undefined,
  thresholdW: number = LOAD_ACTIVE_MIN_W,
): boolean => {
  const current = toFinite(loadW);

  return current !== null && current < thresholdW;
};

export const isSuddenJump = (
  stableW: number | null | undefined,
  levelW: number | null | undefined,
  multiplier: number = LOAD_JUMP_MULTIPLIER,
): boolean => {
  const stable = toFinite(stableW);
  const level = toFinite(levelW);

  if (stable === null || level === null || level <= 0) {
    return false;
  }

  return stable > level * multiplier;
};

/**
 * Stable-rise check for the second-load verification prompt:
 * the stabilized load rose above the acknowledged level by
 * more than the stability deadband — max(1 W, 5% of level),
 * reusing the stable-window tolerances so same-device jitter
 * does not prompt. Any real rise (e.g. 20 W -> 30 W) fires.
 */
export const isStableRise = (
  stableW: number | null | undefined,
  levelW: number | null | undefined,
): boolean => {
  const stable = toFinite(stableW);
  const level = toFinite(levelW);

  if (stable === null || level === null || level <= 0) {
    return false;
  }

  const deadbandW = Math.max(
    LOAD_STABLE_TOLERANCE_W,
    level * LOAD_STABLE_TOLERANCE_PCT,
  );

  return stable > level + deadbandW;
};

export const medianOf = (
  values: readonly number[],
): number => {
  if (values.length === 0) {
    return 0;
  }

  const sorted = [...values].sort(
    (a, b) => a - b,
  );
  const middle = Math.floor(sorted.length / 2);

  if (sorted.length % 2 === 1) {
    return sorted[middle];
  }

  return (sorted[middle - 1] + sorted[middle]) / 2;
};

/**
 * Evaluate the trailing stability window. The window must be
 * fully covered by samples before it can be stable; the first
 * reading of a surge therefore never registers on its own.
 */
export const evaluateStableWindow = (
  samples: readonly LoadSample[],
  now: number,
  options: StableWindowOptions = {},
): StableWindowResult => {
  const windowMs =
    options.windowMs ?? LOAD_STABLE_WINDOW_MS;
  const minToleranceW =
    options.toleranceW ??
    LOAD_STABLE_TOLERANCE_W;
  const tolerancePct =
    options.tolerancePct ??
    LOAD_STABLE_TOLERANCE_PCT;

  const inWindow = samples.filter(
    (sample) =>
      Number.isFinite(sample.at) &&
      Number.isFinite(sample.loadW) &&
      sample.at <= now &&
      now - sample.at <= windowMs,
  );

  if (inWindow.length === 0) {
    return {
      stable: false,
      medianW: 0,
      spreadW: 0,
      toleranceW: minToleranceW,
      sampleCount: 0,
      coveredMs: 0,
    };
  }

  const values = inWindow.map(
    (sample) => sample.loadW,
  );
  const medianW = medianOf(values);
  const spreadW =
    Math.max(...values) - Math.min(...values);
  const toleranceW = Math.max(
    minToleranceW,
    Math.abs(medianW) * tolerancePct,
  );
  const coveredMs =
    now - Math.min(...inWindow.map(
      (sample) => sample.at,
    ));

  return {
    stable:
      inWindow.length >= 2 &&
      coveredMs >= windowMs &&
      spreadW <= toleranceW,
    medianW,
    spreadW,
    toleranceW,
    sampleCount: inWindow.length,
    coveredMs,
  };
};

/** True once a zero/near-zero condition has been held long enough. */
export const hasSustainedZero = (
  startedAt: number | null,
  now: number,
  holdMs: number = LOAD_ZERO_HOLD_MS,
): boolean =>
  startedAt !== null &&
  now >= startedAt &&
  now - startedAt >= holdMs;

// ------------------------------------------------------------
// Cutoff / critical-warning recovery helpers
//
// These are NOT plug-in detection. The critical warning clears
// once the bank has recovered AND the outlet is (near) empty.
// ------------------------------------------------------------

export interface DwellEvaluation {
  active: boolean;
  startedAt: number | null;
}

export const isLoadNearBaseline = (
  loadW: number | null | undefined,
  thresholdW: number = LOAD_ACTIVE_MIN_W,
): boolean => {
  const current = toFinite(loadW);

  return current !== null && current < thresholdW;
};

export const evaluateDwell = (
  conditionMet: boolean,
  startedAt: number | null,
  now: number,
  dwellMs: number = LOAD_VERIFICATION_MS,
): DwellEvaluation => {
  if (!conditionMet) {
    return { active: false, startedAt: null };
  }

  const nextStartedAt = startedAt ?? now;

  return {
    active: now - nextStartedAt >= dwellMs,
    startedAt: nextStartedAt,
  };
};
