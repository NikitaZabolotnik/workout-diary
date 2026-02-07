import React from "react";
import { FlatList, type FlatListProps } from "react-native";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";

type Props<T> = FlatListProps<T> & {
  extraBottom?: number;
};

export function ScreenList<T>(props: Props<T>) {
  const { extraBottom = 12, contentContainerStyle, ...rest } = props;

  const tabBarHeight = useBottomTabBarHeight();

  // ✅ Screen уже добавляет safe-area bottom через edges=["bottom"]
  // Поэтому тут добавляем ТОЛЬКО высоту табов + небольшой запас
  const bottomPad = tabBarHeight + extraBottom;

  return (
    <FlatList
      {...(rest as FlatListProps<T>)}
      contentContainerStyle={[contentContainerStyle, { paddingBottom: bottomPad }]}
    />
  );
}
