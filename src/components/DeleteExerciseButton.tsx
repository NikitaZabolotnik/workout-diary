import React from "react";
import { Pressable, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Feather } from "@expo/vector-icons";
import { theme } from "../theme/theme";

type Props = {
  onPress: () => void;
};

export default function DeleteExerciseButton({ onPress }: Props) {
  return (
    <Pressable onPress={onPress} hitSlop={8}>
      <LinearGradient
        colors={["#eef2ff", "#e0e7ff"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.wrap}
      >
        <Feather name="x" size={14} color="#1e293b" />
      </LinearGradient>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.06)",
  },
});
