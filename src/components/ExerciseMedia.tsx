import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { Image } from "expo-image";
import NetInfo from "@react-native-community/netinfo";

type Props = {
  gifUrl?: string | null;
  thumbnailUrl?: string | null;
};

export default function ExerciseMedia({ gifUrl, thumbnailUrl }: Props) {
  const uri = gifUrl || thumbnailUrl;
  const [isConnected, setIsConnected] = useState<boolean | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const sub = NetInfo.addEventListener((s) => setIsConnected(Boolean(s.isConnected)));
    return () => sub();
  }, []);

  if (!uri) return null;

  const showOfflineHint = isConnected === false && error;

  return (
    <View>
      <Image
        source={{ uri }}
        style={styles.image}
        contentFit="cover"
        cachePolicy="disk"
        transition={150}
        onError={() => setError(true)}
        onLoad={() => setError(false)}
      />

      {showOfflineHint ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>Медиа недоступно офлайн</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  image: {
    width: "100%",
    height: 170,
    borderRadius: 14,
  },
  badge: {
    position: "absolute",
    bottom: 10,
    left: 10,
    right: 10,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  badgeText: {
    color: "white",
    fontSize: 12,
    textAlign: "center",
  },
});
