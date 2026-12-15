import { Ionicons } from "@expo/vector-icons";
import React, { useMemo } from "react";
import {
  Image,
  type ImageSourcePropType,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useTranslation } from "react-i18next";

import NavBar from "@/components/layout/Navbar";
import ScreenContainer2 from "@/components/layout/ScreenContainer2";
import ScreenHeaderCard from "@/components/layout/ScreenHeaderCard";
import AppText from "@/components/ui/AppText";
import Copyright from "@/components/ui/Copyright";
import { useScreenPadding } from "@/constants/sizing";
import { useAppColors, type AppColors } from "@/hooks/useAppColors";

export default function AboutUsScreen() {
  const { t } = useTranslation();
  const colors = useAppColors();
  const { width } = useWindowDimensions();
  const isTablet = width >= 640;
  const screenPadding = useScreenPadding();
  const styles = useMemo(() => getStyles(colors), [colors]);

  return (
    <ScreenContainer2>
      <NavBar />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: screenPadding },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeaderCard
          title={t("dashboard.about.title")}
          subtitle={t("dashboard.about.subtitle")}
        />

        <View style={styles.missionCard}>
          <View style={styles.missionHeader}>
            <Image
              source={require("@/assets/images/adlawatt-icon.png")}
              style={styles.brandIcon}
              resizeMode="cover"
              accessibilityLabel="AdlaWatt logo"
            />
            <View style={styles.missionHeaderText}>
              <AppText variant="body" style={styles.teamName}>
                {t("dashboard.about.teamName")}
              </AppText>
              <AppText variant="caption" style={styles.teamMeta}>
                Northern Bukidnon State College
              </AppText>
            </View>
            <View style={styles.versionPill}>
              <AppText variant="caption" style={styles.versionPillText}>
                v1.0.0
              </AppText>
            </View>
          </View>

          <AppText variant="caption" style={styles.teamBio}>
            {t("dashboard.about.teamBio")}
          </AppText>

          <View style={styles.pillRow}>
            <View style={styles.focusPill}>
              <AppText variant="caption" style={styles.focusPillText}>
                {t("dashboard.about.pillMonitor")}
              </AppText>
            </View>
            <View style={styles.focusPill}>
              <AppText variant="caption" style={styles.focusPillText}>
                {t("dashboard.about.pillRecommend")}
              </AppText>
            </View>
            <View style={styles.focusPill}>
              <AppText variant="caption" style={styles.focusPillText}>
                {t("dashboard.about.pillProtect")}
              </AppText>
            </View>
          </View>
        </View>

        <View style={styles.developersSection}>
          <AppText variant="body" style={styles.sectionTitle}>
            {t("dashboard.about.developers")}
          </AppText>

          <View
            testID="about-developer-grid"
            style={[
              styles.developerGrid,
              isTablet && styles.developerGridTablet,
            ]}
          >
            <DeveloperProfile
              image={require("@/assets/images/developers/d1.jpg")}
              name="Francis Adrian Idul"
              role={t("dashboard.about.roleProgrammer")}
              description={t("dashboard.about.dev1Bio")}
              style={isTablet ? styles.developerFeatured : undefined}
            />

            <DeveloperProfile
              image={require("@/assets/images/developers/d2.jpg")}
              name="Rhics T. Geonzon"
              role={t("dashboard.about.roleDocumenter")}
              description={t("dashboard.about.dev2Bio")}
              style={isTablet ? styles.developerHalf : undefined}
            />

            <DeveloperProfile
              image={require("@/assets/images/developers/d3.jpg")}
              name="Troy M. Rojo"
              role={t("dashboard.about.roleDataAnalyst")}
              description={t("dashboard.about.dev3Bio")}
              style={isTablet ? styles.developerHalf : undefined}
            />
          </View>
        </View>

        <View style={styles.contactSection}>
          <AppText
            variant="body"
            style={[styles.sectionTitle, styles.contactTitle]}
          >
            {t("dashboard.about.contactDetails")}
          </AppText>

          <View
            testID="about-contact-list"
            style={[
              styles.contactList,
              isTablet && styles.contactListTablet,
            ]}
          >
            <View
              testID="about-contact-item"
              style={[
                styles.contactItem,
                isTablet && styles.contactItemTablet,
              ]}
            >
              <View
                testID="about-contact-icon-chip"
                style={[styles.iconChip, { backgroundColor: colors.dashboard.pvIconBg }]}
              >
                <Ionicons name="mail-outline" size={22} color={colors.dashboard.cardBorder} />
              </View>
              <View style={styles.contactTextWrap}>
                <AppText variant="caption" style={styles.contactLabel}>
                  {t("dashboard.about.emailLabel")}
                </AppText>
                <AppText variant="caption" style={styles.contactText}>
                  adlawatt@gmail.com
                </AppText>
              </View>
            </View>
          </View>
        </View>

        <Copyright />
      </ScrollView>
    </ScreenContainer2>
  );
}

interface DeveloperProfileProps {
  image: ImageSourcePropType;
  name: string;
  role: string;
  description: string;
  style?: StyleProp<ViewStyle>;
}

function DeveloperProfile({
  image,
  name,
  role,
  description,
  style,
}: DeveloperProfileProps) {
  const colors = useAppColors();
  const styles = useMemo(() => getStyles(colors), [colors]);

  return (
    <View testID="about-developer-profile" style={[styles.developerRow, style]}>
      <View style={styles.developerCard}>
        <Image
          source={image}
          style={styles.developerPhoto}
          resizeMode="cover"
          accessibilityLabel={`${name} profile photo`}
        />
        <View testID="about-developer-info" style={styles.developerInfo}>
          <AppText variant="body" style={styles.developerName}>
            {name}
          </AppText>
          <View style={styles.roleBadge}>
            <AppText variant="caption" style={styles.roleText}>
              {role}
            </AppText>
          </View>
          <AppText variant="caption" style={styles.developerDescription}>
            {description}
          </AppText>
        </View>
      </View>
    </View>
  );
}

