import { useNavigation } from "expo-router";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { BackHandler, DeviceEventEmitter } from "react-native";

import MandatoryRegisterPanel, {
  type AdviceLevel,
  type CapacityViolationOptions,
  type MandatoryRegisterPayload,
  type PlugInDetection,
} from "@/components/forms/MandatoryRegisterPanel";
import OverloadModal from "@/components/forms/OverloadModal";
import UnpluggedPopupModal from "@/components/forms/UnpluggedPopupModal";
import { useMonitoringContext } from "@/context/MonitoringContext";
import type { LoadDetectionEvent } from "@/hooks/useLoadDetection";
import { useLoadDetection } from "@/hooks/useLoadDetection";
import { getAuthenticatedUserSafe } from "@/lib/supabase";
import {
  emitElectronicsRegistrationCompleted,
  emitElectronicsRenderedRestore,
  ELECTRONICS_UNPLUGGED_EVENT,
} from "@/services/electronicsEvents";
import { registerElectronics } from "@/services/electronicsRegistration";
import {
  fetchMonitoringRowForUserResult,
} from "@/services/monitoringService";
import type { BatteryStateInput } from "@/services/recommendation";
import { evaluateSelection } from "@/services/recommendationSelection";
import { getSystemFlowMetrics } from "@/services/systemFlow";

type BeforeRemoveNavigation = {
  addListener: (
    event: "beforeRemove",
    handler: (event: { preventDefault: () => void }) => void,
  ) => () => void;
};

// ============================================================
// PRODUCTION ELECTRONICS DETECTION + CUTOFF
// Shared across every dashboard screen. No demo path.
// ============================================================

const SAFE_META = { label: "Safe", bg: "#DCFCE7", text: "#166534" };
const CAUTION_META = { label: "Caution", bg: "#FEF3C7", text: "#92400E" };
const BLOCKED_META = { label: "Blocked", bg: "#FEE2E2", text: "#991B1B" };

const MINIMIZE_REOPEN_MS = 10_000;

