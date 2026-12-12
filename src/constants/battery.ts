// ============================================================
// BATTERY REFERENCE CONSTANTS
//
// Single source of truth for the battery bank used by the
// recommendation engine, the battery gauge, the electronics
// wattage caps, and the in-app advisory copy.
//
// Bank: 12.6 V x 60 Ah = 756 Wh total.
// 80% DoD leaves 151.2 Wh protected reserve and 604.8 Wh
// usable energy.
//
// Keep this module pure (no React Native imports) so it can
// be verified anywhere.
// ============================================================

/** Total bank energy at 100% SoC. */
export const BATTERY_CAPACITY_WH = 756;

/** 20% SoC floor the engine never counts as usable. */
export const BATTERY_RESERVE_WH = 151.2;

/** 80% depth-of-discharge window available to loads. */
export const BATTERY_USABLE_WH = 604.8;

/** Largest wattage a single electronics may declare. */
export const BATTERY_MAX_ELECTRONICS_W = 600;

/** Nominal bank voltage used in the capacity calculation. */
export const BATTERY_NOMINAL_VOLTAGE = 12.6;

/** Rated bank capacity. */
export const BATTERY_CAPACITY_AH = 60;

/** Maximum permitted depth of discharge. */
export const BATTERY_DOD = 0.8;

/**
 * Inverter idle draw. Used ONLY by capacity / safety math;
 * load detection and runtime displays do not use it.
 */
export const INVERTER_IDLE_W = 6;

/** Inverter conversion efficiency used by the engine. */
export const INVERTER_EFFICIENCY = 0.9;

/** Raw load at or above this value counts as plugged in. */
export const LOAD_ACTIVE_MIN_W = 1;

/** A jump is suspicious when stable load exceeds the last level by this factor. */
export const LOAD_JUMP_MULTIPLIER = 2;

/** Sliding window used to prove the reading is stable. */
export const LOAD_STABLE_WINDOW_MS = 2_000;

/** Minimum acceptable spread inside the stability window. */
export const LOAD_STABLE_TOLERANCE_W = 1;

/** Spread allowance as a fraction of the stable median. */
export const LOAD_STABLE_TOLERANCE_PCT = 0.05;

/** Sustained sub-threshold time that means "nothing plugged in". */
export const LOAD_ZERO_HOLD_MS = 2_000;

/** Poll rendered-ready `current_load` readings without adding app-side delay. */
export const LOAD_DETECTION_POLL_MS = 250;

/**
 * Dwell used only by the cutoff/critical-warning recovery path
 * (not by plug-in detection).
 */
export const LOAD_VERIFICATION_MS = 30_000;
