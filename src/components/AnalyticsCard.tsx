import React, { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import AppText from "@/components/ui/AppText";
import { CalendarModal } from "@/components/ui/CalendarModal";
import ReportSavedModal, {
  type SavedReport,
} from "@/components/ui/ReportSavedModal";
import { Control, Type } from "@/constants/sizing";
import SegmentedRange from "@/components/charts/SegmentedRange";
import {
  FREQUENCIES,
  type AnalyticsRange,
  type ReportFrequency,
  type ReportScope,
  type ReportType,
  formatReportDate,
} from "@/services/analyticsService";
import { useAppColors, type AppColors } from "@/hooks/useAppColors";

interface DatePickerFieldProps {
  label: string;
  value: Date;
  onChange: (date: Date) => void;
}

function DatePickerField({
  label,
  value,
  onChange,
}: DatePickerFieldProps) {
  const [calendarVisible, setCalendarVisible] = useState(false);
  const colors = useAppColors();
  const styles = useMemo(() => getStyles(colors), [colors]);

  return (
    <View style={styles.reportControl}>
      <AppText variant="caption" style={styles.reportControlLabel}>
        {label}
      </AppText>

      <Pressable
        style={({ pressed }) => [
          styles.dateFieldButton,
          pressed && styles.buttonPressed,
        ]}
        onPress={() => setCalendarVisible(true)}
      >
        <AppText variant="caption" style={styles.dateFieldText}>
          {formatReportDate(value)}
        </AppText>
        <Ionicons
          name="calendar-outline"
          size={14}
          color={colors.accentContent}
        />
      </Pressable>

      <CalendarModal
        visible={calendarVisible}
        title={label}
        value={value}
        maximumDate={new Date()}
        onChange={onChange}
        onClose={() => setCalendarVisible(false)}
      />
    </View>
  );
}

export interface AnalyticsCardsProps {
  frequency: ReportFrequency;
  onFrequencyChange: (frequency: ReportFrequency) => void;
  range: AnalyticsRange;
  onFromDateChange: (date: Date) => void;
  onToDateChange: (date: Date) => void;
  generateReport: (
    reportType: ReportType,
    scope?: ReportScope,
  ) => Promise<void>;
  exporting?: boolean;
  exportingType?: ReportType | null;
  exportingScope?: ReportScope | null;
  status?: ReportExportStatus;
  exportResult?: ReportExportResult;
  exportSheetVisible?: boolean;
  onOpenExportedReport?: () => void;
  onShareExportedReport?: () => void;
  onDismissExportResult?: () => void;
}

export type ReportExportStatus = {
  kind: "info" | "error" | "success";
  message: string;
} | null;

export type ReportExportResult = SavedReport | null;

const noop = () => {};

export default function AnalyticsCards({
  frequency,
  onFrequencyChange,
  range,
  onFromDateChange,
  onToDateChange,
  generateReport,
  exporting = false,
  exportingType = null,
  exportingScope = null,
  status,
  exportResult = null,
  exportSheetVisible = false,
  onOpenExportedReport,
  onShareExportedReport,
  onDismissExportResult,
}: AnalyticsCardsProps) {
  const colors = useAppColors();
  const styles = useMemo(() => getStyles(colors), [colors]);

  return (
    <>
      <View style={styles.reportCard}>
        <View style={styles.reportHeaderPanel}>
          <View style={styles.reportHeaderLeft}>
            <View style={styles.iconChip}>
              <Ionicons
                name="document-text-outline"
                size={22}
                color={colors.dashboard.cardBorder}
              />
            </View>
            <View style={styles.headerText}>
              <View style={styles.titleRow}>
                <AppText variant="caption" style={styles.reportHeaderTitle}>
                  Generate Overall Report
                </AppText>
              </View>
            </View>
          </View>
        </View>

        <View style={styles.reportBody}>
          <SegmentedRange
            cardKey="overall-report"
            value={frequency}
            onChange={onFrequencyChange}
            options={FREQUENCIES}
          />

          <View style={styles.reportControls}>
            <DatePickerField
              label="From Date"
              value={range.start}
              onChange={onFromDateChange}
            />
            <DatePickerField
              label="To Date"
              value={range.end}
              onChange={onToDateChange}
            />
          </View>

          <View style={styles.exportRow}>
            <Pressable
              style={({ pressed }) => [
                styles.exportPrimaryButton,
                pressed && styles.buttonPressed,
                exporting && styles.buttonDisabled,
              ]}
              disabled={exporting}
              accessibilityRole="button"
              accessibilityState={{
                disabled: exporting,
                busy:
                  exportingType === "CSV" &&
                  (exportingScope === "all" ||
                    exportingScope === null),
              }}
              accessibilityLabel={
                exportingType === "CSV" &&
                (exportingScope === "all" ||
                  exportingScope === null)
                  ? "Preparing CSV report"
                  : "Export CSV"
              }
              onPress={() =>
                generateReport("CSV", "all")
              }
            >
              <Ionicons
                name="download-outline"
                size={14}
                color={colors.onPrimary}
              />
              <AppText
                variant="caption"
                style={styles.exportPrimaryText}
              >
                {exportingType === "CSV" &&
                (exportingScope === "all" ||
                  exportingScope === null)
                  ? "Preparing..."
                  : "Export CSV"}
              </AppText>
            </Pressable>

            <Pressable
              style={({ pressed }) => [
                styles.exportPrimaryButton,
                pressed && styles.buttonPressed,
                exporting && styles.buttonDisabled,
              ]}
              disabled={exporting}
              accessibilityRole="button"
              accessibilityState={{
                disabled: exporting,
                busy:
                  exportingType === "PDF" &&
                  (exportingScope === "all" ||
                    exportingScope === null),
              }}
              accessibilityLabel={
                exportingType === "PDF" &&
                (exportingScope === "all" ||
                  exportingScope === null)
                  ? "Preparing PDF report"
                  : "Export PDF"
              }
              onPress={() =>
                generateReport("PDF", "all")
              }
            >
              <Ionicons
                name="download-outline"
                size={14}
                color={colors.onPrimary}
              />
              <AppText
                variant="caption"
                style={styles.exportPrimaryText}
              >
                {exportingType === "PDF" &&
                (exportingScope === "all" ||
                  exportingScope === null)
                  ? "Preparing..."
                  : "Export PDF"}
              </AppText>
            </Pressable>
          </View>

          {/* Generating message below Export CSV / Export PDF */}
          {exporting ? (
            <View
              style={styles.generatingRow}
              accessibilityLiveRegion="polite"
            >
              <AppText
                variant="caption"
                style={styles.generatingText}
              >
                {exportingType === "PDF"
                  ? "Generating PDF…"
                  : exportingType === "CSV"
                    ? "Generating CSV…"
                    : "Generating…"}
              </AppText>
            </View>
          ) : null}

          {status ? (
            <View
              style={[
                styles.statusRow,
                status.kind === "error"
                  ? styles.statusError
                  : status.kind === "success"
                    ? styles.statusSuccess
                    : styles.statusInfo,
              ]}
            >
              <AppText
                variant="caption"
                style={[
                  styles.statusText,
                  status.kind === "error"
                    ? styles.statusTextError
                    : status.kind === "success"
                      ? styles.statusTextSuccess
                      : styles.statusTextInfo,
                ]}
              >
                {status.message}
              </AppText>
            </View>
          ) : null}
        </View>
      </View>

      <ReportSavedModal
        visible={exportSheetVisible}
        result={exportResult}
        onOpen={onOpenExportedReport ?? noop}
        onShare={onShareExportedReport}
        onClose={onDismissExportResult ?? noop}
      />
    </>
  );
}

export const analyticsDimensions = {
  sectionSpacing: 18,
  cardRadius: 16,
  cardBorderWidth: 2,
};

const getStyles = (colors: AppColors) =>
  StyleSheet.create({
    buttonPressed: {
      opacity: 0.72,
    },
    buttonDisabled: {
      opacity: 0.55,
    },
    reportCard: {
      width: "100%",
      backgroundColor: colors.surface,
      borderWidth: analyticsDimensions.cardBorderWidth,
      borderColor: colors.dashboard.cardBorder,
      borderRadius: analyticsDimensions.cardRadius,
      flexDirection: "column",
      alignItems: "stretch",
      overflow: "hidden",
      marginBottom: analyticsDimensions.sectionSpacing,
    },
    reportHeaderPanel: {
      width: "100%",
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
      paddingHorizontal: 14,
      paddingVertical: 9,
    },
    reportHeaderLeft: { flexDirection: "row", alignItems: "center", justifyContent: "flex-start", flexShrink: 1, minWidth: 0, gap: 10 },
    iconChip: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", flexShrink: 0, backgroundColor: colors.dashboard.pvIconBg },
    headerText: { flex: 1, minWidth: 0 },
    titleRow: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" },
    reportHeaderTitle: {
      color: colors.dashboard.cardBorder,
      fontSize: Type.caption,
      fontWeight: "800",
      flexShrink: 1,
    },
    reportBody: {
      padding: 14,
      paddingTop: 8,
      borderTopWidth: 1,
      borderTopColor: colors.dashboard.gridBorder,
    },
    reportControls: {
      width: "100%",
      marginTop: 10,
      gap: 8,
    },
    reportControl: {
      width: "100%",
    },
    reportControlLabel: {
      color: colors.textSecondary,
      fontWeight: "600",
      marginBottom: 5,
    },
    dateFieldButton: {
      width: "100%",
      minHeight: Control.buttonCompact,
      backgroundColor: colors.selectedWash,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 6,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    dateFieldText: {
      color: colors.text,
      fontWeight: "600",
    },
    exportRow: {
      width: "100%",
      flexDirection: "row",
      gap: 8,
      marginTop: 10,
    },
    generatingRow: {
      width: "100%",
      marginTop: 10,
      borderRadius: 12,
      borderWidth: 1,
      paddingHorizontal: 12,
      paddingVertical: 9,
      backgroundColor: colors.selectedWash,
      borderColor: colors.border,
    },
    generatingText: {
      color: colors.textSecondary,
      fontWeight: "600",
    },
    exportPrimaryButton: {
      flex: 1,
      minHeight: Control.buttonCompact,
      backgroundColor: colors.primary,
      borderRadius: 12,
      alignItems: "center",
      justifyContent: "center",
      flexDirection: "row",
      gap: 6,
      paddingHorizontal: 10,
    },
    exportPrimaryText: {
      color: colors.onPrimary,
      fontWeight: "700",
    },
    statusRow: {
      width: "100%",
      marginTop: 12,
      borderRadius: 12,
      borderWidth: 1,
      paddingHorizontal: 12,
      paddingVertical: 9,
    },
    statusInfo: {
      backgroundColor: colors.selectedWash,
      borderColor: colors.border,
    },
    statusSuccess: {
      backgroundColor: colors.selectedWash,
      borderColor: colors.primary,
    },
    statusError: {
      backgroundColor: colors.selectedWash,
      borderColor: colors.error,
    },
    statusText: {
      lineHeight: 18,
    },
    statusTextInfo: {
      color: colors.textSecondary,
    },
    statusTextSuccess: {
      color: colors.primary,
      fontWeight: "600",
    },
    statusTextError: {
      color: colors.error,
      fontWeight: "600",
    },
  });