function toFinite(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function makeDetection(event: LoadDetectionEvent): PlugInDetection {
  return {
    id: event.id,
    deltaWatts: event.deltaWatts,
    prevTotal: event.prevTotalW,
    newTotal: event.newTotalW,
    suggestedName: "",
    currentLoadW: event.currentLoadW,
  };
}

async function readCurrentTotalLoadW(): Promise<number | null> {
  try {
    const user = await getAuthenticatedUserSafe();
    if (!user) return null;

    const result = await fetchMonitoringRowForUserResult(user.id);
    if (result.status !== "ok") return null;

    const value = result.row["INA228 Load Side battery load"];
    if (typeof value !== "number" || !Number.isFinite(value)) {
      return null;
    }

    return Math.max(0, value);
  } catch {
    return null;
  }
}

export default function ElectronicsDetectionManager({
  children,
}: {
  children?: React.ReactNode;
}) {
  const navigation =
    useNavigation() as unknown as BeforeRemoveNavigation;

  const {
    monitoring,
    stale,
    deviceOnline,
    dbReadingFresh,
    refresh: refreshMonitoring,
  } = useMonitoringContext();

  const [mandatoryPanelVisible, setMandatoryPanelVisible] = useState(false);
  const [pendingDetections, setPendingDetections] = useState<PlugInDetection[]>([]);
  const pendingRef = useRef<PlugInDetection[]>([]);
  const mandatoryVisibleRef = useRef(false);
  const countdownTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const reopenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [unpluggedModalVisible, setUnpluggedModalVisible] = useState(false);
  const [unpluggedElectronics, setUnpluggedElectronics] = useState("");

  const [overloadClearedKey, setOverloadClearedKey] = useState<string | null>(null);
  const [cutoffError, setCutoffError] = useState<string | null>(null);

  const isOnline = Boolean(deviceOnline) && !stale;
  const soc = toFinite(monitoring?.battery_level);
  const loadW = Math.max(0, toFinite(monitoring?.current_load) ?? 0);
  const solarW = Math.max(0, toFinite(monitoring?.solar_input) ?? 0);
  const usableWh = Math.max(0, toFinite(monitoring?.watt_hours) ?? 0);
  const voltage = Math.max(0, toFinite(monitoring?.voltage) ?? 0);

  const recommendationBattery = useMemo(
    (): BatteryStateInput | null =>
      monitoring
        ? {
            soc: monitoring.battery_level ?? 0,
            voltage: monitoring.voltage ?? 0,
            remainingWh: monitoring.watt_hours ?? 0,
            dod: monitoring.dod_status ?? undefined,
            currentLoadW: monitoring.current_load ?? undefined,
          }
        : null,
    [monitoring],
  );

  const flowMetrics = useMemo(
    () =>
      getSystemFlowMetrics({
        soc,
        loadW,
        solarW,
        usableWh,
        energyStatus:
          soc == null
            ? "waiting"
            : soc <= 20
              ? "critical"
              : soc <= 40
                ? "warning"
                : "normal",
        online: isOnline,
      }),
    [soc, loadW, solarW, usableWh, isOnline],
  );

  const totalLoadW = loadW;
  const safeMaxW = Math.max(0, flowMetrics.safeMaxW);
  const mandatoryActive = pendingDetections.length > 0;

  const setPending = useCallback((next: PlugInDetection[]) => {
    pendingRef.current = next;
    setPendingDetections(next);
  }, []);

  const clearCountdown = useCallback(() => {
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    if (reopenTimerRef.current) {
      clearTimeout(reopenTimerRef.current);
      reopenTimerRef.current = null;
    }
  }, []);

  const openMandatoryPanel = useCallback(() => {
    clearCountdown();
    mandatoryVisibleRef.current = true;
    setMandatoryPanelVisible(true);
  }, [clearCountdown]);

  const startCountdown = useCallback(() => {
    clearCountdown();
    let remainingSeconds = MINIMIZE_REOPEN_MS / 1000;
    countdownTimerRef.current = setInterval(() => {
      remainingSeconds -= 1;
      if (remainingSeconds <= 0) {
        clearCountdown();
        if (pendingRef.current.length > 0) openMandatoryPanel();
      }
    }, 1000);
  }, [clearCountdown, openMandatoryPanel]);

  useEffect(() => clearCountdown, [clearCountdown]);

  useEffect(() => {
    if (!mandatoryActive) return;

    const removeBeforeRemove = navigation.addListener(
      "beforeRemove",
      (event) => {
        event.preventDefault();
      },
    );
    const backSubscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => true,
    );

    return () => {
      removeBeforeRemove();
      backSubscription.remove();
    };
  }, [mandatoryActive, navigation]);

  useEffect(() => {
    const subscription = DeviceEventEmitter.addListener(
      ELECTRONICS_UNPLUGGED_EVENT,
      (payload: { electronicsName?: string }) => {
        setUnpluggedElectronics(payload?.electronicsName || "Electronics");
        setUnpluggedModalVisible(true);
      },
    );
    return () => subscription.remove();
  }, []);

  const handlePlugDetected = useCallback(
    (event: LoadDetectionEvent) => {
      const detection = makeDetection(event);
      setPending([...pendingRef.current, detection]);
      if (!mandatoryVisibleRef.current) openMandatoryPanel();
    },
    [openMandatoryPanel, setPending],
  );

  useLoadDetection({
    loadW,
    lastSeenAt: monitoring?.last_seen ?? null,
    enabled: isOnline && flowMetrics.online,
    solarW,
    onConfirmed: handlePlugDetected,
  });

  const onMandatoryMinimize = useCallback(() => {
    mandatoryVisibleRef.current = false;
    setMandatoryPanelVisible(false);
    startCountdown();
  }, [startCountdown]);

  const handleMandatoryRegister = useCallback(
    async (payload: MandatoryRegisterPayload) => {
      try {
        if (payload.source === "recent") {
          // Rendered-only restoration. Existing `electronics` row stays untouched.
          const isGiven = payload.recentType === "given";
          const appId = payload.recentId ?? payload.appId ?? null;
          const renderedId =
            (isGiven
              ? payload.catalogKey ?? appId
              : appId) ??
            payload.name;

          emitElectronicsRenderedRestore({
            id: renderedId,
            name: payload.name,
            watts: payload.watts,
            area: payload.area.trim(),
            imageUrl: payload.recentImageUrl ?? null,
            source: isGiven ? "catalog" : "custom",
            appId,
            catalogKey: payload.catalogKey ?? null,
          });
        } else {
          await registerElectronics(payload);
          emitElectronicsRegistrationCompleted();
          await refreshMonitoring();
        }
      } catch (error) {
        console.error("Mandatory registration failed", error);
        mandatoryVisibleRef.current = true;
        setMandatoryPanelVisible(true);
        throw error;
      }

      const processedId = payload.detection.id;
      const rest = pendingRef.current.filter((item) => item.id !== processedId);
      setPending(rest);
      clearCountdown();
      mandatoryVisibleRef.current = rest.length > 0;
      setMandatoryPanelVisible(rest.length > 0);
    },
    [clearCountdown, refreshMonitoring, setPending],
  );

  // ==========================================================
  // CAPACITY
  // ==========================================================
  const capacityViolationFor = useCallback(
    (watts: number, options: CapacityViolationOptions = {}): string | null => {
      if (!flowMetrics.online) return "Device is offline — cannot add electronics.";
      if (flowMetrics.cutoff) return "Battery at 20% Reserve Cutoff — CANNOT be used! Recharge required.";

      const proposedAdditionalW = options.alreadyAdded ? 0 : Math.max(0, watts);
      const projectedTotal = totalLoadW + proposedAdditionalW;
      if (projectedTotal > safeMaxW) {
        return `Total ${Math.round(projectedTotal)}W exceeds safe limit (${safeMaxW}W${
          soc != null ? ` at ${Math.round(soc)}% SoC` : ""
        })!`;
      }
      return null;
    },
    [flowMetrics, totalLoadW, safeMaxW, soc],
  );

  const adviceFor = useCallback(
    (watts: number): AdviceLevel => {
      if (!flowMetrics.online) return { label: "Offline", bg: "#E5E7EB", text: "#374151" };
      if (flowMetrics.cutoff) return BLOCKED_META;
      if (capacityViolationFor(watts, { alreadyAdded: false })) {
        return { label: "Blocked", bg: BLOCKED_META.bg, text: BLOCKED_META.text };
      }

      const evaluation = evaluateSelection(
        recommendationBattery,
        [{ id: "preview", name: "Electronics", watts: String(watts), area: "—", imageKey: null, imageUrl: null }],
        { deviceOnline: deviceOnline ?? false, readingFresh: dbReadingFresh, alternativesLimit: 0 },
      );

      if (evaluation.verdict === "notRecommended") {
        return { label: "Blocked", bg: BLOCKED_META.bg, text: BLOCKED_META.text };
      }
      if (evaluation.verdict === "care") {
        return { label: "Caution", bg: CAUTION_META.bg, text: CAUTION_META.text };
      }
      return { label: "Safe", bg: SAFE_META.bg, text: SAFE_META.text };
    },
    [flowMetrics, capacityViolationFor, recommendationBattery, deviceOnline, dbReadingFresh],
  );

  // ==========================================================
  // CUTOFF / OVERLOAD
  // ==========================================================
  const overloadActive =
    isOnline &&
    flowMetrics.online &&
    totalLoadW > safeMaxW;

  const overW = overloadActive
    ? Math.max(1, Math.ceil(totalLoadW - safeMaxW))
    : 0;

  const overloadKey = overloadActive
    ? `o:${Math.round(totalLoadW)}:${safeMaxW}:${Math.round(totalLoadW - safeMaxW)}`
    : null;
  const overloadVisible = overloadActive && overloadClearedKey !== overloadKey;

  const netDrain = Math.max(0, totalLoadW - solarW);
  const minsLeft =
    usableWh > 0 && netDrain > 0
      ? Math.max(1, Math.round((usableWh / netDrain) * 60))
      : 0;

  const overloadReason = `Total ${Math.round(totalLoadW)}W exceeds safe limit (${safeMaxW}W${
    soc != null ? ` at ${Math.round(soc)}% SoC` : ""
  })!`;

  const consequence1 = flowMetrics.cutoff
    ? "Battery is ALREADY at 20% cutoff — cannot be used!"
    : `Battery will hit 20% cutoff in just ${minsLeft} minutes!`;

  const ampsFromBattery = voltage > 0 ? (totalLoadW / voltage).toFixed(1) : "—";
  const consequence2 = `Drawing ${ampsFromBattery} A from battery bank — heats cells & inverter!`;

  useEffect(() => {
    if (overloadVisible) {
      // Logging remains app-side; physical cutoff is hardware responsibility.
      void import("@/services/activityLogService").then(({ logPower }) => {
        logPower.overload(totalLoadW);
      });
    }
  }, [overloadVisible, totalLoadW]);

  const clearOverload = useCallback(() => {
    setOverloadClearedKey(overloadKey);
    setCutoffError(null);
  }, [overloadKey]);

  const verifyCurrentLoadWithinSafeLimit = useCallback(async (): Promise<
    { ok: true } | { ok: false; error: string }
  > => {
    await refreshMonitoring();

    const currentLoadW = await readCurrentTotalLoadW();
    if (currentLoadW === null) {
      return { ok: false, error: "Could not verify current load dropped. Check device + retry." };
    }
    if (currentLoadW > safeMaxW) {
      return {
        ok: false,
        error: `Load still exceeds safe limit (${Math.round(currentLoadW)}W / ${safeMaxW}W).`,
      };
    }
    return { ok: true };
  }, [refreshMonitoring, safeMaxW]);

  const handleOverloadUnplug = useCallback(async () => {
    setCutoffError(null);

    const verification = await verifyCurrentLoadWithinSafeLimit();
    if (!verification.ok) {
      setCutoffError(verification.error);
      return;
    }

    clearOverload();
    setUnpluggedElectronics(pendingRef.current[0]?.suggestedName || "Electronics");
    setUnpluggedModalVisible(true);
    emitElectronicsRegistrationCompleted();
  }, [clearOverload, verifyCurrentLoadWithinSafeLimit]);

  const handleOverloadCutoff = useCallback(async () => {
    setCutoffError(null);

    // Physical AC cutoff is hardware responsibility. Verify hardware responded.
    const verification = await verifyCurrentLoadWithinSafeLimit();
    if (!verification.ok) {
      setCutoffError(verification.error);
      return;
    }
    clearOverload();
  }, [clearOverload, verifyCurrentLoadWithinSafeLimit]);

  return (
    <>
      {children}

      <MandatoryRegisterPanel
        visible={mandatoryPanelVisible && !overloadVisible}
        detection={pendingDetections[0] ?? null}
        queueCount={pendingDetections.length}
        capacityViolationFor={capacityViolationFor}
        adviceFor={adviceFor}
        currentLoadW={loadW}
        onSubmit={(payload) => handleMandatoryRegister(payload)}
        onMinimize={onMandatoryMinimize}
      />

      <OverloadModal
        visible={overloadVisible}
        onClose={clearOverload}
        onUnplug={handleOverloadUnplug}
        onCutoff={handleOverloadCutoff}
        electronicsName={pendingDetections[0]?.suggestedName || "Electronics"}
        watts={overW}
        totalLoadW={totalLoadW}
        reason={overloadReason}
        consequence1={consequence1}
        consequence2={consequence2}
        errorMessage={cutoffError}
      />

      <UnpluggedPopupModal
        visible={unpluggedModalVisible}
        electronicsName={unpluggedElectronics}
        onClose={() => setUnpluggedModalVisible(false)}
        onConfirm={() => setUnpluggedModalVisible(false)}
      />
    </>
  );
}

export { ELECTRONICS_UNPLUGGED_EVENT };
