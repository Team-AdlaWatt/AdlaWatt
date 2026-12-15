import {
  fetchAnalyticsPeakSeries,
  formatPeakPeriodLabel,
  normalizeAnalyticsPeakRows,
  toNullableWatts,
} from "@/services/analyticsPeakService";
import { getAuthenticatedUserSafe, supabase } from "@/lib/supabase";
import { getMonitorIdForUser } from "@/services/monitoringService";

jest.mock("@/lib/supabase", () => ({
  getAuthenticatedUserSafe: jest.fn(),
  supabase: { rpc: jest.fn() },
}));

jest.mock("@/services/monitoringService", () => ({
  getMonitorIdForUser: jest.fn(),
}));

const mockedUser = getAuthenticatedUserSafe as jest.Mock;
const mockedRpc = supabase.rpc as unknown as jest.Mock;
const mockedMonitorId = getMonitorIdForUser as jest.Mock;

describe("toNullableWatts", () => {
  test("keeps gaps null and real zero readings at 0", () => {
    expect(toNullableWatts(null)).toBeNull();
    expect(toNullableWatts(undefined)).toBeNull();
    expect(toNullableWatts("0")).toBe(0);
    expect(toNullableWatts(0)).toBe(0);
    expect(toNullableWatts("50.21")).toBe(50.21);
    expect(toNullableWatts("not-a-number")).toBeNull();
  });
});

describe("formatPeakPeriodLabel (Asia/Manila)", () => {
  // 2026-12-12T16:00:00Z is midnight Dec 13 in Manila.
  const dec13Manila = "2026-12-12T16:00:00.000Z";
  const dec07Manila = "2026-12-06T16:00:00.000Z";

  test("Daily is 'Dec 13'", () => {
    expect(formatPeakPeriodLabel(dec13Manila, "Daily")).toBe("Dec 13");
  });

  test("Daily zero-pads single-digit days ('Dec 07')", () => {
    expect(formatPeakPeriodLabel(dec07Manila, "Daily")).toBe("Dec 07");
  });

  test("Weekly is 'Wk Dec 07' with a zero-padded day", () => {
    expect(formatPeakPeriodLabel(dec07Manila, "Weekly")).toBe("Wk Dec 07");
  });

  test("Monthly is 'Dec 2026'", () => {
    expect(formatPeakPeriodLabel(dec13Manila, "Monthly")).toBe("Dec 2026");
  });

  test("Yearly is '2026'", () => {
    expect(formatPeakPeriodLabel(dec13Manila, "Yearly")).toBe("2026");
  });
});

describe("normalizeAnalyticsPeakRows", () => {
  test("formats the label from the period, keeps null gaps, sorts ascending", () => {
    const points = normalizeAnalyticsPeakRows(
      [
        {
          period_start: "2026-12-13T00:00:00+08:00",
          period_label: "Dec 13",
          solar_peak_w: "42.5",
          load_peak_w: null,
        },
        {
          period_start: "2026-12-12T00:00:00+08:00",
          period_label: "",
          solar_peak_w: null,
          load_peak_w: "0",
        },
      ],
      "Daily",
    );

    expect(points).toEqual([
      {
        periodStart: "2026-12-12T00:00:00+08:00",
        label: "Dec 12",
        solarPeakW: null,
        loadPeakW: 0,
      },
      {
        periodStart: "2026-12-13T00:00:00+08:00",
        label: "Dec 13",
        solarPeakW: 42.5,
        loadPeakW: null,
      },
    ]);
  });

  test("non-array input yields no points", () => {
    expect(normalizeAnalyticsPeakRows(null, "Weekly")).toEqual([]);
    expect(normalizeAnalyticsPeakRows({ data: [] }, "Weekly")).toEqual([]);
  });
});

describe("fetchAnalyticsPeakSeries", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedUser.mockResolvedValue({ id: "user-1" });
    mockedMonitorId.mockResolvedValue(42);
  });

  test("calls the RPC with the frequency and the user's monitor_id", async () => {
    mockedRpc.mockResolvedValue({
      data: [
        {
          period_start: "2026-12-13T00:00:00+08:00",
          period_label: "Dec 13",
          solar_peak_w: "10",
          load_peak_w: "20",
        },
      ],
      error: null,
    });

    const result = await fetchAnalyticsPeakSeries("Daily");

    expect(mockedRpc).toHaveBeenCalledWith("get_analytics_peak_series", {
      p_frequency: "day",
      p_monitor_id: 42,
    });
    expect(result).toEqual({
      status: "ok",
      points: [
        {
          periodStart: "2026-12-13T00:00:00+08:00",
          label: "Dec 13",
          solarPeakW: 10,
          loadPeakW: 20,
        },
      ],
    });
  });

  test("maps each toggle to its RPC frequency", async () => {
    mockedRpc.mockResolvedValue({ data: [], error: null });
    await fetchAnalyticsPeakSeries("Weekly");
    await fetchAnalyticsPeakSeries("Monthly");
    await fetchAnalyticsPeakSeries("Yearly");
    expect(mockedRpc.mock.calls.map((c) => c[1].p_frequency)).toEqual([
      "week",
      "month",
      "year",
    ]);
  });

  test("surfaces RPC errors (e.g. SQL not run yet) as an error state", async () => {
    mockedRpc.mockResolvedValue({
      data: null,
      error: { message: "Could not find the function public.get_analytics_peak_series" },
    });

    const result = await fetchAnalyticsPeakSeries("Daily");

    expect(result.status).toBe("error");
    if (result.status === "error") {
      expect(result.message).toContain("get_analytics_peak_series");
    }
  });

  test("no signed-in user is an error, not an empty chart", async () => {
    mockedUser.mockResolvedValue(null);

    const result = await fetchAnalyticsPeakSeries("Daily");

    expect(result.status).toBe("error");
    expect(mockedRpc).not.toHaveBeenCalled();
  });
});
