// src/components/exercises/ExerciseDetailsModal.tsx
import React from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  ScrollView,
} from "react-native";
import { Image as ExpoImage } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { Exercise } from "../../models/Exercise";
import { theme } from "../../theme/theme";

export default function ExerciseDetailsModal({
  visible,
  exercise,
  onClose,
}: {
  visible: boolean;
  exercise: Exercise | null;
  onClose: () => void;
}) {
  // ✅ ХУКИ ВСЕГДА НАВЕРХУ (не зависят от exercise)
  const insets = useSafeAreaInsets();
  const [mediaError, setMediaError] = React.useState(false);

  // ✅ Безопасное значение id (чтобы не падать, когда exercise=null)
  const exerciseId = exercise?.id ?? "__none__";

  React.useEffect(() => {
    // при открытии другого упражнения / повторном открытии модалки сбрасываем ошибку
    setMediaError(false);
  }, [exerciseId, visible]);

  // ✅ После хуков можно делать ранний return
  if (!exercise) return null;

  const instructions = exercise.instructions?.filter(Boolean) ?? [];

  // Публичное упражнение = из общей базы (не пользовательское)
  const isPublicExercise =
    exercise.isPublic === true && (exercise.ownerId ?? null) === null;

  // ✅ В деталях хотим GIF.
  // Поддержка миграции:
  // - новое поле: gifUrl
  // - старое: imageUrl (у тебя сейчас там gif)
  const mediaUrl =
    (exercise as any).gifUrl ?? (exercise as any).imageUrl ?? undefined;

  // Пояснялка нужна только для публичных, и только когда реально нет медиа
  const showPublicHint = isPublicExercise && (!mediaUrl || mediaError);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      {/* ✅ backdrop кликабельный */}
      <Pressable style={styles.backdrop} onPress={onClose}>
        {/* ✅ card не закрывает модал при тапе внутри */}
        <Pressable style={styles.card} onPress={() => {}} hitSlop={0}>
          {/* Top bar */}
          <View style={styles.topRow}>
            <Pressable onPress={onClose} hitSlop={10} style={styles.topBtn}>
              <Text style={styles.topBtnText}>✕</Text>
            </Pressable>

            <Text style={styles.topTitle} numberOfLines={1}>
              {exercise.name}
            </Text>
          </View>

          {/* Один таб: Резюме */}
          <View style={styles.tabsRow}>
            <View style={[styles.tab, styles.tabActive]}>
              <Text style={styles.tabTextActive}>Резюме</Text>
            </View>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{
              paddingBottom: insets.bottom + 28,
            }}
          >
            {/* Media block */}
            <View style={styles.media}>
              {mediaUrl && !mediaError ? (
                <ExpoImage
                  source={{ uri: mediaUrl }}
                  style={styles.image}
                  contentFit="contain"
                  cachePolicy="disk"
                  transition={150}
                  onError={() => setMediaError(true)}
                />
              ) : (
                <View style={styles.imagePlaceholder}>
                  <Text style={styles.placeholderText}>Нет изображения</Text>

                  {showPublicHint ? (
                    <Text style={styles.publicHintText}>
                      Иллюстрация появится при подключении к интернету.
                    </Text>
                  ) : null}
                </View>
              )}

              {/* Play badge (просто UI) */}
              <View style={styles.playBadge}>
                <Text style={styles.playBadgeText}>▶</Text>
              </View>
            </View>

            {/* Instructions */}
            <Text style={styles.sectionTitle}>Инструкции</Text>

            {instructions.length === 0 ? (
              <Text style={styles.emptyText}>Инструкции не добавлены.</Text>
            ) : (
              <View style={styles.instructions}>
                {instructions.map((t, idx) => (
                  <View key={`${idx}-${t}`} style={styles.instrRow}>
                    <Text style={styles.instrNum}>{idx + 1}.</Text>
                    <Text style={styles.instrText}>{t}</Text>
                  </View>
                ))}
              </View>
            )}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "flex-end",
  },
  card: {
    backgroundColor: theme.colors.bg,
    borderTopLeftRadius: theme.radius.xl,
    borderTopRightRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    maxHeight: "92%",
  },

  topRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  topBtn: {
    width: 36,
    height: 36,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.chipBg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  topBtnText: { color: theme.colors.text, fontSize: 16, fontWeight: "900" },
  topTitle: {
    flex: 1,
    color: theme.colors.text,
    fontSize: 18,
    fontWeight: "900",
  },

  tabsRow: { flexDirection: "row", marginTop: 10, marginBottom: 12 },
  tab: {
    paddingHorizontal: 14,
    height: 34,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.chipBg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    justifyContent: "center",
  },
  tabActive: { backgroundColor: theme.colors.card },
  tabTextActive: {
    color: theme.colors.text,
    fontSize: 14,
    fontWeight: "900",
  },

  media: {
    borderRadius: theme.radius.xl,
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
    overflow: "hidden",
    position: "relative",
    marginBottom: 16,
  },
  image: {
    width: "100%",
    height: 190,
    backgroundColor: theme.colors.card,
  },
  imagePlaceholder: {
    height: 190,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.colors.card,
    paddingHorizontal: 14,
  },
  placeholderText: {
    color: theme.colors.subtext,
    fontSize: 14,
    fontWeight: "800",
  },
  publicHintText: {
    marginTop: 8,
    color: theme.colors.muted,
    fontSize: 13,
    fontWeight: "800",
    textAlign: "center",
  },

  playBadge: {
    position: "absolute",
    right: 14,
    bottom: 14,
    width: 40,
    height: 40,
    borderRadius: theme.radius.lg,
    backgroundColor: "rgba(96,165,250,0.25)",
    alignItems: "center",
    justifyContent: "center",
  },
  playBadgeText: { color: "#93c5fd", fontSize: 18, fontWeight: "900" },

  sectionTitle: {
    color: theme.colors.text,
    fontSize: 22,
    fontWeight: "900",
    marginBottom: 10,
  },
  emptyText: { color: theme.colors.subtext, fontSize: 15, lineHeight: 22 },

  instructions: { gap: 14 },
  instrRow: { flexDirection: "row", gap: 10 },
  instrNum: {
    color: theme.colors.text,
    fontSize: 18,
    fontWeight: "900",
    width: 26,
  },
  instrText: {
    color: theme.colors.text,
    fontSize: 18,
    lineHeight: 26,
    flex: 1,
  },
});
