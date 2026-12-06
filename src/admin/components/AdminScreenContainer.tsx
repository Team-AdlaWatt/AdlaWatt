import React, { useMemo } from "react";
import {
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from "react-native";

import ScrollToTopButton from "@/components/layout/ScrollToTopButton";
import { useScreenPadding } from "@/constants/sizing";
import type { ScrollToTopController } from "@/hooks/useScrollToTopController";

import AdminNavBarBottom from "@/admin/components/AdminNavBarBottom";
import type { AdminTab } from "@/admin/constants";
import {
  useAppColors,
  type AppColors,
} from "@/hooks/useAppColors";

// ============================================================
// ADMIN SCREEN CONTAINER
//
// Same contract as household ScreenContainer2: full-height
// background, centered maxWidth 768 column, bottom nav in
// normal flow, optional scroll-to-top button. Only difference:
// admin bottom tabs (controlled).
// ============================================================

interface AdminScreenContainerProps {
  children: React.ReactNode;
  activeTab: AdminTab;
  onTabChange: (tab: AdminTab) => void;
  scrollToTop?: ScrollToTopController;
  style?: StyleProp<ViewStyle>;
}

export default function AdminScreenContainer({
  children,
  activeTab,
  onTabChange,
  scrollToTop,
  style,
}: AdminScreenContainerProps) {
  const colors = useAppColors();
  const screenPadding = useScreenPadding();

  const styles = useMemo(
    () => getStyles(colors),
    [colors],
  );

  return (
    <View style={styles.container}>
      <View style={[styles.content, style]}>
        {children}

        {scrollToTop ? (
          <ScrollToTopButton
            enabled={scrollToTop.enabled}
            onPress={scrollToTop.scrollToTop}
            rightOffset={screenPadding}
            bottomOffset={16}
          />
        ) : null}
      </View>

      <AdminNavBarBottom
        value={activeTab}
        onChange={onTabChange}
      />
    </View>
  );
}

const getStyles = (colors: AppColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },

    content: {
      flex: 1,
      width: "100%",
      maxWidth: 768,
      alignSelf: "center",
    },
  });
