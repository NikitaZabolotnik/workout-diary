import React, { useEffect, useState } from "react";
import { View, StyleSheet } from "react-native";
import { Image } from "expo-image";
import NetInfo from "@react-native-community/netinfo";

type Props = {
  uri?: string | null;
  size?: number;
  borderRadius?: number;
};

export default function ExerciseThumbnail({
  uri,
  size = 44,
  borderRadius = 10,
}: Props) {
  const [isConnected, setIsConnected] = useState<boolean | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const sub = NetInfo.addEventListener((s) => setIsConnected(Boolean(s.isConnected)));
    return () => sub();
  }, []);

  // если ссылки нет — показываем пустой “квадратик” как у тебя
  if (!uri) return <View style={[styles.placeholder, { width: size, height: size, borderRadius }]} />;

  const showPlaceholder = isConnected === false && error;

  return (
    <View style={{ width: size, height: size }}>
      {showPlaceholder ? (
        <View style={[styles.placeholder, { width: size, height: size, borderRadius }]} />
      ) : (
        <Image
          source={{ uri }}
          style={{ width: size, height: size, borderRadius }}
          contentFit="cover"
          cachePolicy="disk"
          transition={120}
          onError={() => setError(true)}
          onLoad={() => setError(false)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  placeholder: {
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
});
