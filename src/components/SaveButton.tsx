// src/components/SaveButton.tsx
import React from "react";
import { GradientButton } from "./GradientButton";

type Props = {
  title?: string;
  onPress: () => void | Promise<void>;
  disabled?: boolean;
  loading?: boolean;
};

export default function SaveButton({
  title = "Сохранить",
  onPress,
  disabled = false,
  loading = false,
}: Props) {
  const locked = disabled || loading;

  return (
    <GradientButton
      title={title}
      onPress={onPress}
      disabled={locked}
      loading={loading}
      colors={["#4e7ffc", "#1947c7"]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      height={44}
    />
  );
}
