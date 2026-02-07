// src/screens/TemplateDetailsScreen.tsx
import React from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import firestore from "@react-native-firebase/firestore";

import { RootStackParamList } from "../navigation/types";
import { useAuth } from "../context/AuthContext";

import TemplatesRepo from "../repositories/TemplatesRepository";
import ExercisesRepo from "../repositories/ExercisesRepository";
import type { Exercise } from "../models/Exercise";
import { Screen } from "../components/Screen";
import type { Template } from "../models/Template";
import type { Set as WorkoutSet } from "../models/Set";

type Props = NativeStackScreenProps<RootStackParamList, "TemplateDetails">;

export default function TemplateDetailsScreen({ route, navigation }: Props) {
  const { templateId } = route.params;

  const { user } = useAuth();
  const uid = user?.uid ?? "";

  const templatesRepo = React.useMemo(
    () => new TemplatesRepo.FirestoreTemplatesRepository(),
    []
  );
  const exercisesRepo = React.useMemo(
    () => new ExercisesRepo.FirestoreExercisesRepository(),
    []
  );

  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [template, setTemplate] = React.useState<Template | null>(null);

  // ---- meta edit modal
  const [editVisible, setEditVisible] = React.useState(false);
  const [titleDraft, setTitleDraft] = React.useState("");
  const [noteDraft, setNoteDraft] = React.useState("");
  const [savingMeta, setSavingMeta] = React.useState(false);

  // ---- exercises picker modal
  const [pickerVisible, setPickerVisible] = React.useState(false);
  const [exercises, setExercises] = React.useState<Exercise[]>([]);
  const [exLoading, setExLoading] = React.useState(false);

  const titleIsValid = titleDraft.trim().length > 0;
  const titleOf = (e: any) => e?.title ?? e?.name ?? "Упражнение";

  // ✅ cache-first загрузка (и гарантированный setLoading(false))
  const loadOnce = React.useCallback(async () => {
    if (!uid) {
      setTemplate(null);
      setError("Нужно войти в аккаунт");
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const t = await templatesRepo.getById(uid, templateId);

      setTemplate(t);
      if (!t) setError("Шаблон не найден");
    } catch (e: any) {
      console.log("TemplateDetails load error:", e);
      setTemplate(null);
      setError("Не удалось загрузить шаблон");
    } finally {
      setLoading(false);
    }
  }, [uid, templateId, templatesRepo]);

  // ✅ Подписка на документ (без зависаний)
  React.useEffect(() => {
    let unsub: null | (() => void) = null;
    let alive = true;

    (async () => {
      await loadOnce();
      if (!uid || !alive) return;

      unsub = firestore()
        .collection("users")
        .doc(uid)
        .collection("templates")
        .doc(templateId)
        .onSnapshot(
          (snap) => {
            if (!alive) return;

            if (!snap.exists) {
              setTemplate(null);
              setError("Шаблон не найден");
              setLoading(false);
              return;
            }

            const data = snap.data() || {};
            setTemplate({
              id: snap.id,
              title: String(data.title ?? ""),
              note: String(data.note ?? ""),
              exerciseIds: Array.isArray(data.exerciseIds) ? data.exerciseIds : [],
              sets: Array.isArray(data.sets) ? data.sets : [],
            } as any);

            setError(null);
            setLoading(false);
          },
          (err) => {
            console.log("TemplateDetails onSnapshot error:", err);
            if (!alive) return;
            // ✅ Не зависаем на loading, даже если подписка упала
            setError("Ошибка подписки на шаблон (офлайн?)");
            setLoading(false);
          }
        );
    })();

    return () => {
      alive = false;
      unsub?.();
    };
  }, [uid, templateId, loadOnce]);

  // draft init for modal
  React.useEffect(() => {
    if (!template) return;
    if (!editVisible) {
      setTitleDraft(template.title ?? "");
      setNoteDraft(template.note ?? "");
    }
  }, [template?.id, template?.title, template?.note, editVisible]);

  const selectedIdsSet = React.useMemo(
    () => new Set(template?.exerciseIds ?? []),
    [template?.exerciseIds]
  );

  const selectedExercises = React.useMemo(() => {
    if (!template) return [];
    if (exercises.length === 0) {
      return (template.exerciseIds ?? []).map((id) => ({ id, title: id } as any));
    }
    return exercises.filter((e: any) => selectedIdsSet.has(e.id));
  }, [template, exercises, selectedIdsSet]);

  const loadExercises = React.useCallback(async () => {
    if (!uid) return;
    try {
      setExLoading(true);
      const items = await exercisesRepo.list(uid);
      setExercises(items);
    } catch (e) {
      console.log("TemplateDetails loadExercises error:", e);
    } finally {
      setExLoading(false);
    }
  }, [uid, exercisesRepo]);

  const openPicker = async () => {
    setPickerVisible(true);
    if (exercises.length === 0) await loadExercises();
  };

  const openEdit = () => {
    if (!template) return;
    setTitleDraft(template.title ?? "");
    setNoteDraft(template.note ?? "");
    setEditVisible(true);
  };

  const closeEdit = () => {
    setEditVisible(false);
    if (template) {
      setTitleDraft(template.title ?? "");
      setNoteDraft(template.note ?? "");
    }
  };

  const saveEdit = async () => {
    if (!uid || !template) return;

    const title = titleDraft.trim();
    if (!title) {
      Alert.alert("Ошибка", "Название шаблона не может быть пустым");
      return;
    }

    const sameTitle = title === (template.title ?? "");
    const sameNote = (noteDraft ?? "") === (template.note ?? "");
    if (sameTitle && sameNote) {
      setEditVisible(false);
      return;
    }

    try {
      setSavingMeta(true);
      await templatesRepo.updateMeta(uid, template.id, {
        title: title,
        note: (noteDraft ?? "").trim(),
      });
      setEditVisible(false);
    } catch (e) {
      console.log("TemplateDetails updateMeta error:", e);
      Alert.alert("Ошибка", "Не удалось сохранить изменения");
    } finally {
      setSavingMeta(false);
    }
  };

  const onDeleteTemplate = () => {
    if (!uid || !template) return;

    Alert.alert("Удалить шаблон?", "Действие нельзя отменить.", [
      { text: "Отмена", style: "cancel" },
      {
        text: "Удалить",
        style: "destructive",
        onPress: async () => {
          try {
            await templatesRepo.delete(uid, template.id);
            navigation.goBack();
          } catch (e) {
            console.log("TemplateDetails delete error:", e);
            Alert.alert("Ошибка", "Не удалось удалить шаблон");
          }
        },
      },
    ]);
  };

  // ✅ Запуск тренировки из шаблона
  const onStartWorkout = () => {
    if (!template) return;
    navigation.navigate("StartWorkoutFromTemplate" as any, { templateId });
  };

  const updateStructure = async (nextExerciseIds: string[], nextSets: WorkoutSet[]) => {
    if (!uid || !template) return;

    try {
      await templatesRepo.updateStructure(uid, template.id, {
        exerciseIds: nextExerciseIds,
        sets: nextSets,
      });
    } catch (e) {
      console.log("TemplateDetails updateStructure error:", e);
      Alert.alert("Ошибка", "Не удалось обновить структуру шаблона");
    }
  };

  const onRemoveExercise = (exerciseId: string, exerciseTitle: string) => {
    if (!template) return;

    Alert.alert(
      "Удалить упражнение?",
      `Удалим "${exerciseTitle}" из шаблона и все его сеты.`,
      [
        { text: "Отмена", style: "cancel" },
        {
          text: "Удалить",
          style: "destructive",
          onPress: async () => {
            const nextIds = (template.exerciseIds ?? []).filter((id) => id !== exerciseId);
            const nextSets = (template.sets ?? []).filter((s: any) => s.exerciseId !== exerciseId);
            await updateStructure(nextIds, nextSets);
          },
        },
      ]
    );
  };

  const onPickExercise = async (exerciseId: string) => {
    if (!template) return;

    if ((template.exerciseIds ?? []).includes(exerciseId)) {
      setPickerVisible(false);
      return;
    }

    const nextIds = [...(template.exerciseIds ?? []), exerciseId];
    const nextSets = Array.isArray(template.sets) ? template.sets : [];
    await updateStructure(nextIds, nextSets);

    setPickerVisible(false);
  };

  // ---- states
  if (loading) {
    return (
      <Screen>
        <View style={styles.center}>
          <ActivityIndicator size="large" />
          <Text style={styles.muted}>Загрузка…</Text>
        </View>
      </Screen>
    );
  }

  if (!template) {
    return (
      <Screen>
        <View style={styles.center}>
          <Text style={styles.errorTitle}>Шаблон не найден</Text>
          <Text style={styles.muted}>{error ?? "Нет данных"}</Text>

          <Pressable
            style={[styles.actionBtn, styles.secondary, { marginTop: 14 }]}
            onPress={loadOnce}
          >
            <Text style={[styles.actionText, styles.secondaryText]}>Обновить</Text>
          </Pressable>
        </View>
      </Screen>
    );
  }

  const setsCount = template.sets?.length ?? 0;
  const exercisesCount = template.exerciseIds?.length ?? 0;

  return (
    <Screen>
      <Text style={styles.title}>{template.title}</Text>
      {template.note ? <Text style={styles.note}>{template.note}</Text> : null}

      <View style={styles.summaryRow}>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>Упражнений: {exercisesCount}</Text>
        </View>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>Сетов: {setsCount}</Text>
        </View>
      </View>

      <View style={{ marginTop: 16 }}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Упражнения</Text>

          <Pressable style={[styles.smallBtn, styles.secondary]} onPress={openPicker}>
            <Text style={[styles.actionText, styles.secondaryText]}>+ Добавить</Text>
          </Pressable>
        </View>

        {exercisesCount === 0 ? (
          <Text style={styles.muted}>Пока нет упражнений. Нажми “+ Добавить”.</Text>
        ) : (
          <View style={{ marginTop: 10, gap: 8 }}>
            {selectedExercises.map((e: any) => {
              const setsForExercise =
                (template.sets ?? []).filter((s: any) => s.exerciseId === e.id).length;

              return (
                <Pressable
                  key={e.id}
                  style={styles.exerciseCard}
                  onLongPress={() => onRemoveExercise(e.id, titleOf(e))}
                >
                  <Text style={styles.exerciseTitle}>{titleOf(e)}</Text>
                  <Text style={styles.muted}>Сетов в шаблоне: {setsForExercise}</Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      <View style={styles.actions}>
        <Pressable style={[styles.actionBtn, styles.primary]} onPress={onStartWorkout}>
          <Text style={[styles.actionText, styles.primaryText]}>Запустить тренировку</Text>
        </Pressable>

        <Pressable style={[styles.actionBtn, styles.secondary]} onPress={openEdit}>
          <Text style={[styles.actionText, styles.secondaryText]}>Редактировать</Text>
        </Pressable>

        <Pressable style={[styles.actionBtn, styles.danger]} onPress={onDeleteTemplate}>
          <Text style={[styles.actionText, styles.dangerText]}>Удалить</Text>
        </Pressable>
      </View>

      {/* --- modal: edit meta --- */}
      <Modal visible={editVisible} transparent animationType="fade" onRequestClose={closeEdit}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Редактировать шаблон</Text>

            <Text style={styles.modalLabel}>Название</Text>
            <TextInput
              value={titleDraft}
              onChangeText={setTitleDraft}
              style={styles.input}
              placeholder="Название"
              autoFocus
              returnKeyType="done"
              editable={!savingMeta}
              onSubmitEditing={saveEdit}
            />

            <Text style={styles.modalLabel}>Заметка</Text>
            <TextInput
              value={noteDraft}
              onChangeText={setNoteDraft}
              style={[styles.input, styles.textarea]}
              placeholder="Заметка (необязательно)"
              multiline
              editable={!savingMeta}
            />

            <View style={styles.modalRow}>
              <Pressable style={styles.modalBtn} onPress={closeEdit} disabled={savingMeta}>
                <Text style={styles.modalBtnText}>Отмена</Text>
              </Pressable>

              <Pressable
                style={[
                  styles.modalBtn,
                  styles.modalPrimary,
                  (!titleIsValid || savingMeta) && styles.modalDisabled,
                ]}
                onPress={saveEdit}
                disabled={!titleIsValid || savingMeta}
              >
                <Text style={[styles.modalBtnText, styles.modalPrimaryText]}>
                  {savingMeta ? "Сохранение…" : "Сохранить"}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* --- modal: pick exercise --- */}
      <Modal
        visible={pickerVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setPickerVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Выбери упражнение</Text>

            {exLoading ? (
              <View style={styles.center}>
                <ActivityIndicator />
                <Text style={styles.muted}>Загрузка…</Text>
              </View>
            ) : (
              <FlatList
                data={exercises as any[]}
                keyExtractor={(item: any) => item.id}
                ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
                renderItem={({ item }: any) => {
                  const isSelected = selectedIdsSet.has(item.id);
                  return (
                    <Pressable
                      style={[styles.pickCard, isSelected && styles.pickCardSelected]}
                      onPress={() => onPickExercise(item.id)}
                    >
                      <Text style={styles.exerciseTitle}>{titleOf(item)}</Text>
                      {isSelected ? <Text style={styles.muted}>Уже добавлено</Text> : null}
                    </Pressable>
                  );
                }}
                ListEmptyComponent={<Text style={styles.muted}>Справочник упражнений пуст.</Text>}
                contentContainerStyle={{ paddingBottom: 8 }}
              />
            )}

            <View style={styles.modalRow}>
              <Pressable style={styles.modalBtn} onPress={() => setPickerVisible(false)}>
                <Text style={styles.modalBtnText}>Закрыть</Text>
              </Pressable>

              <Pressable style={styles.modalBtn} onPress={loadExercises}>
                <Text style={styles.modalBtnText}>Обновить</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 22, fontWeight: "800" },
  note: { marginTop: 8, color: "#333" },

  summaryRow: { flexDirection: "row", gap: 8, marginTop: 12, flexWrap: "wrap" },
  badge: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#eee",
    backgroundColor: "#fafafa",
  },
  badgeText: { fontSize: 12, color: "#333" },

  errorText: { marginTop: 10, color: "#b00020" },

  actions: { marginTop: 16, gap: 10 },

  actionBtn: {
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
    borderWidth: 1,
  },
  actionText: { fontWeight: "800" },

  primary: { backgroundColor: "#111", borderColor: "#111" },
  primaryText: { color: "white" },

  secondary: { backgroundColor: "white", borderColor: "#e6e6e6" },
  secondaryText: { color: "#111" },

  danger: { backgroundColor: "#fff5f5", borderColor: "#f1b3b3" },
  dangerText: { color: "#b00020" },

  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8, padding: 16 },
  muted: { color: "#666" },
  errorTitle: { fontSize: 18, fontWeight: "800" },

  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
  },
  sectionTitle: { fontSize: 16, fontWeight: "800" },

  smallBtn: {
    borderRadius: 14,
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: "center",
    borderWidth: 1,
  },

  exerciseCard: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#eee",
    backgroundColor: "white",
  },
  exerciseTitle: { fontWeight: "800" },

  // modal
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
  },
  modalCard: {
    width: "100%",
    maxHeight: "85%",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#eee",
    backgroundColor: "white",
    padding: 14,
  },
  modalTitle: { fontSize: 18, fontWeight: "800", marginBottom: 10 },
  modalLabel: { marginTop: 8, marginBottom: 6, color: "#444", fontWeight: "700" },

  input: {
    borderWidth: 1,
    borderColor: "#e6e6e6",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: "#fff",
  },
  textarea: { minHeight: 80, textAlignVertical: "top" },

  modalRow: { flexDirection: "row", gap: 8, marginTop: 12, justifyContent: "flex-end" },
  modalBtn: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e6e6e6",
    backgroundColor: "white",
  },
  modalBtnText: { fontWeight: "800" },
  modalPrimary: { backgroundColor: "#111", borderColor: "#111" },
  modalPrimaryText: { color: "white" },
  modalDisabled: { opacity: 0.6 },

  pickCard: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e6e6e6",
    backgroundColor: "white",
  },
  pickCardSelected: { borderColor: "#111" },
});
