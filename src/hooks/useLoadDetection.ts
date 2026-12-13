import {
  useCallback,
  useEffect,
  useReducer,
  useRef,
} from "react";

import {
  LOAD_ACTIVE_MIN_W,
  LOAD_DETECTION_POLL_MS,
  LOAD_STABLE_WINDOW_MS,
  LOAD_ZERO_HOLD_MS,
} from "@/constants/battery";
import {
  evaluateStableWindow,
  hasSustainedZero,
  isLoadActive,
  isStableRise,
  type LoadSample,
} from "@/services/loadDetection";
import {
  DEFAULT_RECOMMENDATION_CONFIG,
} from "@/services/recommendation";

export type LoadDetectionTrigger =
  | "initial-load"
  | "jump";

export type LoadDetectionEvent = {
  id: string;
  trigger: LoadDetectionTrigger;
  prevTotalW: number;
  newTotalW: number;
  deltaWatts: number;
  currentLoadW: number;
  observedAt: number;
};

type UseLoadDetectionOptions = {
  loadW: number | null | undefined;
  lastSeenAt?: string | number | null;
  enabled?: boolean;
  maxObservationAgeMs?: number;
  onConfirmed?: (event: LoadDetectionEvent) => void;
  /** Fired once when the outlet has held < 1W long enough to be unplugged. */
  onZeroLoad?: () => void;
};

type LoadDetectionResult = {
  detected: boolean;
  /** Accept the current stable level after register / "No, keep load". */
  acknowledgeLoad: (levelW: number | null | undefined) => void;
  reset: () => void;
};

const toTimestamp = (
  value: string | number | null | undefined,
): number | null => {
  if (typeof value === "number") {
    return Number.isFinite(value)
      ? value
      : null;
  }

  if (typeof value !== "string") {
    return null;
  }

  const parsed = Date.parse(value);

  return Number.isNaN(parsed)
    ? null
    : parsed;
};

const toLoadW = (
  value: number | null | undefined,
): number | null => {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0
  ) {
    return null;
  }

  return value;
};

const isFreshObservation = (
  lastSeenAt: string | number | null | undefined,
  now: number,
  maxObservationAgeMs: number,
): boolean => {
  if (lastSeenAt === undefined) {
    return true;
  }

  const observedAt = toTimestamp(lastSeenAt);

  if (observedAt === null) {
    return false;
  }

  const age = now - observedAt;

  return age >= 0 && age <= maxObservationAgeMs;
};

