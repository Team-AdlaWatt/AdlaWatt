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
import {
  useAppColors,
  type AppColors,
} from "@/hooks/useAppColors";

export default function AboutUsScreen() {
  const { t } = useTranslation();
  const colors = useAppColors();
  const { width } = useWindowDimensions();

  // Match the Dashboard tablet breakpoint; phones always stack.
  const isTablet = width >= 640;
  const isCompact = width < 360;
  const screenPadding = useScreenPadding();

  const styles = useMemo(
    () => getStyles(colors),
    [colors],
  );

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

        <View style={styles.teamCard}>
          <AppText
            variant="heading"
            style={styles.teamName}
          >
            {t("dashboard.about.teamName")}
          </AppText>

          <AppText
            variant="caption"
            style={styles.teamBio}
          >
            {t("dashboard.about.teamBio")}
          </AppText>
        </View>

        <View style={styles.developersSection}>
          <AppText
            variant="body"
            style={styles.sectionTitle}
          >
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
              compact={isCompact}
              style={
                isTablet
                  ? styles.developerFeatured
                  : undefined
              }
            />

            <DeveloperProfile
              image={require("@/assets/images/developers/d2.jpg")}
              name="Rhics T. Geonzon"
              role={t("dashboard.about.roleDocumenter")}
              description={t("dashboard.about.dev2Bio")}
              compact={isCompact}
              style={
                isTablet
                  ? styles.developerHalf
                  : undefined
              }
            />

            <DeveloperProfile
              image={require("@/assets/images/developers/d3.jpg")}
              name="Troy M. Rojo"
              role={t("dashboard.about.roleDataAnalyst")}
              description={t("dashboard.about.dev3Bio")}
              compact={isCompact}
              style={
                isTablet
                  ? styles.developerHalf
                  : undefined
              }
            />
          </View>
        </View>

        <View style={styles.contactSection}>
          <AppText
            variant="body"
            style={[
              styles.sectionTitle,
              styles.contactTitle,
            ]}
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
                style={[
                  styles.iconChip,
                  { backgroundColor: colors.dashboard.pvIconBg },
                ]}
              >
                <Ionicons
                  name="call-outline"
                  size={24}
                  color={colors.dashboard.pvIcon}
                />
              </View>

              <AppText
                variant="caption"
                style={styles.contactText}
              >
                +63 XXX XXX XXXX
              </AppText>
            </View>

            <View
              testID="about-contact-item"
              style={[
                styles.contactItem,
                isTablet && styles.contactItemTablet,
              ]}
            >
              <View
                style={[
                  styles.iconChip,
                  { backgroundColor: colors.dashboard.pvIconBg },
                ]}
              >
                <Ionicons
                  name="mail-outline"
                  size={24}
                  color={colors.dashboard.pvIcon}
                />
              </View>

              <AppText
                variant="caption"
                style={styles.contactText}
              >
                adlawatt@gmail.com
              </AppText>
            </View>
          </View>
        </View>

        <Copyright />
      </ScrollView>
    </ScreenContainer2>
  );
}

/* =========================================================
   Developer Profile Component
   ========================================================= */

