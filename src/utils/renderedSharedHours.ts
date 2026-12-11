import { formatHours } from "@/utils/formatHours";

export type RenderedElectronicRuntime = {
  watts: number;
};

export function renderedSharedHours({
  renderedElectronics,
  solarW,
  usableWh,
  online,
  cutoff,
  inverterW = 0,
}: {
  renderedElectronics: RenderedElectronicRuntime[];
  solarW: number;
  usableWh: number;
  online: boolean;
  cutoff: boolean;
  inverterW?: number;
}): string {
  if (!online || cutoff) return "—";
  if (renderedElectronics.length === 0) return "No load";

  const renderedElectronicsW = renderedElectronics.reduce(
    (sum, item) =>
      sum +
      (Number.isFinite(item.watts)
        ? Math.max(0, item.watts)
        : 0),
    0,
  );
  const renderedTotalLoadW =
    renderedElectronicsW + Math.max(0, inverterW);
  const renderedNetDrainW = Math.max(
    0,
    renderedTotalLoadW - Math.max(0, solarW),
  );

  if (renderedNetDrainW === 0) return "Charging!";

  const safeUsableWh = Number.isFinite(usableWh)
    ? Math.max(0, usableWh)
    : 0;

  return formatHours(safeUsableWh / renderedNetDrainW);
}
