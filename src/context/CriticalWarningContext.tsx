import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useReducer,
} from "react";

import { useMonitoringContext } from "@/context/MonitoringContext";
import {
  ENERGY_CUTOFF_SOC,
} from "@/services/batteryEnergy";

type CriticalWarningContextValue = {
  active: boolean;
  recovering: boolean;
};

type CriticalWarningState = {
  active: boolean;
  recovering: boolean;
};

type CriticalWarningAction =
  | "critical"
  | "idle"
  | "recovering"
  | "cleared";

const CriticalWarningContext =
  createContext<CriticalWarningContextValue | null>(
    null,
  );

const FALLBACK: CriticalWarningContextValue = {
  active: false,
  recovering: false,
};

const reducer = (
  state: CriticalWarningState,
  action: CriticalWarningAction,
): CriticalWarningState => {
  switch (action) {
    case "critical":
      return { active: true, recovering: false };
    case "idle":
      return state.recovering
        ? { active: true, recovering: false }
        : state;
    case "recovering":
      return state.recovering
        ? state
        : { active: true, recovering: true };
    case "cleared":
      return { active: false, recovering: false };
  }
};

export function CriticalWarningProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const {
    monitoring,
    dbReadingFresh,
  } = useMonitoringContext();
  const [state, dispatch] = useReducer(reducer, {
    active: false,
    recovering: false,
  });

  // Hoisted so the memo dependency is exactly the value the callback
  // reads (the compiler infers `monitoring` otherwise).
  const batteryLevel = monitoring?.battery_level;

  // Percentage-only rule for the "Unplug unnecessary electronics"
  // panel: shown at or below the 20% reserve floor, gone above
  // it. Voltage/DoD protection banners are unaffected (they are
  // driven separately by deriveProtectionState on the dashboard).
  const critical = useMemo(() => {
    if (!dbReadingFresh) {
      return false;
    }

    const soc =
      typeof batteryLevel === "number" &&
      Number.isFinite(batteryLevel)
        ? batteryLevel
        : null;

    return soc !== null && soc <= ENERGY_CUTOFF_SOC;
  }, [batteryLevel, dbReadingFresh]);

  useEffect(() => {
    if (!dbReadingFresh) {
      if (state.active || state.recovering) {
        dispatch("cleared");
      }
      return;
    }

    if (critical) {
      if (!state.active) {
        dispatch("critical");
      }
      return;
    }

    // Above the floor (or no fresh SoC): clear immediately —
    // normal flow (mandatory registration panel etc.) resumes.
    if (state.active || state.recovering) {
      dispatch("cleared");
    }
  }, [
    critical,
    dbReadingFresh,
    state.active,
    state.recovering,
  ]);

  const value = useMemo(
    () => ({
      active: state.active,
      recovering: state.recovering,
    }),
    [state],
  );

  return (
    <CriticalWarningContext.Provider value={value}>
      {children}
    </CriticalWarningContext.Provider>
  );
}

export function useCriticalWarning() {
  return useContext(CriticalWarningContext) ?? FALLBACK;
}
