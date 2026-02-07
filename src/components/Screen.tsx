import React from "react";
import { SafeAreaView, type Edge } from "react-native-safe-area-context";
import type { StyleProp, ViewStyle } from "react-native";
import { LinearGradient } from "expo-linear-gradient";

const H_PADDING = 16;
const TOP_PADDING = 10;

type Props = {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  edges?: Edge[];
};

export function Screen({ children, style, edges = ["top", "bottom"] }: Props) {
  return (
    <LinearGradient
      colors={["#F2F6FF", "#FFFFFF"]}
      start={{ x: 0, y: 0 }}
      end={{ x: 0, y: 1 }}
      style={{ flex: 1 }}
    >
      <SafeAreaView
        edges={edges}
        style={[
          {
            flex: 1,
            paddingHorizontal: H_PADDING,
            paddingTop: TOP_PADDING,
            backgroundColor: "transparent",
          },
          style,
        ]}
      >
        {children}
      </SafeAreaView>
    </LinearGradient>
  );
}
