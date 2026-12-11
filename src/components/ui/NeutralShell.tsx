import React from "react";
import {
  ActivityIndicator,
  Image,
  StyleSheet,
  View,
} from "react-native";

import { Colors } from "@/constants/colors";

export default function NeutralShell() {
  return (
    <View style={styles.container}>
      <Image
        source={require("@/assets/images/adlawatt-logo.png")}
        style={styles.logo}
        resizeMode="contain"
        accessibilityLabel="AdlaWatt"
      />

      <ActivityIndicator
        size="large"
        color={Colors.light.primary}
        style={styles.loading}
        accessibilityLabel="Loading"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.light.background,
    paddingHorizontal: 30,
  },
  logo: {
    width: 180,
    height: 72,
  },
  loading: {
    marginTop: 20,
    transform: [{ scale: 0.85 }],
  },
});