interface DeveloperProfileProps {
  image: ImageSourcePropType;
  name: string;
  role: string;
  description: string;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

function DeveloperProfile({
  image,
  name,
  role,
  description,
  compact = false,
  style,
}: DeveloperProfileProps) {
  const colors = useAppColors();

  const styles = useMemo(
    () => getStyles(colors),
    [colors],
  );

  const imageSize = compact ? 72 : 82;

  return (
    <View
      testID="about-developer-profile"
      style={[styles.developerRow, style]}
    >
      <View
        style={[
          styles.developerVisual,
          { width: imageSize },
        ]}
      >
        <Image
          source={image}
          style={[
            styles.developerImage,
            {
              width: imageSize,
              height: imageSize,
              borderRadius: imageSize / 2,
            },
          ]}
          resizeMode="cover"
          accessibilityLabel={`${name} profile photo`}
        />
      </View>

      <View
        testID="about-developer-info"
        style={styles.developerInfo}
      >
        <AppText
          variant="body"
          style={styles.developerName}
        >
          {name}
        </AppText>

        <View style={styles.roleBadge}>
          <AppText
            variant="caption"
            style={styles.roleText}
          >
            {role}
          </AppText>
        </View>

        <AppText
          variant="caption"
          style={styles.developerDescription}
        >
          {description}
        </AppText>
      </View>
    </View>
  );
}

/* =========================================================
   Styles
   ========================================================= */

const aboutDimensions = {
  sectionSpacing: 18,
  cardPadding: 14,
  cardBorderWidth: 2,
  cardRadius: 16,
  innerRadius: 12,
  iconChipSize: 40,
  monitorGap: 10,
  developerImageSize: 82,
  contentBottomPadding: 24,
};

const getStyles = (colors: AppColors) => {
  const d = colors.dashboard;

  return StyleSheet.create({
    scrollView: {
      flex: 1,
      backgroundColor: colors.background,
    },

    content: {
      paddingTop: 20,
      paddingBottom: aboutDimensions.contentBottomPadding,
    },

    teamCard: {
      width: "100%",
      backgroundColor: colors.surface,
      borderWidth: aboutDimensions.cardBorderWidth,
      borderColor: d.cardBorder,
      borderRadius: aboutDimensions.cardRadius,
      padding: aboutDimensions.cardPadding,
      gap: aboutDimensions.monitorGap,
      marginBottom: aboutDimensions.sectionSpacing,
    },

    teamName: {
      color: colors.text,
      fontWeight: "800",
      fontSize: 18,
      lineHeight: 24,
      flexShrink: 1,
    },

    teamBio: {
      color: colors.textSecondary,
      lineHeight: 22,
      fontWeight: "400",
      flexShrink: 1,
    },

    sectionTitle: {
      color: colors.text,
      fontWeight: "700",
      marginBottom: 10,
      flexShrink: 1,
    },

    developersSection: {
      width: "100%",
      marginBottom: aboutDimensions.sectionSpacing,
    },

    contactSection: {
      width: "100%",
    },

    developerGrid: {
      width: "100%",
      gap: aboutDimensions.monitorGap,
    },

    developerGridTablet: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "stretch",
    },

    developerRow: {
      width: "100%",
      minWidth: 0,
      flexDirection: "row",
      flexShrink: 1,
      alignItems: "flex-start",
      gap: 12,
    },

    developerFeatured: {
      flexBasis: "100%",
      flexGrow: 1,
      flexShrink: 1,
      minWidth: 0,
    },

    developerHalf: {
      flexBasis: "48%",
      flexGrow: 1,
      flexShrink: 1,
      minWidth: 0,
    },

    developerVisual: {
      width: aboutDimensions.developerImageSize,
      alignItems: "center",
      flexShrink: 0,
    },

    developerImage: {
      width: aboutDimensions.developerImageSize,
      height: aboutDimensions.developerImageSize,
      borderRadius: aboutDimensions.developerImageSize / 2,
    },

    developerInfo: {
      flex: 1,
      minWidth: 0,
      flexShrink: 1,
      backgroundColor: colors.surface,
      borderWidth: aboutDimensions.cardBorderWidth,
      borderColor: d.cardBorder,
      borderRadius: aboutDimensions.cardRadius,
      padding: aboutDimensions.cardPadding,
      gap: 8,
      minHeight: aboutDimensions.developerImageSize,
    },

    developerName: {
      color: colors.text,
      fontWeight: "700",
      fontSize: 16,
      lineHeight: 21,
      flexShrink: 1,
      minWidth: 0,
    },

    roleBadge: {
      alignSelf: "flex-start",
      maxWidth: "100%",
      minHeight: 28,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 4,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: d.pvPillBg,
      flexShrink: 1,
    },

    roleText: {
      color: d.pvPillText,
      fontSize: 12,
      fontWeight: "700",
      flexShrink: 1,
      minWidth: 0,
    },

    developerDescription: {
      color: colors.textSecondary,
      lineHeight: 18,
      fontWeight: "400",
      fontSize: 12,
      flexShrink: 1,
      minWidth: 0,
    },

    contactTitle: {
      marginTop: 8,
      marginBottom: 12,
    },

    contactList: {
      width: "100%",
      gap: aboutDimensions.monitorGap,
      marginBottom: 20,
    },

    contactListTablet: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "stretch",
    },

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

    contactItemTablet: {
      flexBasis: "48%",
      flexGrow: 1,
      flexShrink: 1,
      minWidth: 0,
    },

    iconChip: {
      width: aboutDimensions.iconChipSize,
      height: aboutDimensions.iconChipSize,
      borderRadius: aboutDimensions.innerRadius,
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    },

    contactText: {
      color: colors.text,
      fontWeight: "500",
      flex: 1,
      flexShrink: 1,
      minWidth: 0,
    },
  });
};
