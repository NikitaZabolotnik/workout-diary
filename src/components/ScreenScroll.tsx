import React from "react";
import { ScrollView, type ScrollViewProps } from "react-native";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";

type Props = ScrollViewProps & {
  children: React.ReactNode;
  extraBottom?: number;
};

export function ScreenScroll({ children, extraBottom = 12, ...props }: Props) {
  const tabBarHeight = useBottomTabBarHeight();

  // ✅ Screen на Tab-экранах будет edges={["top"]}, значит safe-area bottom не нужен тут
  const bottomPad = tabBarHeight + extraBottom;

  return (
    <ScrollView
      {...props}
      contentContainerStyle={[
        props.contentContainerStyle,
        { paddingBottom: bottomPad },
      ]}
    >
      {children}
    </ScrollView>
  );
}
