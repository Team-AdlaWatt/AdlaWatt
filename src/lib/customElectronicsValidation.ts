import { BATTERY_MAX_ELECTRONICS_W } from "@/constants/battery";

export const CUSTOM_ELECTRONICS_NAME_MIN_LENGTH = 3;
export const CUSTOM_ELECTRONICS_NAME_MAX_LENGTH = 30;

export const CUSTOM_ELECTRONICS_NAME_PATTERN =
  /^[A-Za-z][A-Za-z0-9 /&.'-]*$/;

export const CUSTOM_ELECTRONICS_NAME_MESSAGE =
  "Name must start with a letter and be 3–30 characters.";

export const CUSTOM_ELECTRONICS_HINT =
  "Name (3–30 characters) and exact watts are required. Example: 15W.";

export const CUSTOM_ELECTRONICS_INCOMPLETE_WATTS_MESSAGE =
  "Enter exact watts, for example 15.";

export const CUSTOM_ELECTRONICS_WATTS_RANGE_MESSAGE =
  `Wattage must be between 1W and ${BATTERY_MAX_ELECTRONICS_W}W.`;

/** Exact wattage. No min/max interval. */
export type CustomElectronicsValidation = {
  nameValid: boolean;
  wattsValid: boolean;
  valid: boolean;
  message: string | null;
  watts: number | null;
};

/** Keep draft numeric input; allow optional trailing W. */
export const sanitizeWatts = (
  text: string,
): string | null => {
  const clean = text.trim().replace(/W$/i, "");

  if (clean === "") {
    return "";
  }

  if (!/^\d{0,4}(\.\d{0,2})?$/.test(clean)) {
    return null;
  }

  return clean;
};

/** Backward-compatible alias; no min/max splitting. */
export const sanitizeWattSide = sanitizeWatts;

export const isValidCustomElectronicsName = (
  name: string,
): boolean => {
  const trimmed = name.trim();

  return (
    trimmed.length >= CUSTOM_ELECTRONICS_NAME_MIN_LENGTH &&
    trimmed.length <= CUSTOM_ELECTRONICS_NAME_MAX_LENGTH &&
    CUSTOM_ELECTRONICS_NAME_PATTERN.test(trimmed)
  );
};

export const parseExactWatts = (
  raw: string,
): number | null => {
  const text = raw.trim().replace(/W$/i, "");
  const match = text.match(/^(\d+(?:\.\d{1,2})?)$/);

  if (!match) {
    return null;
  }

  const watts = Number(match[1]);

  if (
    !Number.isFinite(watts) ||
    watts < 1 ||
    watts > BATTERY_MAX_ELECTRONICS_W
  ) {
    return null;
  }

  return watts;
};

export const validateCustomElectronics = (
  name: string,
  watts: string,
): CustomElectronicsValidation => {
  const nameValid = isValidCustomElectronicsName(name);
  const exactWatts = parseExactWatts(watts);
  const wattsValid = exactWatts !== null;
  const text = watts.trim();

  let message: string | null = null;

  if (!nameValid) {
    message =
      name.trim().length === 0
        ? "Electronics name is required."
        : CUSTOM_ELECTRONICS_NAME_MESSAGE;
  } else if (!text) {
    message = "Exact watts are required.";
  } else if (!/^\d+(?:\.\d{1,2})?W?$/i.test(text)) {
    message = CUSTOM_ELECTRONICS_INCOMPLETE_WATTS_MESSAGE;
  } else if (exactWatts === null) {
    message = CUSTOM_ELECTRONICS_WATTS_RANGE_MESSAGE;
  }

  return {
    nameValid,
    wattsValid,
    valid: nameValid && wattsValid,
    message,
    watts: exactWatts,
  };
};
