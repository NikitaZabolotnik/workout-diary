// PrimaryGradientButton.tsx
// Добавить упражнения (tinted text + glow)
import React from "react";
import { GradientButton } from "./GradientButton";

type Props = {
  title?: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
};

export default function PrimaryGradientButton({
  title = "Добавить упражнения",
  onPress,
  disabled,
  loading,
}: Props) {
  return (
    <GradientButton
      title={title}
      onPress={onPress}
      icon="+"
      disabled={disabled}
      loading={loading}
      colors={["#81b0fc", "#47c1fa"]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      height={33}
      // ✅ как на твоём примере: текст в цвет кнопки, но ярче + свечение
      tintText
      tintColor="#035fc1"
    />
  );
}
