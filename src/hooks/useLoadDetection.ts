import {
  useCallback,
  useEffect,
  useReducer,
  useRef,
} from "react";

import {
  ADDITIONAL_LOAD_DELTA_W,
  LOAD_BASELINE_W,
  LOAD_DETECTION_POLL_MS,
  MANDATORY_ADDITIONAL_LOAD_DWELL_MS,
  MANDATORY_INITIAL_LOAD_DWELL_MS,
} from "@/constants/battery";
import {
  evaluateAbsoluteLoadDwell,
  evaluateAbsoluteRecoveryDwell,
  isAbsoluteLoadDetected,
} from "@/services/loadDetection";
import {
  DEFAULT_RECOMMENDATION_CONFIG,
} from "@/services/recommendation";

export type LoadDetectionTrigger =
  | "initial-above-7"
  | "additional-load";

export type LoadDetectionEvent = {
  id: string;
  trigger: LoadDetectionTrigger;
  prevTotalW: number;
  newTotalW: number;
  deltaWatts: number;
  currentLoadW: number;
  solarW?: number;
  observedAt: number;
};

type UseLoadDetectionOptions = {
  loadW: number | null | undefined;
  lastSeenAt?: string | number | null;
  enabled?: boolean;
  maxObservationAgeMs?: number;
  solarW?: number | null;
  onConfirmed?: (event: LoadDetectionEvent) => void;
};

type LoadDetectionResult = {
  detected: boolean;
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
  solarW,
  onConfirmed,
}: UseLoadDetectionOptions): LoadDetectionResult {
  const candidateSinceRef = useRef<number | null>(
    null,
  );
  const candidateBaselineWRef = useRef(
    LOAD_BASELINE_W,
  );
  const recoverySinceRef = useRef<number | null>(
    null,
  );
  const reportedRef = useRef(false);
  const lastAcceptedLoadWRef = useRef(
    LOAD_BASELINE_W,
  );
  const riseSinceRef = useRef<number | null>(null);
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
    solarW,
    onConfirmed,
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
        solarW:
          typeof latestRef.current.solarW ===
              "number" &&
            Number.isFinite(
              latestRef.current.solarW,
            )
            ? Math.max(0, latestRef.current.solarW)
            : undefined,
        observedAt,
      };

      latestRef.current.onConfirmed?.(event);
    },
    [],
  );

  const evaluate = useCallback(() => {
    const latest = latestRef.current;

    if (!latest.enabled) {
      return;
    }

    const now = Date.now();
    const reading = toLoadW(latest.loadW);

    if (reading === null) {
      recoverySinceRef.current = null;
      if (!reportedRef.current) {
        candidateSinceRef.current = null;
      }
      return;
    }

    const current = reading;

    if (
      !isFreshObservation(
        latest.lastSeenAt,
        now,
        latest.maxObservationAgeMs,
      )
    ) {
      recoverySinceRef.current = null;
      if (!reportedRef.current) {
        candidateSinceRef.current = null;
      }

      return;
    }

    if (reportedRef.current) {
      const recovery = evaluateAbsoluteRecoveryDwell(
        current,
        recoverySinceRef.current,
        now,
      );

      recoverySinceRef.current = recovery.startedAt;

      if (recovery.active) {
        candidateSinceRef.current = null;
        recoverySinceRef.current = null;
        reportedRef.current = false;
        lastAcceptedLoadWRef.current =
          LOAD_BASELINE_W;
        riseSinceRef.current = null;
        setDetected(false);
        return;
      }

      let baselineW =
        lastAcceptedLoadWRef.current;

      // A sustained drop frees the baseline so removing + re-adding
      // an electronic can count as another new-load event. Small
      // fluctuations do not move it.
      if (
        current <
        baselineW - ADDITIONAL_LOAD_DELTA_W
      ) {
        baselineW = current;
        lastAcceptedLoadWRef.current = current;
        riseSinceRef.current = null;
      }

      if (
        current >=
        baselineW + ADDITIONAL_LOAD_DELTA_W
      ) {
        riseSinceRef.current =
          riseSinceRef.current ?? now;

        if (
          now - riseSinceRef.current >=
          MANDATORY_ADDITIONAL_LOAD_DWELL_MS
        ) {
          emitConfirmed(
            "additional-load",
            baselineW,
            current,
            now,
          );
          lastAcceptedLoadWRef.current = current;
          riseSinceRef.current = null;
        }
      } else {
        riseSinceRef.current = null;
      }

      return;
    }

    recoverySinceRef.current = null;

    if (!isAbsoluteLoadDetected(current)) {
      candidateSinceRef.current = null;
      candidateBaselineWRef.current =
        LOAD_BASELINE_W;
      setDetected(false);
      return;
    }

    if (candidateSinceRef.current === null) {
      candidateSinceRef.current = now;
      candidateBaselineWRef.current = current;
    }

    const result = evaluateAbsoluteLoadDwell(
      current,
      candidateSinceRef.current,
      now,
      MANDATORY_INITIAL_LOAD_DWELL_MS,
    );

    candidateSinceRef.current = result.startedAt;

    if (result.active) {
      reportedRef.current = true;
      lastAcceptedLoadWRef.current = current;
      riseSinceRef.current = null;
      setDetected(true);
      emitConfirmed(
        "initial-above-7",
        candidateBaselineWRef.current,
        current,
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
      solarW,
      onConfirmed,
    };

    evaluate();
  }, [
    enabled,
    evaluate,
    lastSeenAt,
    loadW,
    maxObservationAgeMs,
    solarW,
    onConfirmed,
  ]);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    const timer = setInterval(evaluate, LOAD_DETECTION_POLL_MS);

    return () => clearInterval(timer);
  }, [enabled, evaluate]);

  const reset = useCallback(() => {
    candidateSinceRef.current = null;
    candidateBaselineWRef.current =
      LOAD_BASELINE_W;
    recoverySinceRef.current = null;
    reportedRef.current = false;
    lastAcceptedLoadWRef.current =
      LOAD_BASELINE_W;
    riseSinceRef.current = null;
    setDetected(false);
  }, []);

  return { detected, reset };
}
