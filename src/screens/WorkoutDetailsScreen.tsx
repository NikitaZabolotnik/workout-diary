// src/screens/WorkoutDetailsScreen.tsx
import React from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Dimensions,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { LinearGradient } from "expo-linear-gradient";

import { RootStackParamList } from "../navigation/types";
import useWorkoutDetailsViewModel from "../viewmodels/useWorkoutDetailsViewModel";
import { calcWorkoutVolumeKg } from "../services/workoutMetrics";
import { formatDate } from "../utils/formatDate";
import { Screen } from "../components/Screen";
import { theme } from "../theme/theme";

import PrimaryGradientButton from "../components/PrimaryGradientButton";
import SaveButton from "../components/SaveButton";

type Props = NativeStackScreenProps<RootStackParamList, "WorkoutDetails">;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

function uniqueInOrder(values: string[]) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of values) {
    if (!v) continue;
    if (!seen.has(v)) {
      seen.add(v);
      out.push(v);
    }
  }
  return out;
}

type GroupedExercise = {
  exerciseId: string;
  name: string;
  sets: Array<{ id: string; weight: number; reps: number }>;
};

function groupSetsByExercise(
  sets: Array<{ id: string; exerciseId: string; weight: number; reps: number }>,
  nameById: Record<string, string>
): GroupedExercise[] {
  const order = uniqueInOrder(sets.map((s) => s.exerciseId));
  const map: Record<string, GroupedExercise> = {};

  for (const exId of order) {
    map[exId] = { exerciseId: exId, name: nameById[exId] ?? exId, sets: [] };
  }

  for (const s of sets) {
    const exId = s.exerciseId;
    if (!map[exId]) {
      map[exId] = { exerciseId: exId, name: nameById[exId] ?? exId, sets: [] };
      order.push(exId);
    }
    map[exId].sets.push({
      id: s.id,
      weight: Number(s.weight ?? 0),
      reps: Number(s.reps ?? 0),
    });
  }

  return order.map((id) => map[id]).filter(Boolean);
}

