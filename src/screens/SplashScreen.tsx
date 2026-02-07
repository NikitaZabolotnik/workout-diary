import React, { useEffect } from "react";
import { View, Text, StyleSheet, ActivityIndicator } from "react-native";
import { Screen } from "../components/Screen";

type Props = {
  onFinish: () => void;
};

/**
 * SplashScreen
 * - показывается при старте приложения
 * - даёт время инициализировать Firebase / Auth
 * - НЕ содержит бизнес-логики
 */
export default function SplashScreen({ onFinish }: Props) {
  useEffect(() => {
    const timer = setTimeout(onFinish, 1200);
    return () => clearTimeout(timer);
  }, [onFinish]);

  return (
    <Screen style={styles.screen} edges={["top"]}>
      <View style={styles.center}>
        <Text style={styles.title}>FitTrack</Text>
        <Text style={styles.subtitle}>Дневник силовых тренировок</Text>

        <ActivityIndicator
          size="large"
          color="rgba(255,255,255,0.85)"
          style={{ marginTop: 28 }}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: "#071A2E",
  },

  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },

  title: {
    color: "white",
    fontSize: 34,
    fontWeight: "800",
    letterSpacing: 0.5,
  },

  subtitle: {
    color: "rgba(255,255,255,0.75)",
    marginTop: 10,
    fontSize: 16,
    fontWeight: "600",
  },
});
