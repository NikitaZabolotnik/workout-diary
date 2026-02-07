// src/screens/StartWorkoutScreen.tsx
import React from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { MaterialCommunityIcons } from "@expo/vector-icons";

import { RootStackParamList } from "../navigation/types";
import { useAuth } from "../context/AuthContext";

import WorkoutsRepo from "../repositories/WorkoutsRepository";
import ExercisesRepo from "../repositories/ExercisesRepository";

import ExercisePickerModal from "../components/templates/ExercisePickerModal";
import type { Set as WorkoutSet } from "../models/Set";
import { theme } from "../theme/theme";
import { Screen } from "../components/Screen";

import AddSetButton from "../components/AddSetButton";
import CancelWorkoutButton from "../components/CancelWorkoutButton";
import FinishWorkoutButton from "../components/FinishWorkoutButton";
import PrimaryGradientButton from "../components/PrimaryGradientButton";
import EditWorkoutButton from "../components/EditWorkoutButton";
import DeleteExerciseButton from "../components/DeleteExerciseButton";
import SaveButton from "../components/SaveButton";

type Props = NativeStackScreenProps<RootStackParamList, "StartWorkout">;

type LocalSet = WorkoutSet & { done?: boolean };

function makeId(prefix = "s") {
  return `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function onlyDigitsAndDot(s: string) {
  return s.replace(/[^0-9.]/g, "");
}
function clampInt(s: string) {
  return s.replace(/[^0-9]/g, "");
}

function formatMMSS(totalSeconds: number) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  const mm = String(m).padStart(1, "0");
  const ss = String(s).padStart(2, "0");
  return `${mm}:${ss}`;
}

async function withTimeout<T>(p: Promise<T>, ms: number, label = "timeout"): Promise<T> {
  let t: any;
  const timeout = new Promise<never>((_, reject) => {
    t = setTimeout(() => reject(new Error(label)), ms);
  });
  try {
    return await Promise.race([p, timeout]);
  } finally {
    clearTimeout(t);
  }
}

export default function StartWorkoutScreen({ navigation }: Props) {
  const { user } = useAuth();
  const uid = user?.uid ?? "";

  const workoutsRepo = React.useMemo(
    () => new WorkoutsRepo.FirestoreWorkoutsRepository(),
    []
  );
  const exercisesRepo = React.useMemo(
    () => new ExercisesRepo.FirestoreExercisesRepository(),
    []
  );

  const [loadingExercises, setLoadingExercises] = React.useState(false);
  const [finishing, setFinishing] = React.useState(false);

  const [flashInvalid, setFlashInvalid] = React.useState<Record<string, boolean>>(
    {}
  );

  const [allExercises, setAllExercises] = React.useState<any[]>([]);
  const [exerciseNameById, setExerciseNameById] = React.useState<
    Record<string, string>
  >({});

  const [pickerOpen, setPickerOpen] = React.useState(false);

  const [title, setTitle] = React.useState("Новая тренировка");
  const [note, setNote] = React.useState("");

  const [editVisible, setEditVisible] = React.useState(false);
  const [titleDraft, setTitleDraft] = React.useState(title);
  const [noteDraft, setNoteDraft] = React.useState(note);

  const [exerciseIds, setExerciseIds] = React.useState<string[]>([]);
  const [prevByExerciseId, setPrevByExerciseId] = React.useState<
    Record<string, string>
  >({});
  const [setsByExercise, setSetsByExercise] = React.useState<
    Record<string, LocalSet[]>
  >({});

  const draftIdRef = React.useRef<string | null>(null);
  const finishedRef = React.useRef(false);

  const startedAtRef = React.useRef<number>(Date.now());
  const [elapsedSec, setElapsedSec] = React.useState(0);

  React.useEffect(() => {
    if (!uid) return;

    setLoadingExercises(true);

    const unsub = exercisesRepo.subscribe(
      uid,
      (list) => {
        setAllExercises(list as any[]);
        const map: Record<string, string> = {};
        for (const ex of list as any[]) map[ex.id] = ex.name ?? ex.title ?? ex.id;
        setExerciseNameById(map);
        setLoadingExercises(false);
      },
      (e) => {
        console.log("Exercises subscribe error:", e);
        setLoadingExercises(false);
      }
    );

    return () => unsub?.();
  }, [uid, exercisesRepo]);

  React.useEffect(() => {
    startedAtRef.current = Date.now();
    setElapsedSec(0);

    const id = setInterval(() => {
      const diff = Math.max(
        0,
        Math.floor((Date.now() - startedAtRef.current) / 1000)
      );
      setElapsedSec(diff);
    }, 1000);

    return () => clearInterval(id);
  }, []);

  const timerText = formatMMSS(elapsedSec);
  const today = new Date().toLocaleDateString("ru-RU");

  const openPicker = () => setPickerOpen(true);

  const openEdit = () => {
    setTitleDraft(title);
    setNoteDraft(note);
    setEditVisible(true);
  };

  const saveEdit = () => {
    const t = titleDraft.trim();
    if (!t) {
      Alert.alert("Ошибка", "Название не может быть пустым");
      return;
    }
    setTitle(t);
    setNote(noteDraft.trim());
    setEditVisible(false);
  };

  /**
   * ✅ ВАЖНО:
   * - создаём черновик так, чтобы он НЕ мог зависнуть навсегда
   * - create() теперь возвращает id мгновенно (см. правку репозитория ниже)
   */
  const createDraftIfNeeded = React.useCallback(async () => {
    if (!uid) return null;
    if (draftIdRef.current) return draftIdRef.current;

    try {
      const draftId = await workoutsRepo.create(uid, {
        title: title.trim() || "Тренировка",
        note: note.trim(),
        date: Date.now(),
        sets: [],
        exerciseIds: [],
        status: "draft",
      });

      draftIdRef.current = draftId;
      return draftId;
    } catch (e) {
      console.log("Create draft error:", e);
      return null;
    }
  }, [uid, workoutsRepo, title, note]);

  // ✅ создаём черновик на входе (в фоне)
  React.useEffect(() => {
    if (!uid) return;
    createDraftIfNeeded();
  }, [uid, createDraftIfNeeded]);

  // ✅ удаляем черновик при уходе, если не завершили
  React.useEffect(() => {
    return () => {
      (async () => {
        try {
          const draftId = draftIdRef.current;
          if (!uid) return;
          if (!draftId) return;
          if (finishedRef.current) return;

          // delete может зависнуть офлайн — нам не критично ждать
          await withTimeout(workoutsRepo.delete(uid, draftId), 1500, "deleteDraft timeout");
        } catch {}
      })();
    };
  }, [uid, workoutsRepo]);

  const ensurePrevForExercise = React.useCallback(
    async (exerciseId: string) => {
      if (!uid) return;
      if (prevByExerciseId[exerciseId] != null) return;

      try {
        const workouts = await workoutsRepo.list(uid);
        let best:
          | { date: number; createdAt: number; weight: number; reps: number }
          | null = null;

        for (const w of workouts) {
          const wDate = typeof w.date === "number" ? w.date : 0;
          for (const s of w.sets ?? []) {
            if (s.exerciseId !== exerciseId) continue;
            const sCreatedAt = typeof (s as any).createdAt === "number" ? (s as any).createdAt : 0;

            const cand = {
              date: wDate,
              createdAt: sCreatedAt,
              weight: Number((s as any).weight ?? 0),
              reps: Number((s as any).reps ?? 0),
            };

            if (!best) best = cand;
            else {
              const bestKey = best.date * 1000000000 + best.createdAt;
              const candKey = cand.date * 1000000000 + cand.createdAt;
              if (candKey > bestKey) best = cand;
            }
          }
        }

        setPrevByExerciseId((prev) => ({
          ...prev,
          [exerciseId]: best && best.reps > 0 ? `${best.weight}×${best.reps}` : "—",
        }));
      } catch {
        setPrevByExerciseId((prev) => ({ ...prev, [exerciseId]: "—" }));
      }
    },
    [uid, workoutsRepo, prevByExerciseId]
  );

  const onPickExercise = async (ex: any) => {
    const id = ex.id;
    setPickerOpen(false);

    createDraftIfNeeded();

    setExerciseIds((prev) => (prev.includes(id) ? prev : [...prev, id]));

    setSetsByExercise((prev) => {
      if (prev[id]?.length) return prev;
      return {
        ...prev,
        [id]: [
          {
            id: makeId(),
            exerciseId: id,
            reps: 0,
            weight: 0,
            createdAt: Date.now(),
            done: false,
          } as any,
        ],
      };
    });

    ensurePrevForExercise(id);
  };

  const removeExerciseFromWorkout = (exerciseId: string, name: string) => {
    Alert.alert("Убрать упражнение?", `Убрать «${name}» из этой тренировки?`, [
      { text: "Отмена", style: "cancel" },
      {
        text: "Убрать",
        style: "destructive",
        onPress: () => {
          setExerciseIds((prev) => prev.filter((id) => id !== exerciseId));
          setSetsByExercise((prev) => {
            const copy = { ...prev };
            delete copy[exerciseId];
            return copy;
          });
        },
      },
    ]);
  };

  const addSet = (exerciseId: string) => {
    setSetsByExercise((prev) => {
      const current = prev[exerciseId] ?? [];
      return {
        ...prev,
        [exerciseId]: [
          ...current,
          {
            id: makeId(),
            exerciseId,
            reps: 0,
            weight: 0,
            createdAt: Date.now(),
            done: false,
          } as any,
        ],
      };
    });
  };

  const toggleDone = (exerciseId: string, setId: string) => {
    setSetsByExercise((prev) => {
      const current = prev[exerciseId] ?? [];
      return {
        ...prev,
        [exerciseId]: current.map((s) => {
          if (s.id !== setId) return s;
          const canCheck = Number((s as any).weight ?? 0) > 0 && Number((s as any).reps ?? 0) > 0;
          if (!canCheck) return { ...s, done: false };
          return { ...s, done: !s.done };
        }),
      };
    });
  };

  const onPressCheck = (exerciseId: string, setId: string) => {
    const s = (setsByExercise[exerciseId] ?? []).find((x) => x.id === setId);
    if (!s) return;

    const valid = Number((s as any).weight ?? 0) > 0 && Number((s as any).reps ?? 0) > 0;

    if (!valid) {
      const key = `${exerciseId}:${setId}`;
      setFlashInvalid((prev) => ({ ...prev, [key]: true }));
      setTimeout(() => {
        setFlashInvalid((prev) => {
          const copy = { ...prev };
          delete copy[key];
          return copy;
        });
      }, 700);
      return;
    }

    toggleDone(exerciseId, setId);
  };

  const setWeight = (exerciseId: string, setId: string, text: string) => {
    const cleaned = onlyDigitsAndDot(text);
    const value = Number(cleaned || 0);

    setSetsByExercise((prev) => {
      const current = prev[exerciseId] ?? [];
      return {
        ...prev,
        [exerciseId]: current.map((s) => {
          if (s.id !== setId) return s;
          const next = { ...s, weight: value } as any;
          if (Number(next.weight ?? 0) <= 0 || Number(next.reps ?? 0) <= 0) next.done = false;
          return next;
        }),
      };
    });
  };

  const setReps = (exerciseId: string, setId: string, text: string) => {
    const cleaned = clampInt(text);
    const value = Number(cleaned || 0);

    setSetsByExercise((prev) => {
      const current = prev[exerciseId] ?? [];
      return {
        ...prev,
        [exerciseId]: current.map((s) => {
          if (s.id !== setId) return s;
          const next = { ...s, reps: value } as any;
          if (Number(next.weight ?? 0) <= 0 || Number(next.reps ?? 0) <= 0) next.done = false;
          return next;
        }),
      };
    });
  };

  const flattenSets = React.useMemo(() => {
    const all: LocalSet[] = [];
    for (const exId of exerciseIds) all.push(...(setsByExercise[exId] ?? []));
    all.sort((a, b) => Number((a as any).createdAt ?? 0) - Number((b as any).createdAt ?? 0));
    return all;
  }, [exerciseIds, setsByExercise]);

  /**
   * ✅ Оптимистичное завершение:
   * - получаем workoutId
   * - МГНОВЕННО replace на WorkoutDetails (передаём initialWorkout с сетами)
   * - finishDraft делаем в фоне (с таймаутом), чтобы UI никогда не зависал
   */
  const finishOptimistic = async (opts?: { allowEmpty?: boolean }) => {
    if (!uid) {
      Alert.alert("Ошибка", "Нужно войти в аккаунт");
      return;
    }
    if (finishing) return;

    setFinishing(true);

    try {
      const isEmpty = exerciseIds.length === 0;

      if (isEmpty && !opts?.allowEmpty) {
        return;
      }

      // setsToSave
      let setsToSave: WorkoutSet[] = [];

      if (!isEmpty) {
        const doneSets: WorkoutSet[] = flattenSets
          .filter((s) => !!s.done)
          .filter((s) => Number((s as any).weight ?? 0) > 0 && Number((s as any).reps ?? 0) > 0)
          .map(({ done, ...rest }) => rest as any);

        const filledSets: WorkoutSet[] = flattenSets
          .filter((s) => Number((s as any).weight ?? 0) > 0 && Number((s as any).reps ?? 0) > 0)
          .map(({ done, ...rest }) => rest as any);

        setsToSave = doneSets.length > 0 ? doneSets : filledSets;

        if (setsToSave.length === 0) {
          Alert.alert(
            "Нет заполненных сетов",
            "Заполни кг и повторы хотя бы в одном сете (или отметь галочкой)."
          );
          return;
        }
      }

      // 1) гарантируем workoutId
      const workoutId = (await createDraftIfNeeded()) ?? draftIdRef.current;

      if (!workoutId) {
        Alert.alert("Ошибка", "Не удалось создать тренировку (попробуй ещё раз).");
        return;
      }

      draftIdRef.current = workoutId;

      // ✅ 2) готовим optimistic workout для деталей
      const initialWorkout = {
        id: workoutId,
        title: title.trim() || "Тренировка",
        note: note.trim(),
        date: Date.now(),
        sets: setsToSave,
        exerciseIds: isEmpty ? [] : exerciseIds,
        status: "done",
      };

      // 3) ставим флаг ДО навигации, чтобы cleanup не удалил черновик
      finishedRef.current = true;

      // ✅ 4) навигация СРАЗУ + передаём initialWorkout
      navigation.replace("WorkoutDetails", { workoutId, initialWorkout } as any);

      // 5) finishDraft в фоне (не await)
      (async () => {
        try {
          await withTimeout(
            workoutsRepo.finishDraft(uid, workoutId, {
              title: title.trim() || "Тренировка",
              note: note.trim(),
              date: Date.now(),
              sets: setsToSave,
              exerciseIds: isEmpty ? [] : exerciseIds,
            }),
            2500,
            "finishDraft timeout"
          );
        } catch (e) {
          console.log("finishDraft (background) error:", e);
          // UI уже ушёл на детали — Firestore добьёт синк позже
        }
      })();
    } finally {
      setFinishing(false);
    }
  };

  const confirmFinish = () => {
    if (exerciseIds.length === 0) {
      Alert.alert(
        "Пустая тренировка",
        "В тренировке нет упражнений. Что сделать?",
        [
          { text: "Отмена", style: "cancel" },
          { text: "Закрыть без сохранения", style: "destructive", onPress: () => navigation.goBack() },
          { text: "Сохранить пустую", style: "default", onPress: () => finishOptimistic({ allowEmpty: true }) },
        ]
      );
      return;
    }

    Alert.alert("Завершить тренировку?", "Сохраним результаты в историю.", [
      { text: "Отмена", style: "cancel" },
      { text: "Конец", style: "default", onPress: () => finishOptimistic() },
    ]);
  };

  const confirmCancel = () => {
    Alert.alert("Отменить тренировку?", "Данные не будут сохранены.", [
      { text: "Нет", style: "cancel" },
      {
        text: "Отменить",
        style: "destructive",
        onPress: async () => {
          try {
            const draftId = draftIdRef.current;

            if (uid && draftId) {
              await withTimeout(workoutsRepo.delete(uid, draftId), 1500, "cancelDelete timeout");
              draftIdRef.current = null;
            }
          } catch (e) {
            console.log("Cancel delete error:", e);
          } finally {
            navigation.goBack();
          }
        },
      },
    ]);
  };

  if (!uid) {
    return (
      <Screen>
        <View style={styles.center}>
          <Text style={styles.muted}>Нужно войти в аккаунт</Text>
        </View>
      </Screen>
    );
  }

  return (
    <Screen style={{ paddingHorizontal: 0 }}>
      <View style={styles.container}>
        <View style={styles.header}>
          <View style={styles.timerWrap}>
            <MaterialCommunityIcons
              name="timer-outline"
              size={24}
              color={theme.colors.subtext}
            />
            <Text style={styles.timerTop}>{timerText}</Text>

            {loadingExercises ? (
              <View style={{ marginLeft: 10 }}>
                <ActivityIndicator />
              </View>
            ) : null}
          </View>

          <FinishWorkoutButton onPress={confirmFinish} disabled={finishing} loading={finishing} />
        </View>

        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.titleRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.h1} numberOfLines={2}>
                {title}
              </Text>
              <Text style={styles.h2}>{today}</Text>
              {note ? <Text style={styles.note}>{note}</Text> : null}
            </View>

            <EditWorkoutButton onPress={openEdit} />
          </View>

          {exerciseIds.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.muted}>
                Пока нет упражнений. Нажми “Добавить упражнения”.
              </Text>
            </View>
          ) : (
            exerciseIds.map((exId) => {
              const name = exerciseNameById[exId] ?? exId;
              const sets = setsByExercise[exId] ?? [];
              const prevText = prevByExerciseId[exId] ?? "—";

              return (
                <View key={exId} style={styles.block}>
                  <View style={styles.blockTop}>
                    <Text style={styles.exerciseTitle}>{name}</Text>

                    <DeleteExerciseButton
                      onPress={() => removeExerciseFromWorkout(exId, name)}
                    />
                  </View>

                  <View style={styles.tableHeader}>
                    <View style={[styles.hCell, styles.hSet, styles.cellMr]}>
                      <Text style={styles.thCenter}>Сет</Text>
                    </View>

                    <View style={[styles.hCell, styles.hPrev, styles.cellMr]}>
                      <Text style={styles.thCenter}>Предыдущ.</Text>
                    </View>

                    <View style={[styles.hCell, styles.hKg, styles.cellMr]}>
                      <Text style={styles.thCenter}>кг</Text>
                    </View>

                    <View style={[styles.hCell, styles.hReps, styles.cellMr]}>
                      <Text style={styles.thCenter}>Повт.</Text>
                    </View>

                    <View style={[styles.hCell, styles.hDone, styles.cellMr0]}>
                      <MaterialCommunityIcons
                        name="check-bold"
                        size={14}
                        color={theme.colors.subtext}
                      />
                    </View>
                  </View>

                  <View style={{ gap: 10 }}>
                    {sets.map((s, idx) => {
                      const done = !!s.done;

                      return (
                        <View
                          key={s.id}
                          style={[styles.setRow, done && styles.setRowDoneSoft]}
                        >
                          <View style={[styles.cell, styles.cSet, styles.cellMr]}>
                            <View style={styles.setNum}>
                              <Text style={styles.setNumText}>{idx + 1}</Text>
                            </View>
                          </View>

                          <View style={[styles.cell, styles.cPrev, styles.cellMr]}>
                            <View style={styles.prevCell}>
                              <Text style={styles.prevText} numberOfLines={1}>
                                {prevText}
                              </Text>
                            </View>
                          </View>

                          <View style={[styles.cell, styles.cKg, styles.cellMr]}>
                            <TextInput
                              value={(s as any).weight ? String((s as any).weight) : ""}
                              onChangeText={(t) => setWeight(exId, s.id, t)}
                              keyboardType="numeric"
                              placeholder="0"
                              placeholderTextColor={theme.colors.muted}
                              style={styles.baseInput}
                            />
                          </View>

                          <View style={[styles.cell, styles.cReps, styles.cellMr]}>
                            <TextInput
                              value={(s as any).reps ? String((s as any).reps) : ""}
                              onChangeText={(t) => setReps(exId, s.id, t)}
                              keyboardType="numeric"
                              placeholder="0"
                              placeholderTextColor={theme.colors.muted}
                              style={styles.baseInput}
                            />
                          </View>

                          <View style={[styles.cell, styles.cDone, styles.cellMr0]}>
                            <Pressable
                              onPress={() => onPressCheck(exId, s.id)}
                              style={[
                                styles.checkBtn,
                                s.done && styles.checkBtnDone,
                                flashInvalid?.[`${exId}:${s.id}`] && styles.checkBtnInvalid,
                              ]}
                              hitSlop={8}
                            >
                              <MaterialCommunityIcons
                                name="check-bold"
                                size={20}
                                color={
                                  flashInvalid?.[`${exId}:${s.id}`]
                                    ? "rgba(239,68,68,0.95)"
                                    : s.done
                                    ? "#ffffff"
                                    : "rgba(0,0,0,0.25)"
                                }
                              />
                            </Pressable>
                          </View>
                        </View>
                      );
                    })}
                  </View>

                  <AddSetButton onPress={() => addSet(exId)} />
                </View>
              );
            })
          )}

          <View style={{ marginTop: 6, gap: 10 }}>
            <PrimaryGradientButton onPress={openPicker} />
            <CancelWorkoutButton onPress={confirmCancel} />
          </View>
        </ScrollView>
      </View>

      <ExercisePickerModal
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        items={allExercises}
        selectedIds={exerciseIds}
        onPick={onPickExercise}
        uid={uid}
      />

      <Modal
        visible={editVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setEditVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Параметры тренировки</Text>

            <Text style={styles.modalLabel}>Название</Text>
            <TextInput
              value={titleDraft}
              onChangeText={setTitleDraft}
              style={styles.modalInput}
              placeholder="Название тренировки"
              autoFocus
              returnKeyType="done"
              onSubmitEditing={saveEdit}
            />

            <Text style={styles.modalLabel}>Заметка</Text>
            <TextInput
              value={noteDraft}
              onChangeText={setNoteDraft}
              style={[styles.modalInput, styles.modalTextarea]}
              placeholder="Заметка (необязательно)"
              multiline
            />

            <View style={styles.modalRow}>
              <Pressable style={styles.modalBtn} onPress={() => setEditVisible(false)}>
                <Text style={styles.modalBtnText}>Отмена</Text>
              </Pressable>

              <SaveButton
                  onPress={saveEdit}
                />

            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const COL = {
  SET: 36,
  DONE: 36,
  PREV_FLEX: 1.5,
  KG_FLEX: 0.75,
  REPS_FLEX: 0.75,
};

const GAP = 10;
const CELL_H = 32;
const HEADER_H = 18;

const styles = StyleSheet.create({
  container: { flex: 1 },

  header: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.mutedBorder,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  timerWrap: { flexDirection: "row", alignItems: "center", gap: 6 },
  timerTop: { color: theme.colors.subtext, fontWeight: "900", fontSize: 16 },

  content: { padding: 14, paddingBottom: 24, gap: 14 },

  titleRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  h1: { fontSize: 28, fontWeight: "900", color: theme.colors.text },
  h2: { marginTop: 4, color: theme.colors.subtext, fontWeight: "800" },
  note: { marginTop: 8, color: theme.colors.subtext, fontWeight: "700" },

  block: {
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.xl,
    padding: 12,
  },

  blockTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  exerciseTitle: { fontSize: 16, fontWeight: "900", color: theme.colors.primary },

  cellMr: { marginRight: GAP },
  cellMr0: { marginRight: 0 },

  tableHeader: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 6,
  },
  thCenter: {
    color: theme.colors.subtext,
    fontSize: 12,
    fontWeight: "800",
    textAlign: "center",
  },

  hCell: { height: HEADER_H, justifyContent: "center", alignItems: "center" },
  hSet: { width: COL.SET },
  hPrev: { flex: COL.PREV_FLEX },
  hKg: { flex: COL.KG_FLEX },
  hReps: { flex: COL.REPS_FLEX },
  hDone: { width: COL.DONE },

  setRow: { flexDirection: "row", alignItems: "center" },
  setRowDoneSoft: {
    backgroundColor: "rgba(34,197,94,0.08)",
    borderRadius: theme.radius.lg,
  },

  cell: { height: CELL_H, justifyContent: "center", alignItems: "center" },
  cSet: { width: COL.SET },
  cPrev: { flex: COL.PREV_FLEX },
  cKg: { flex: COL.KG_FLEX },
  cReps: { flex: COL.REPS_FLEX },
  cDone: { width: COL.DONE },

  setNum: {
    width: COL.SET,
    height: CELL_H,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.chipBg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  setNumText: { color: theme.colors.text, fontWeight: "900" },

  prevCell: {
    width: "100%",
    height: CELL_H,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.bg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  prevText: { color: theme.colors.subtext, fontWeight: "900" },

  baseInput: {
    width: "100%",
    height: CELL_H,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.bg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: 10,
    paddingVertical: 0,
    color: theme.colors.text,
    fontWeight: "900",
    textAlign: "center",
    includeFontPadding: false,
    textAlignVertical: "center",
  },

  checkBtn: {
    width: COL.DONE,
    height: CELL_H,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.chipBg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  checkBtnDone: { backgroundColor: "#22c55e", borderColor: "#22c55e" },
  checkBtnInvalid: {
    backgroundColor: "rgba(239,68,68,0.14)",
    borderColor: "rgba(239,68,68,0.55)",
  },

  emptyBox: {
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.xl,
    padding: 12,
  },

  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
    gap: 10,
  },
  muted: { color: theme.colors.subtext, fontWeight: "700" },

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
  },
  modalCard: {
    width: "100%",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.card,
    padding: 14,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: theme.colors.text,
    marginBottom: 10,
  },
  modalLabel: {
    marginTop: 8,
    marginBottom: 6,
    color: theme.colors.subtext,
    fontWeight: "800",
  },
  modalInput: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.lg,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: theme.colors.bg,
    color: theme.colors.text,
    fontWeight: "800",
  },
  modalTextarea: { minHeight: 80, textAlignVertical: "top" },
  modalRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 12,
    justifyContent: "flex-end",
  },
  modalBtn: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.bg,
  },
  modalBtnText: { fontWeight: "900", color: theme.colors.text },
  modalPrimary: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  modalPrimaryText: { color: "white" },
});
