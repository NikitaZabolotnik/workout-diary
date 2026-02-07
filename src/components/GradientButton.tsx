// src/components/GradientButton.tsx
import React from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  StyleProp,
  ViewStyle,
  TextStyle,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { theme } from "../theme/theme";

type Props = {
  title: string;
  onPress: () => void | Promise<void>;
  icon?: string;
  disabled?: boolean;
  loading?: boolean;

  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;

  tintText?: boolean;
  tintColor?: string;
  glow?: boolean;
  glowRadius?: number;

  colors?: [string, string];
  start?: { x: number; y: number };
  end?: { x: number; y: number };
  height?: number;
  shadowColor?: string;
};

export function GradientButton({
  title,
  onPress,
  icon,
  disabled = false,
  loading = false,
  style,
  textStyle,

  colors = ["#3B82F6", "#4F46E5"],
  start = { x: 0, y: 0 },
  end = { x: 1, y: 0 },
  height = 48,
  shadowColor = "#4F46E5",

  tintText = false,
  tintColor = "rgba(255,255,255,0.95)",
  glow = false,
  glowRadius = 6,
}: Props) {
  const isDisabled = disabled || loading;

  // ✅ анти-двойной тап (особенно важно на Android)
  const lockRef = React.useRef(false);

  const handlePress = React.useCallback(async () => {
    if (isDisabled) return;
    if (lockRef.current) return;

    lockRef.current = true;

    try {
      await onPress();
    } finally {
      // даём UI время переключить loading/disabled
      setTimeout(() => {
        lockRef.current = false;
      }, 450);
    }
  }, [isDisabled, onPress]);

  return (
    <Pressable
      onPress={handlePress}
      disabled={isDisabled}
      hitSlop={10}
      style={({ pressed }) => [
        styles.button,
        { height },
        { shadowColor },
        isDisabled && styles.buttonDisabled,
        pressed && !isDisabled ? { opacity: 0.92 } : null,
        style,
      ]}
    >
      {/* ✅ ВАЖНО: чтобы градиент не перехватывал тапы на Android */}
      <LinearGradient
        pointerEvents="none"
        colors={colors}
        start={start}
        end={end}
        style={styles.fill}
      >
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <View style={styles.row}>
            {icon ? (
              <Text style={[styles.icon, tintText ? { color: tintColor } : null]}>
                {icon}
              </Text>
            ) : null}

            <Text
              style={[
                styles.text,
                tintText ? { color: tintColor } : null,
                glow
                  ? {
                      textShadowColor: tintColor,
                      textShadowOffset: { width: 0, height: 0 },
                      textShadowRadius: glowRadius,
                    }
                  : null,
                textStyle,
              ]}
            >
              {title}
            </Text>
          </View>
        )}
      </LinearGradient>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    borderRadius: theme.radius.lg,
    overflow: "hidden",
    justifyContent: "center",
    shadowOpacity: 0.22,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  buttonDisabled: { opacity: 0.55 },

  fill: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },

  icon: { color: "white", fontSize: 18, fontWeight: "900", marginTop: -1 },
  text: { color: "white", fontWeight: "900", fontSize: 15 },
});
