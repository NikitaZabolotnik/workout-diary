//FinishWorkoutButton.tsx
import React from "react";
import { GradientButton } from "./GradientButton";

type Props = {
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
};

export default function FinishWorkoutButton({ onPress, disabled, loading }: Props) {
  return (
    <GradientButton
      title="Конец"
      onPress={onPress}
      disabled={disabled}
      loading={loading}
      colors={["#05a23e", "#24b749"]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      shadowColor="#16a34a"
      height={34}
      textStyle={{ fontSize: 14 }}
    />
  );
}