const aboutDimensions = {
  sectionSpacing: 18,
  cardPadding: 14,
  cardBorderWidth: 2,
  cardRadius: 16,
  innerRadius: 12,
  iconChipSize: 40,
  monitorGap: 10,
  contentBottomPadding: 24,
};

const getStyles = (colors: AppColors) => {
  const d = colors.dashboard;
  return StyleSheet.create({
    scrollView: { flex: 1, backgroundColor: colors.background },
    content: { paddingTop: 20, paddingBottom: aboutDimensions.contentBottomPadding },

    missionCard: {
      width: "100%",
      backgroundColor: colors.surface,
      borderWidth: aboutDimensions.cardBorderWidth,
      borderColor: d.cardBorder,
      borderRadius: aboutDimensions.cardRadius,
      padding: aboutDimensions.cardPadding,
      gap: 12,
      marginBottom: aboutDimensions.sectionSpacing,
    },
    missionHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      minWidth: 0,
    },
    brandIcon: {
      width: 44,
      height: 44,
      borderRadius: aboutDimensions.innerRadius,
      backgroundColor: colors.placeholder,
      flexShrink: 0,
    },
    missionHeaderText: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
    teamName: { color: colors.text, fontWeight: "700", fontSize: 16, lineHeight: 22, flexShrink: 1 },
    teamMeta: { color: colors.textSecondary, fontSize: 12, fontWeight: "500", flexShrink: 1 },
    versionPill: {
      alignSelf: "flex-start",
      minHeight: 28,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 4,
      backgroundColor: d.pvIconBg,
      borderWidth: 1,
      borderColor: d.cardBorder,
      justifyContent: "center",
      flexShrink: 0,
    },
    versionPillText: { color: d.cardBorder, fontSize: 11, fontWeight: "700" },
    teamBio: { color: colors.textSecondary, lineHeight: 20, fontSize: 13, fontWeight: "400", flexShrink: 1 },
    pillRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
    focusPill: {
      minHeight: 28,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 4,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: d.cardBorder,
      justifyContent: "center",
    },
    focusPillText: { color: d.cardBorder, fontSize: 11, fontWeight: "700" },

    sectionTitle: { color: colors.text, fontWeight: "700", marginBottom: 10, flexShrink: 1 },
    developersSection: { width: "100%", marginBottom: aboutDimensions.sectionSpacing },
    contactSection: { width: "100%" },
    developerGrid: { width: "100%", gap: aboutDimensions.monitorGap },
    developerGridTablet: { flexDirection: "row", flexWrap: "wrap", alignItems: "stretch" },
    developerRow: { width: "100%", minWidth: 0, flexShrink: 1 },
    developerFeatured: { flexBasis: "100%", flexGrow: 1, flexShrink: 1, minWidth: 0 },
    developerHalf: { flexBasis: "48%", flexGrow: 1, flexShrink: 1, minWidth: 0 },
    developerCard: {
      width: "100%",
      minWidth: 0,
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 12,
      backgroundColor: colors.surface,
      borderWidth: aboutDimensions.cardBorderWidth,
      borderColor: d.cardBorder,
      borderRadius: aboutDimensions.cardRadius,
      padding: aboutDimensions.cardPadding,
    },
    developerPhoto: {
      width: 56,
      height: 56,
      borderRadius: aboutDimensions.innerRadius,
      backgroundColor: colors.placeholder,
      flexShrink: 0,
    },
    developerInfo: { flex: 1, minWidth: 0, flexShrink: 1, gap: 6 },
    developerName: { color: colors.text, fontWeight: "700", fontSize: 15, lineHeight: 20, flexShrink: 1 },
    roleBadge: {
      alignSelf: "flex-start",
      maxWidth: "100%",
      minHeight: 28,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 4,
      backgroundColor: d.pvIconBg,
      borderWidth: 1,
      borderColor: d.cardBorder,
    },
    roleText: { color: d.cardBorder, fontSize: 12, fontWeight: "700", flexShrink: 1 },
    developerDescription: { color: colors.textSecondary, lineHeight: 19, fontWeight: "400", fontSize: 13, flexShrink: 1 },

    contactTitle: { marginTop: 8, marginBottom: 12 },
    contactList: { width: "100%", gap: aboutDimensions.monitorGap, marginBottom: 20 },
    contactListTablet: { flexDirection: "row", flexWrap: "wrap", alignItems: "stretch" },
    contactItem: {
      width: "100%",
      minWidth: 0,
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      backgroundColor: colors.surface,
      borderWidth: aboutDimensions.cardBorderWidth,
      borderColor: d.cardBorder,
      borderRadius: aboutDimensions.cardRadius,
      padding: aboutDimensions.cardPadding,
      minHeight: 50,
      flexShrink: 1,
    },
    contactItemTablet: { flexBasis: "48%", flexGrow: 1, flexShrink: 1, minWidth: 0 },
    iconChip: {
      width: aboutDimensions.iconChipSize,
      height: aboutDimensions.iconChipSize,
      borderRadius: aboutDimensions.innerRadius,
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    },
    contactTextWrap: { flex: 1, minWidth: 0 },
    contactLabel: { color: colors.textSecondary, fontSize: 11, fontWeight: "600", textTransform: "uppercase" },
    contactText: { color: colors.text, fontWeight: "600", fontSize: 14, flexShrink: 1 },
  });
};