export function useLoadDetection({
  loadW,
  lastSeenAt,
  enabled = true,
  maxObservationAgeMs =
    DEFAULT_RECOMMENDATION_CONFIG.staleReadingMs,
  onConfirmed,
  onZeroLoad,
}: UseLoadDetectionOptions): LoadDetectionResult {
  const samplesRef = useRef<LoadSample[]>([]);
  /** Last acknowledged stable load; 0 means "nothing plugged in". */
  const levelWRef = useRef(0);
  /** One emission per stable event until it is acknowledged. */
  const pendingEmitRef = useRef(false);
  const zeroSinceRef = useRef<number | null>(null);
  const zeroHandledRef = useRef(false);
  const lastBelowWRef = useRef(0);
  const eventCounterRef = useRef(0);

  const [detected, setDetected] = useReducer(
    (_current: boolean, next: boolean) => next,
    false,
  );

  const latestRef = useRef({
    enabled,
    loadW,
    lastSeenAt,
    maxObservationAgeMs,
    onConfirmed,
    onZeroLoad,
  });

  const emitConfirmed = useCallback(
    (
      trigger: LoadDetectionTrigger,
      prevTotalW: number,
      newTotalW: number,
      observedAt: number,
    ) => {
      eventCounterRef.current += 1;

      const safePrevTotalW = Math.max(0, prevTotalW);
      const safeNewTotalW = Math.max(0, newTotalW);
      const event: LoadDetectionEvent = {
        id: `p_${observedAt}_${eventCounterRef.current}_${Math.random()
          .toString(36)
          .slice(2, 8)}`,
        trigger,
        prevTotalW: safePrevTotalW,
        newTotalW: safeNewTotalW,
        deltaWatts: Math.max(
          0,
          safeNewTotalW - safePrevTotalW,
        ),
        currentLoadW: safeNewTotalW,
        observedAt,
      };

      latestRef.current.onConfirmed?.(event);
    },
    [],
  );

  const evaluate = useCallback(() => {
    const latest = latestRef.current;

    if (!latest.enabled) {
      samplesRef.current = [];
      zeroSinceRef.current = null;
      return;
    }

    const now = Date.now();
    const reading = toLoadW(latest.loadW);

    if (
      reading === null ||
      !isFreshObservation(
        latest.lastSeenAt,
        now,
        latest.maxObservationAgeMs,
      )
    ) {
      samplesRef.current = [];
      zeroSinceRef.current = null;
      return;
    }

    const samples = [
      ...samplesRef.current,
      { at: now, loadW: reading },
    ].filter(
      (sample) =>
        now - sample.at <= LOAD_STABLE_WINDOW_MS,
    );
    samplesRef.current = samples;

    // ---- Zero load: re-arm detection and tell the app to auto-unplug. ----
    // A sub-1 W outlet is an empty outlet: the next plug-in is a
    // fresh load measured from 0 W.
    if (!isLoadActive(reading)) {
      lastBelowWRef.current = 0;
      zeroSinceRef.current =
        zeroSinceRef.current ?? now;

      if (
        hasSustainedZero(
          zeroSinceRef.current,
          now,
          LOAD_ZERO_HOLD_MS,
        )
      ) {
        levelWRef.current = 0;
        pendingEmitRef.current = false;
        setDetected(false);

        if (!zeroHandledRef.current) {
          zeroHandledRef.current = true;
          latest.onZeroLoad?.();
        }
      }

      return;
    }

    zeroSinceRef.current = null;
    zeroHandledRef.current = false;

    if (pendingEmitRef.current) {
      return;
    }

    // Immediate initial detection: when nothing is registered and
    // the outlet reads above 0W, open registration right away (no
    // stability delay). The panel shows the live watts as they settle.
    if (levelWRef.current <= 0 && isLoadActive(reading)) {
      pendingEmitRef.current = true;
      levelWRef.current = reading;
      setDetected(true);
      emitConfirmed(
        "initial-load",
        lastBelowWRef.current,
        reading,
        now,
      );
      return;
    }

    const window = evaluateStableWindow(
      samples,
      now,
    );

    if (
      !window.stable ||
      !isLoadActive(window.medianW)
    ) {
      return;
    }

    const stableW = window.medianW;
    const level = levelWRef.current;

    if (level <= 0) {
      pendingEmitRef.current = true;
      levelWRef.current = stableW;
      setDetected(true);
      emitConfirmed(
        "initial-load",
        lastBelowWRef.current,
        stableW,
        now,
      );
      return;
    }

    if (isStableRise(stableW, level)) {
      pendingEmitRef.current = true;
      emitConfirmed(
        "jump",
        level,
        stableW,
        now,
      );
    }
  }, [emitConfirmed]);

  useEffect(() => {
    latestRef.current = {
      enabled,
      loadW,
      lastSeenAt,
      maxObservationAgeMs,
      onConfirmed,
      onZeroLoad,
    };

    evaluate();
  }, [
    enabled,
    evaluate,
    lastSeenAt,
    loadW,
    maxObservationAgeMs,
    onConfirmed,
    onZeroLoad,
  ]);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    const timer = setInterval(
      evaluate,
      LOAD_DETECTION_POLL_MS,
    );

    return () => clearInterval(timer);
  }, [enabled, evaluate]);

  const acknowledgeLoad = useCallback(
    (levelW: number | null | undefined) => {
      const value =
        typeof levelW === "number" &&
        Number.isFinite(levelW)
          ? Math.max(0, levelW)
          : 0;

      levelWRef.current = value;
      pendingEmitRef.current = false;

      if (value >= LOAD_ACTIVE_MIN_W) {
        zeroSinceRef.current = null;
      }

      setDetected(value >= LOAD_ACTIVE_MIN_W);
    },
    [],
  );

  const reset = useCallback(() => {
    samplesRef.current = [];
    levelWRef.current = 0;
    pendingEmitRef.current = false;
    zeroSinceRef.current = null;
    zeroHandledRef.current = false;
    lastBelowWRef.current = 0;
    setDetected(false);
  }, []);

  return { detected, acknowledgeLoad, reset };
}
