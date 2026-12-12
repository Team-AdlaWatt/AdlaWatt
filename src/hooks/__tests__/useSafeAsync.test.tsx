import React from "react";

import {
  act,
  create,
} from "react-test-renderer";

import {
  useSafeAsync,
} from "@/hooks/useSafeAsync";

type AsyncState = {
  data: string[] | null;
  error: string | null;
  loading: boolean;
  refresh: () => Promise<void>;
};

function Probe({
  loader,
  onState,
}: {
  loader: () => Promise<string[]>;
  onState: (state: AsyncState) => void;
}) {
  const state = useSafeAsync(loader, []);

  onState(state);

  return null;
}

describe("useSafeAsync", () => {
  test("only the newest request can commit data, error, or loading", async () => {
    const loader = jest.fn(
      async (): Promise<string[]> => [],
    );
    let root: ReturnType<typeof create> | null = null;

    let renderedData: string[] | null = null;
    let renderedError: string | null = null;
    let renderedLoading = true;
    let renderedRefresh!: () => Promise<void>;

    const onState = (state: AsyncState) => {
      renderedData = state.data;
      renderedError = state.error;
      renderedLoading = state.loading;
      renderedRefresh = state.refresh;
    };

    await act(async () => {
      root = create(
        React.createElement(Probe, {
          loader,
          onState,
        }),
      );
    });

    loader.mockReset();

    let resolveOlder!: (value: string[]) => void;
    let resolveNewer!: (value: string[]) => void;
    const older = new Promise<string[]>((resolve) => {
      resolveOlder = resolve;
    });
    const newer = new Promise<string[]>((resolve) => {
      resolveNewer = resolve;
    });

    loader
      .mockImplementationOnce(() => older)
      .mockImplementationOnce(() => newer);

    let olderRequest!: Promise<void>;
    let newerRequest!: Promise<void>;

    await act(async () => {
      olderRequest = renderedRefresh();
      newerRequest = renderedRefresh();
    });

    await act(async () => {
      resolveNewer(["newest"]);
      await newerRequest;
    });

    expect(renderedData).toEqual(["newest"]);
    expect(renderedLoading).toBe(false);

    await act(async () => {
      resolveOlder(["stale"]);
      await olderRequest;
    });

    expect(renderedData).toEqual(["newest"]);
    expect(renderedError).toBeNull();
    expect(renderedLoading).toBe(false);

    act(() => {
      root?.unmount();
    });
  });
});
