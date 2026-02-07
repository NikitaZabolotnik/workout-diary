// +Шаблон
import React from "react";
import { Pressable, Text, StyleSheet, ViewStyle } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { theme } from "../theme/theme";

type Props = {
  title: string;
  onPress: () => void;
  style?: ViewStyle;
};

export function GradientChipButton({ title, onPress, style }: Props) {
  return (
    <Pressable onPress={onPress}>
      {({ pressed }) => (
        <LinearGradient
          colors={
            pressed
               ? ["#aabffb", "#aabffb"]
               : ["#e4e9fb", "#92aaea"]
          }
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={[styles.container, style]}
        >
          <Text style={styles.text}>{title}</Text>
        </LinearGradient>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: theme.radius.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  text: {
    color: "#1F3FCC", // яркий синий текст
    fontWeight: "900",
    fontSize: 14,
  },
});
