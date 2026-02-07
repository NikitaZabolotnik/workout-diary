// CancelWorkoutButton.tsx
// Отменить тренировку (tinted red text + glow)
import React from "react";
import { GradientButton } from "./GradientButton";

type Props = {
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
};

export default function CancelWorkoutButton({ onPress, disabled, loading }: Props) {
  return (
    <GradientButton
      title="Отменить тренировку"
      onPress={onPress}
      disabled={disabled}
      loading={loading}
      colors={["#f0a7a7", "#ff7b7b"]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      height={33}
      // ✅ красный "ярче чем кнопка" + glow
      tintText
      tintColor="#de2f2f"
    />
  );
}
