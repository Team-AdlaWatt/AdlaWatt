import React from "react";
import renderer, { act } from "react-test-renderer";

import { useLoadDetection } from "@/hooks/useLoadDetection";

(globalThis as {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
}).IS_REACT_ACT_ENVIRONMENT = true;

type ProbeProps = {
  loadW: number | null;
  lastSeenAt?: string | number | null;
  enabled?: boolean;
  maxObservationAgeMs?: number;
};

type ProbeResult = ReturnType<typeof useLoadDetection>;

const createHarness = (
  onConfirmed: jest.Mock,
  onZeroLoad: jest.Mock = jest.fn(),
) => {
  let tree:
    | renderer.ReactTestRenderer
    | undefined;
  const resultRef: { current: ProbeResult | null } = { current: null };

  const Probe = ({
    loadW,
    lastSeenAt,
    enabled = true,
    maxObservationAgeMs,
  }: ProbeProps) => {
    resultRef.current = useLoadDetection({
      loadW,
      lastSeenAt,
      enabled,
      maxObservationAgeMs,
      onConfirmed,
      onZeroLoad,
    });

    return null;
  };

  return {
    resultRef,
    onZeroLoad,
    render: (props: ProbeProps) => {
      act(() => {
        tree = renderer.create(
          React.createElement(Probe, props),
        );
      });
    },
    rerender: (props: ProbeProps) => {
      act(() => {
        tree?.update(
          React.createElement(Probe, props),
        );
      });
    },
    /** Advance the poll timer until the 2 s window is covered. */
    settle: (ticks = 8) => {
      for (let i = 0; i < ticks; i += 1) {
        act(() => {
          jest.advanceTimersByTime(250);
        });
      }
    },
    acknowledge: (watts: number) => {
      act(() => {
        resultRef.current?.acknowledgeLoad(watts);
      });
    },
    unmount: () => {
      act(() => {
        tree?.unmount();
      });
    },
  };
};

describe("useLoadDetection (stable, zero-based)", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(0);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test("does not confirm below 1 W", () => {
    const onConfirmed = jest.fn();
    const harness = createHarness(onConfirmed);

    harness.render({ loadW: 0.5 });
    harness.settle(12);

    expect(onConfirmed).not.toHaveBeenCalled();
    harness.unmount();
  });

  test("confirms an initial load immediately (no stability delay)", () => {
    const onConfirmed = jest.fn();
    const harness = createHarness(onConfirmed);

    harness.render({ loadW: 16 });
    expect(onConfirmed).toHaveBeenCalledTimes(1);
    expect(onConfirmed.mock.calls[0][0]).toMatchObject({
      trigger: "initial-load",
      prevTotalW: 0,
      newTotalW: 16,
      deltaWatts: 16,
      currentLoadW: 16,
    });

    // One emission per stable event until acknowledged.
    harness.settle(8);
    expect(onConfirmed).toHaveBeenCalledTimes(1);
    harness.unmount();
  });

  test("uses the stabilized median for jump detection, not a surge sample", () => {
    const onConfirmed = jest.fn();
    const harness = createHarness(onConfirmed);

    // Initial load is immediate.
    harness.render({ loadW: 16 });
    expect(onConfirmed).toHaveBeenCalledTimes(1);
    harness.acknowledge(16);

    // A rising load that stabilizes should emit the stable median.
    harness.rerender({ loadW: 34 });
    harness.settle(2);
    harness.rerender({ loadW: 33 });
    harness.settle(10);

    expect(onConfirmed).toHaveBeenCalledTimes(2);
    const jump = onConfirmed.mock.calls[1][0];
    expect(jump.trigger).toBe("jump");
    expect(jump.prevTotalW).toBe(16);
    expect(Math.round(jump.newTotalW)).toBe(33);
    harness.unmount();
  });

  test("ignores stale monitoring observations", () => {
    const onConfirmed = jest.fn();
    const harness = createHarness(onConfirmed);

    jest.setSystemTime(120_000);
    harness.render({ loadW: 16, lastSeenAt: 0 });
    harness.settle(10);

    expect(onConfirmed).not.toHaveBeenCalled();
    harness.unmount();
  });

  test("any stable rise above the registered level triggers a jump (20W -> 30W)", () => {
    const onConfirmed = jest.fn();
    const harness = createHarness(onConfirmed);

    harness.render({ loadW: 20 });
    expect(onConfirmed).toHaveBeenCalledTimes(1);
    harness.acknowledge(20);

    // Within the deadband (max(1W, 5% of 20W) = 1W): no prompt.
    harness.rerender({ loadW: 20.5 });
    harness.settle(10);
    expect(onConfirmed).toHaveBeenCalledTimes(1);

    // A real rise well above the level: jump prompt event.
    harness.rerender({ loadW: 30 });
    harness.settle(10);
    expect(onConfirmed).toHaveBeenCalledTimes(2);
    const jump = onConfirmed.mock.calls[1][0];
    expect(jump).toMatchObject({
      trigger: "jump",
      prevTotalW: 20,
    });
    expect(Math.round(jump.newTotalW)).toBe(30);
    expect(Math.round(jump.deltaWatts)).toBe(10);
    harness.unmount();
  });

  test("a jump is emitted once until it is acknowledged", () => {
    const onConfirmed = jest.fn();
    const harness = createHarness(onConfirmed);

    harness.render({ loadW: 16 });
    harness.settle(8);
    harness.acknowledge(16);

    harness.rerender({ loadW: 33 });
    harness.settle(10);
    expect(onConfirmed).toHaveBeenCalledTimes(2);

    harness.rerender({ loadW: 40 });
    harness.settle(10);
    expect(onConfirmed).toHaveBeenCalledTimes(2);

    harness.acknowledge(33);
    harness.settle(10);
    // Any stable rise above the acknowledged level is a new jump:
    // load is still 40 W, above the acknowledged 33 W.
    expect(onConfirmed).toHaveBeenCalledTimes(3);
    expect(onConfirmed.mock.calls[2][0]).toMatchObject({
      trigger: "jump",
      prevTotalW: 33,
    });
    expect(Math.round(onConfirmed.mock.calls[2][0].newTotalW)).toBe(40);

    harness.acknowledge(40);
    harness.rerender({ loadW: 70 });
    harness.settle(10);
    expect(onConfirmed).toHaveBeenCalledTimes(4);
    const jump = onConfirmed.mock.calls[3][0];
    expect(jump).toMatchObject({
      trigger: "jump",
      prevTotalW: 40,
    });
    expect(Math.round(jump.newTotalW)).toBe(70);
    harness.unmount();
  });

  test("sustained zero load re-arms detection and fires onZeroLoad once", () => {
    const onConfirmed = jest.fn();
    const harness = createHarness(onConfirmed);

    harness.render({ loadW: 16 });
    harness.settle(8);
    expect(onConfirmed).toHaveBeenCalledTimes(1);

    harness.rerender({ loadW: 0.4 });
    harness.settle(10);
    expect(harness.onZeroLoad).toHaveBeenCalledTimes(1);

    harness.settle(10);
    expect(harness.onZeroLoad).toHaveBeenCalledTimes(1);

    harness.rerender({ loadW: 9 });
    harness.settle(10);
    expect(onConfirmed).toHaveBeenCalledTimes(2);
    expect(onConfirmed.mock.calls[1][0]).toMatchObject({
      trigger: "initial-load",
      prevTotalW: 0,
      newTotalW: 9,
      deltaWatts: 9,
    });
    harness.unmount();
  });
});