export default function WorkoutDetailsScreen({ route, navigation }: Props) {
  const { workoutId } = route.params as any;

  const initialWorkout = (route.params as any)?.initialWorkout ?? null;

  const { loading, error, workout, exerciseNameById, reload, updateMeta } =
    useWorkoutDetailsViewModel(workoutId);

  const effectiveWorkout =
    initialWorkout &&
    (initialWorkout?.sets?.length ?? 0) > 0 &&
    (workout?.sets?.length ?? 0) === 0
      ? initialWorkout
      : workout ?? initialWorkout;

  const [editVisible, setEditVisible] = React.useState(false);

  const [titleDraft, setTitleDraft] = React.useState("");
  const [noteDraft, setNoteDraft] = React.useState("");

  const [saving, setSaving] = React.useState(false);

  // ✅ Подъём модалки как на Exercises:
  // меряем реальную позицию карточки на экране и поднимаем, если клавиатура перекрывает.
  const shiftY = React.useRef(new Animated.Value(0)).current;
  const cardRef = React.useRef<any>(null);
  const winH = Dimensions.get("window").height;

  const animateShift = (toValue: number) => {
    Animated.timing(shiftY, {
      toValue,
      duration: Platform.OS === "ios" ? 260 : 220,
      useNativeDriver: true,
    }).start();
  };

  React.useEffect(() => {
    // при открытии модалки всегда сбрасываем сдвиг
    if (editVisible) animateShift(0);
  }, [editVisible]);

  React.useEffect(() => {
    const showEvt = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvt = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const EXTRA = 20; // запас между кнопками и клавиатурой
    const MIN_TOP_GAP = 24; // чтобы не улетало слишком вверх

    const showSub = Keyboard.addListener(showEvt as any, (e: any) => {
      const keyboardTopY = e?.endCoordinates?.screenY ?? winH;

      // меряем карточку в окне, считаем перекрытие
      requestAnimationFrame(() => {
        const node = cardRef.current;
        if (!node?.measureInWindow) return;

        node.measureInWindow((x: number, y: number, w: number, h: number) => {
          const cardBottom = y + h;
          const overlap = cardBottom - (keyboardTopY - EXTRA);

          if (overlap > 0) {
            // поднимаем, но не выше минимального отступа сверху
            const maxUp = Math.max(0, y - MIN_TOP_GAP);
            const targetUp = Math.min(overlap, maxUp);
            animateShift(-targetUp);
          } else {
            animateShift(0);
          }
        });
      });
    });

    const hideSub = Keyboard.addListener(hideEvt as any, () => {
      animateShift(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [shiftY, winH]);

  React.useEffect(() => {
    if (!effectiveWorkout) return;
    if (!editVisible) {
      setTitleDraft(effectiveWorkout.title ?? "");
      setNoteDraft(effectiveWorkout.note ?? "");
    }
  }, [effectiveWorkout?.id, effectiveWorkout?.title, effectiveWorkout?.note, editVisible]);

  const openEdit = () => {
    setTitleDraft(effectiveWorkout?.title ?? "");
    setNoteDraft(effectiveWorkout?.note ?? "");
    setEditVisible(true);
  };

  const closeEdit = () => {
    Keyboard.dismiss();
    if (!saving) setEditVisible(false);
  };

  const saveEdit = async () => {
    const t = titleDraft.trim();
    if (!t) {
      Alert.alert("Ошибка", "Название не может быть пустым");
      return;
    }

    if (saving) return;

    setSaving(true);

    const timeoutId = setTimeout(() => {
      setSaving(false);
    }, 8000);

    try {
      const ok = await updateMeta(t, noteDraft.trim());
      const success = typeof ok === "boolean" ? ok : true;

      if (success) {
        setEditVisible(false);
      } else {
        Alert.alert("Ошибка", "Не удалось сохранить изменения");
      }
    } catch (e) {
      console.log("WorkoutDetails saveEdit error:", e);
      Alert.alert("Ошибка", "Не удалось сохранить изменения");
    } finally {
      clearTimeout(timeoutId);
      setSaving(false);
    }
  };

  if (loading && !effectiveWorkout) {
    return (
      <Screen>
        <View style={styles.center}>
          <ActivityIndicator size="large" />
          <Text style={styles.muted}>Загрузка…</Text>
        </View>
      </Screen>
    );
  }

  if ((error && !effectiveWorkout) || !effectiveWorkout) {
    return (
      <Screen>
        <View style={styles.center}>
          <Text style={styles.errorTitle}>Ошибка</Text>
          <Text style={styles.muted}>{error ?? "Нет данных"}</Text>
          <Pressable style={styles.retryBtn} onPress={reload}>
            <Text style={styles.retryText}>Повторить</Text>
          </Pressable>
        </View>
      </Screen>
    );
  }

  const volume = calcWorkoutVolumeKg(effectiveWorkout as any);
  const grouped = groupSetsByExercise(
    ((((effectiveWorkout as any)?.sets ?? []) as any) ?? []) as any,
    exerciseNameById ?? {}
  );

  return (
    <Screen style={{ paddingHorizontal: 0 }}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.topRow}>
          <Pressable onPress={() => navigation.goBack()} hitSlop={12} style={styles.backBtnWrap}>
            {({ pressed }) => (
              <LinearGradient
                colors={pressed ? ["#c7d6ff", "#b3c6ff"] : ["#e4e9fb", "#92aaea"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.backBtn}
              >
                <Text style={styles.backIcon}>‹</Text>
              </LinearGradient>
            )}
          </Pressable>

          <View style={{ width: 46, height: 40 }} />
        </View>

        <View style={styles.headerCard}>
          <Text style={styles.title}>{effectiveWorkout.title || "Тренировка"}</Text>
          <Text style={styles.subtitle}>{formatDate(effectiveWorkout.date)}</Text>

          {effectiveWorkout.note ? <Text style={styles.note}>{effectiveWorkout.note}</Text> : null}

          <View style={styles.summaryRow}>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>Сетов: {(effectiveWorkout.sets ?? []).length}</Text>
            </View>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>Упражнений: {grouped.length}</Text>
            </View>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>Объём: {Math.round(volume)} кг</Text>
            </View>
          </View>

          <View style={styles.actionsCol}>
            <PrimaryGradientButton title="Редактировать" onPress={openEdit} />
          </View>
        </View>

        {grouped.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.muted}>Сетов пока нет.</Text>
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            {grouped.map((g) => (
              <View key={g.exerciseId} style={styles.exerciseCard}>
                <Text style={styles.exerciseTitle} numberOfLines={2}>
                  {g.name}
                </Text>

                <View style={{ gap: 8 }}>
                  {g.sets.map((s, idx) => (
                    <View key={s.id} style={styles.setLine}>
                      <Text style={styles.setLeft}>
                        {idx + 1}
                        {"  "}
                        {s.weight} кг × {s.reps}
                      </Text>

                      <Text style={styles.setRight}>
                        {Math.round((s.weight ?? 0) * (s.reps ?? 0))} кг
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      <Modal visible={editVisible} transparent animationType="fade" onRequestClose={closeEdit}>
        <Pressable style={styles.pBackdrop} onPress={closeEdit}>
          <AnimatedPressable
            ref={cardRef}
            style={[styles.pCard, { transform: [{ translateY: shiftY }] }]}
            onPress={() => {}}
            onPressIn={(e: any) => e.stopPropagation?.()}
          >
            <Text style={styles.modalTitle}>Редактировать тренировку</Text>

            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              style={{ maxHeight: 420 }}
              contentContainerStyle={{ paddingBottom: 16 }}
            >
              <Text style={styles.modalLabel}>Название</Text>
              <TextInput
                value={titleDraft}
                onChangeText={setTitleDraft}
                style={styles.input}
                placeholder="Название тренировки"
                placeholderTextColor={theme.colors.subtext}
                editable={!saving}
                returnKeyType="done"
                onSubmitEditing={saveEdit}
              />

              <Text style={styles.modalLabel}>Заметка</Text>
              <TextInput
                value={noteDraft}
                onChangeText={setNoteDraft}
                style={[styles.input, styles.textarea]}
                placeholder="Заметка (необязательно)"
                placeholderTextColor={theme.colors.subtext}
                multiline
                editable={!saving}
              />

              <View style={styles.modalRow}>
                <Pressable
                  style={[styles.modalBtn, styles.modalBtnGhost, saving && { opacity: 0.7 }]}
                  onPress={closeEdit}
                  disabled={saving}
                >
                  <Text style={styles.modalBtnText}>Отмена</Text>
                </Pressable>

                <View style={{ flex: 1, marginLeft: 8 }}>
                  <SaveButton
                    title={saving ? "Сохранение..." : "Сохранить"}
                    onPress={saveEdit}
                    loading={saving}
                    disabled={saving}
                  />
                </View>
              </View>
            </ScrollView>
          </AnimatedPressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingBottom: 18, gap: 12 },

  topRow: {
    marginTop: 8,
    marginBottom: 6,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  backBtnWrap: { borderRadius: 999 },
  backBtn: {
    width: 46,
    height: 40,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  backIcon: { color: "#1F3FCC", fontSize: 26, fontWeight: "900", marginTop: -6 },

  headerCard: {
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.xl,
    padding: 14,
    gap: 8,
  },

  title: { fontSize: 22, fontWeight: "900", color: theme.colors.text },
  subtitle: { color: theme.colors.subtext, fontWeight: "800" },
  note: { marginTop: 2, color: theme.colors.subtext, fontWeight: "700" },

  summaryRow: { flexDirection: "row", gap: 8, marginTop: 6, flexWrap: "wrap" },
  badge: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.chipBg,
  },
  badgeText: { fontSize: 12, color: theme.colors.text, fontWeight: "900" },

  actionsCol: { gap: 10, marginTop: 8 },

  exerciseCard: {
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.xl,
    padding: 14,
    gap: 10,
  },
  exerciseTitle: { color: theme.colors.text, fontWeight: "900", fontSize: 16 },

  setLine: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  setLeft: { color: theme.colors.subtext, fontWeight: "900" },
  setRight: { color: theme.colors.text, fontWeight: "900" },

  emptyCard: {
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.xl,
    padding: 14,
  },

  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 16, gap: 8 },
  muted: { color: theme.colors.subtext, fontWeight: "800" },
  errorTitle: { fontSize: 18, fontWeight: "900", color: theme.colors.text },

  retryBtn: {
    marginTop: 12,
    borderRadius: theme.radius.lg,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.card,
  },
  retryText: { fontWeight: "900", color: theme.colors.text },

  // ✅ как у тебя в ExercisesScreen PickerModal
  pBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
  },
  pCard: {
    width: "100%",
    maxWidth: 520,
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 14,
    maxHeight: "85%",
  },

  modalTitle: { fontSize: 18, fontWeight: "900", color: theme.colors.text, marginBottom: 10 },
  modalLabel: { marginTop: 8, marginBottom: 6, color: theme.colors.subtext, fontWeight: "800" },
  input: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.lg,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: theme.colors.bg,
    color: theme.colors.text,
    fontWeight: "800",
  },
  textarea: { minHeight: 80, textAlignVertical: "top" },
  modalRow: { flexDirection: "row", gap: 8, marginTop: 12, justifyContent: "flex-end" },
  modalBtn: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  modalBtnGhost: { borderColor: theme.colors.border, backgroundColor: theme.colors.bg },
  modalBtnText: { fontWeight: "900", color: theme.colors.text },
});
