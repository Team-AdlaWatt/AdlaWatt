import type {
  FontFamilyOption,
  FontSizeOption,
} from "@/services/typography";
import { getFontScale } from "@/services/typography";

import {
  Spacing,
  Radius,
  Typography,
} from "@/constants/theme";

import {
  Bar,
  Card,
  Control,
  Field,
  OptionRow,
  Sheet,
  Touch,
  Type,
} from "@/constants/sizing";

// ============================================================
// DASHBOARD MEDIUM — canonical app-wide sizing
//
// Dashboard screen rendered at FontSizeOption.Medium is the
// reference. Medium scale = 1. No colors/branding here.
// Reuse shared tokens; do not fork app-specific sizing.
// ============================================================

export const DASHBOARD_MEDIUM_FONT_SIZE: FontSizeOption =
  "Medium";

export const DASHBOARD_MEDIUM_FONT_FAMILY: FontFamilyOption =
  "Inter";

export const DASHBOARD_MEDIUM_SCALE = getFontScale(
  DASHBOARD_MEDIUM_FONT_SIZE,
);

export const DashboardMedium = {
  fontSize: DASHBOARD_MEDIUM_FONT_SIZE,
  fontFamily: DASHBOARD_MEDIUM_FONT_FAMILY,
  scale: DASHBOARD_MEDIUM_SCALE,

  type: Type,
  typography: Typography,
  spacing: Spacing,
  radius: Radius,
  card: Card,
  touch: Touch,
  bar: Bar,
  control: Control,
  field: Field,
  optionRow: OptionRow,
  sheet: Sheet,

  dashboard: {
    horizontalPadding: 16,
    sectionSpacing: 18,
    cardRadius: 16,
    monitorGap: 10,
    cardPadding: 14,
    gap: 10,
    borderWidth: 2,
    iconChip: 40,
    iconChipCompact: 34,
    iconSize: 22,
    iconInline: 10,
  },
} as const;
