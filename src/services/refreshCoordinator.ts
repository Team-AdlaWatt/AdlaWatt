export const TWO_SECONDS_MS = 2000;

/**
 * Run independent reads concurrently. Apply only fulfilled
 * results in one patch; rejected sources retain currently
 * rendered / last-known values. This does not replace domain
 * freshness checks or Realtime anti-rollback protection.
 */
export async function runAtomicRefresh<
  Patch extends object,
>(
  sources: {
    [Key in keyof Patch]: () => Promise<Patch[Key]>;
  },
  applyPatch: (patch: Partial<Patch>) => void,
): Promise<Partial<Patch>> {
  const keys = Object.keys(sources) as (keyof Patch)[];

  const results = await Promise.allSettled(
    keys.map(async (key) => ({
      key,
      value: await sources[key](),
    })),
  );

  const patch: Partial<Patch> = {};

  for (const result of results) {
    if (result.status !== "fulfilled") {
      continue;
    }

    patch[result.value.key] =
      result.value.value;
  }

  if (keys.length > 0) {
    applyPatch(patch);
  }

  return patch;
}
