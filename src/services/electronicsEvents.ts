import { DeviceEventEmitter } from "react-native";

export const ELECTRONICS_REGISTRATION_COMPLETED_EVENT =
  "electronics:registration-completed";
export const ELECTRONICS_UNPLUGGED_EVENT =
  "electronics:unplugged";
export const ELECTRONICS_RENDERED_RESTORE_EVENT =
  "electronics:rendered-restore";

export type RenderedElectronicRestore = {
  id: string;
  name: string;
  watts: number;
  area: string;
  imageUrl?: string | null;
  source?: "catalog" | "custom" | string | null;
  appId?: string | null;
  catalogKey?: string | null;
};

export function emitElectronicsRegistrationCompleted(): void {
  DeviceEventEmitter.emit(
    ELECTRONICS_REGISTRATION_COMPLETED_EVENT,
  );
}

export function emitElectronicsUnplugged(
  electronicsName: string,
): void {
  DeviceEventEmitter.emit(
    ELECTRONICS_UNPLUGGED_EVENT,
    { electronicsName },
  );
}

export function emitElectronicsRenderedRestore(
  electronics: RenderedElectronicRestore,
): void {
  DeviceEventEmitter.emit(
    ELECTRONICS_RENDERED_RESTORE_EVENT,
    electronics,
  );
}
