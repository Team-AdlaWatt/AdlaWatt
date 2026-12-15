import React from "react";

import {
  act,
  create,
} from "react-test-renderer";

import {
  getAuthenticatedUserSafe,
} from "@/lib/supabase";
import {
  subscribeResilientChannel,
} from "@/services/realtimeResubscribe";
import {
  useTableRealtimeRefresh,
} from "@/hooks/useTableRealtimeRefresh";

jest.mock("@/lib/supabase", () => ({
  getAuthenticatedUserSafe: jest.fn(),
}));

jest.mock("@/services/realtimeResubscribe", () => ({
  subscribeResilientChannel: jest.fn(),
}));

const mockGetUser =
  getAuthenticatedUserSafe as jest.Mock;

const mockSubscribe =
  subscribeResilientChannel as jest.Mock;

function Probe({
  onRefresh,
}: {
  onRefresh: () => void;
}) {
  useTableRealtimeRefresh({
    table: "electronics",
    topic: "test-electronics",
    onRefresh,
    debounceMs: 100,
  });

  return null;
}

describe("useTableRealtimeRefresh", () => {
  let listener: () => void;
  let stop: jest.Mock;
  let config: {
    topic: string;
    label: string;
    build: (base: unknown) => unknown;
    isAlive: () => boolean;
    onSubscribed?: () => void;
  };

  beforeEach(() => {
    jest.useFakeTimers();
    listener = () => {};
    stop = jest.fn();
    mockGetUser.mockResolvedValue({
      id: "user-1",
    });

    mockSubscribe.mockImplementation(
      (options: typeof config) => {
        config = options;

        const base: { on: jest.Mock } = {
          on: jest.fn(
            (
              _event: string,
              _filter: unknown,
              callback: () => void,
            ) => {
              listener = callback;
              return base;
            },
          ),
        };

        options.build(base);
        return { stop };
      },
    );
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  test("subscribes with a user-scoped table filter", async () => {
    let root: ReturnType<typeof create> | null = null;

    await act(async () => {
      root = create(
        React.createElement(Probe, {
          onRefresh: jest.fn(),
        }),
      );
    });

    expect(config.topic).toBe(
      "test-electronics-user-1",
    );
    expect(config.label).toBe(
      "test-electronics",
    );
    expect(config.isAlive()).toBe(true);

    expect(
      mockSubscribe,
    ).toHaveBeenCalledTimes(1);

    act(() => {
      root?.unmount();
    });
  });

  test("coalesces a burst of changes into one refresh", async () => {
    const onRefresh = jest.fn();
    let root: ReturnType<typeof create> | null = null;

    await act(async () => {
      root = create(
        React.createElement(Probe, { onRefresh }),
      );
    });

    await act(async () => {
      listener();
      listener();
      listener();
      jest.advanceTimersByTime(100);
    });

    expect(onRefresh).toHaveBeenCalledTimes(1);

    act(() => {
      root?.unmount();
    });
    expect(stop).toHaveBeenCalledTimes(1);
  });

  test("schedules a trailing refresh for changes during an in-flight read", async () => {
    let finishFirst!: () => void;
    const firstRead = new Promise<void>((resolve) => {
      finishFirst = resolve;
    });
    let calls = 0;
    const onRefresh = jest.fn(() => {
      calls += 1;
      return calls === 1
        ? firstRead
        : Promise.resolve();
    });
    let root: ReturnType<typeof create> | null = null;

    await act(async () => {
      root = create(
        React.createElement(Probe, { onRefresh }),
      );
    });

    await act(async () => {
      listener();
      jest.advanceTimersByTime(100);
      await Promise.resolve();
    });

    expect(onRefresh).toHaveBeenCalledTimes(1);

    // Several changes while query one is running coalesce
    // into one final query, never disappear.
    await act(async () => {
      listener();
      listener();
      listener();
    });

    await act(async () => {
      finishFirst();
      await firstRead;
      await Promise.resolve();
    });

    await act(async () => {
      jest.advanceTimersByTime(100);
      await Promise.resolve();
    });

    expect(onRefresh).toHaveBeenCalledTimes(2);

    act(() => {
      root?.unmount();
    });
  });

  test("reconciles on realtime reconnect", async () => {
    const onRefresh = jest.fn();
    let root: ReturnType<typeof create> | null = null;

    await act(async () => {
      root = create(
        React.createElement(Probe, { onRefresh }),
      );
    });

    await act(async () => {
      config.onSubscribed?.();
      jest.advanceTimersByTime(100);
      await Promise.resolve();
    });

    expect(onRefresh).toHaveBeenCalledTimes(1);

    act(() => {
      root?.unmount();
    });
  });
});
