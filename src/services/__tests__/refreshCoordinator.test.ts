import { runAtomicRefresh } from "@/services/refreshCoordinator";

describe("runAtomicRefresh", () => {
  test("runs sources concurrently, applies fulfilled patch once, preserves rejected sources", async () => {
    let releaseSlow!: () => void;
    const slow = new Promise<number>((resolve) => {
      releaseSlow = () => resolve(3);
    });
    const started: string[] = [];

    const applyPatch = jest.fn();
    const pending = runAtomicRefresh<{
      first: number;
      failed: number;
      slow: number;
    }>(
      {
        first: async () => {
          started.push("first");
          return 1;
        },
        failed: async () => {
          started.push("failed");
          throw new Error("unavailable");
        },
        slow: async () => {
          started.push("slow");
          return slow;
        },
      },
      applyPatch,
    );

    await Promise.resolve();
    expect(started.sort()).toEqual([
      "failed",
      "first",
      "slow",
    ]);
    expect(applyPatch).not.toHaveBeenCalled();

    releaseSlow();
    await expect(pending).resolves.toEqual({
      first: 1,
      slow: 3,
    });
    expect(applyPatch).toHaveBeenCalledTimes(1);
    expect(applyPatch).toHaveBeenCalledWith({
      first: 1,
      slow: 3,
    });
  });
});
