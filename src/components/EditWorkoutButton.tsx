import React from "react";
import { Pressable, StyleSheet, Text, View, StyleProp, ViewStyle } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { theme } from "../theme/theme";
import { MaterialCommunityIcons } from "@expo/vector-icons";

type Props = {
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
};

export default function EditWorkoutButton({ onPress, style }: Props) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={10}
      style={({ pressed }) => [
        styles.wrap,
        pressed ? { opacity: 0.92, transform: [{ scale: 0.98 }] } : null,
        style as any,
      ]}
    >
      <LinearGradient
        colors={["#e4e9fb", "#b1c6ff"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.grad}
      >
        <View style={styles.inner}>
          <MaterialCommunityIcons
            name="pencil-outline"
            size={18}
            color="#0F172A"
            />
        </View>
      </LinearGradient>
    </Pressable>
  );
}

const SIZE = 35;

const styles = StyleSheet.create({
  wrap: {
    width: SIZE,
    height: SIZE,
    borderRadius: 12,
    overflow: "hidden",
    elevation: 3,
  },
  grad: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(15, 23, 42, 0.08)",
  },
  inner: { flex: 1, alignItems: "center", justifyContent: "center" },
  icon: {
    color: "#0F172A",
    fontSize: 16,
    fontWeight: "900",
  },
});
