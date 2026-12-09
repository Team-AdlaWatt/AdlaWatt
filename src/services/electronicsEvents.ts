import { DeviceEventEmitter } from "react-native";

export const ELECTRONICS_REGISTRATION_COMPLETED_EVENT =
  "electronics:registration-completed";
export const ELECTRONICS_UNPLUGGED_EVENT =
  "electronics:unplugged";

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
