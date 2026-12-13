import {
  evaluateDwell,
  evaluateStableWindow,
  hasSustainedZero,
  isLoadActive,
  isLoadNearBaseline,
  isStableRise,
  isSuddenJump,
  isZeroLoad,
  medianOf,
} from "@/services/loadDetection";

describe("stable load detection", () => {
  test("a fresh surge is never stable on its first reading", () => {
    const result = evaluateStableWindow(
      [{ at: 1_000, loadW: 16 }],
      1_000,
    );

    expect(result.stable).toBe(false);
    expect(result.sampleCount).toBe(1);
    expect(result.medianW).toBe(16);
  });

  test("requires a full 2 s window before it is stable", () => {
    const samples = [
      { at: 0, loadW: 16 },
      { at: 500, loadW: 16 },
      { at: 1_000, loadW: 16 },
      { at: 1_500, loadW: 16 },
      { at: 2_000, loadW: 16 },
    ];

    expect(
      evaluateStableWindow(samples, 1_999).stable,
    ).toBe(false);
    expect(
      evaluateStableWindow(samples, 2_000).stable,
    ).toBe(true);
  });

  test("uses the median, not the earliest sample, on a settling surge", () => {
    const samples = [
      { at: 0, loadW: 16 },
      { at: 500, loadW: 17 },
      { at: 1_000, loadW: 17 },
      { at: 1_500, loadW: 17 },
      { at: 2_000, loadW: 17 },
    ];
    const result = evaluateStableWindow(samples, 2_000);

    expect(result.stable).toBe(true);
    expect(result.medianW).toBe(17);
    expect(result.medianW).not.toBe(samples[0].loadW);
    expect(result.spreadW).toBe(1);
    expect(result.toleranceW).toBe(1);
  });

  test("noisy windows never stabilize", () => {
    const samples = [
      { at: 0, loadW: 16 },
      { at: 500, loadW: 22 },
      { at: 1_000, loadW: 18 },
      { at: 1_500, loadW: 24 },
      { at: 2_000, loadW: 17 },
    ];

    expect(
      evaluateStableWindow(samples, 2_000).stable,
    ).toBe(false);
  });

  test("median handles even and odd counts", () => {
    expect(medianOf([20, 21])).toBe(20.5);
    expect(medianOf([20, 21, 22])).toBe(21);
    expect(medianOf([])).toBe(0);
  });
});

describe("load thresholds", () => {
  test("1 W is the active/zero boundary", () => {
    expect(isLoadActive(1)).toBe(true);
    expect(isLoadActive(0.9)).toBe(false);
    expect(isZeroLoad(0.9)).toBe(true);
    expect(isZeroLoad(1)).toBe(false);
    expect(isLoadActive(null)).toBe(false);
  });

  test("a jump must exceed 2x the registered level", () => {
    expect(isSuddenJump(32, 16)).toBe(false);
    expect(isSuddenJump(32.1, 16)).toBe(true);
    expect(isSuddenJump(34, 16)).toBe(true);
    expect(isSuddenJump(10, 0)).toBe(false);
  });

  test("any stable rise above the deadband triggers (20W -> 30W)", () => {
    // Deadband = max(1 W, 5% of level).
    expect(isStableRise(30, 20)).toBe(true);
    expect(isStableRise(13, 3)).toBe(true);
    expect(isStableRise(20, 20)).toBe(false);
    expect(isStableRise(20.5, 20)).toBe(false);
    expect(isStableRise(21, 20)).toBe(false);
    expect(isStableRise(21.1, 20)).toBe(true);
    expect(isStableRise(10, 0)).toBe(false);
    expect(isStableRise(null, 20)).toBe(false);
  });

  test("zero load must be sustained before re-arming", () => {
    expect(hasSustainedZero(null, 10_000)).toBe(false);
    expect(hasSustainedZero(0, 1_999)).toBe(false);
    expect(hasSustainedZero(0, 2_000)).toBe(true);
  });

  test("cutoff recovery treats <1 W as an empty outlet", () => {
    expect(isLoadNearBaseline(0.4)).toBe(true);
    expect(isLoadNearBaseline(1)).toBe(false);
    expect(isLoadNearBaseline(null)).toBe(false);
    expect(
      evaluateDwell(true, 1_000, 31_000).active,
    ).toBe(true);
  });
});
