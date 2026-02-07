import React from "react";
import { StyleProp, ViewStyle } from "react-native";
import { GradientButton } from "./GradientButton";

type Props = {
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
};

export default function AddSetButton({ onPress, disabled, loading, style }: Props) {
  return (
    <GradientButton
      title="+ Добавить сет"
      onPress={onPress}
      disabled={disabled}
      loading={loading}
      colors={["#4c6fa7", "#1a284b"]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      height={33}
      textStyle={{ fontSize: 14 }}
      style={[{ marginTop: 12 }, style]}
    />
  );
}
