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

    // A rising jump that stabilizes above 2x should emit the stable median.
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

  test("does not retrigger until stable load exceeds 2x the registered level", () => {
    const onConfirmed = jest.fn();
    const harness = createHarness(onConfirmed);

    harness.render({ loadW: 16 });
    harness.settle(8);
    expect(onConfirmed).toHaveBeenCalledTimes(1);
    harness.acknowledge(16);

    harness.rerender({ loadW: 30 });
    harness.settle(10);
    expect(onConfirmed).toHaveBeenCalledTimes(1);

    harness.rerender({ loadW: 32 });
    harness.settle(10);
    expect(onConfirmed).toHaveBeenCalledTimes(1);

    harness.rerender({ loadW: 33 });
    harness.settle(10);
    expect(onConfirmed).toHaveBeenCalledTimes(2);
    const jump = onConfirmed.mock.calls[1][0];
    expect(jump).toMatchObject({
      trigger: "jump",
      prevTotalW: 16,
    });
    // The stabilized median may still include the boundary
    // sample of the 32 W step (32.5 W); the UI rounds it.
    expect(Math.round(jump.newTotalW)).toBe(33);
    expect(Math.round(jump.deltaWatts)).toBe(17);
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
    expect(onConfirmed).toHaveBeenCalledTimes(2);

    harness.rerender({ loadW: 70 });
    harness.settle(10);
    expect(onConfirmed).toHaveBeenCalledTimes(3);
    const jump = onConfirmed.mock.calls[2][0];
    expect(jump).toMatchObject({
      trigger: "jump",
      prevTotalW: 33,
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
