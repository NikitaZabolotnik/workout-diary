// src/screens/StartWorkoutFromTemplateScreen.tsx
import React from "react";
import {
  ActivityIndicator,
  Alert,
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

import TemplatesRepo from "../repositories/TemplatesRepository";
import WorkoutsRepo from "../repositories/WorkoutsRepository";
import ExercisesRepo from "../repositories/ExercisesRepository";

import type { Template } from "../models/Template";
import type { Set as WorkoutSet } from "../models/Set";

import { theme } from "../theme/theme";
import { Screen } from "../components/Screen";

import ExercisePickerModal from "../components/templates/ExercisePickerModal";
import AddSetButton from "../components/AddSetButton";
import CancelWorkoutButton from "../components/CancelWorkoutButton";
import FinishWorkoutButton from "../components/FinishWorkoutButton";
import PrimaryGradientButton from "../components/PrimaryGradientButton";
import DeleteExerciseButton from "../components/DeleteExerciseButton";

type Props = NativeStackScreenProps<RootStackParamList, "StartWorkoutFromTemplate">;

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

export default function StartWorkoutFromTemplateScreen({ route, navigation }: Props) {
  const { templateId } = route.params;

  const { user } = useAuth();
  const uid = user?.uid ?? "";

  const templatesRepo = React.useMemo(() => new TemplatesRepo.FirestoreTemplatesRepository(), []);
  const workoutsRepo = React.useMemo(() => new WorkoutsRepo.FirestoreWorkoutsRepository(), []);
  const exercisesRepo = React.useMemo(() => new ExercisesRepo.FirestoreExercisesRepository(), []);

  const [loadingTemplate, setLoadingTemplate] = React.useState(false);
  const [loadingExercises, setLoadingExercises] = React.useState(false);
  const [loadingPrev, setLoadingPrev] = React.useState(false);
  const [finishing, setFinishing] = React.useState(false);

  const [error, setError] = React.useState<string | null>(null);
  const [template, setTemplate] = React.useState<Template | null>(null);

  const [pickerOpen, setPickerOpen] = React.useState(false);
  const [allExercises, setAllExercises] = React.useState<any[]>([]);

  const [flashInvalid, setFlashInvalid] = React.useState<Record<string, boolean>>({});

  const [exerciseNameById, setExerciseNameById] = React.useState<Record<string, string>>({});

  const [exerciseIds, setExerciseIds] = React.useState<string[]>([]);
  const [prevByExerciseId, setPrevByExerciseId] = React.useState<Record<string, string>>({});
  const [setsByExercise, setSetsByExercise] = React.useState<Record<string, LocalSet[]>>({});

  const draftIdRef = React.useRef<string | null>(null);
  const finishedRef = React.useRef(false);

  const prevLoadedRef = React.useRef<Set<string>>(new Set());

  const startedAtRef = React.useRef<number>(Date.now());
  const [elapsedSec, setElapsedSec] = React.useState(0);

  React.useEffect(() => {
    startedAtRef.current = Date.now();
    setElapsedSec(0);

    const id = setInterval(() => {
      const diff = Math.max(0, Math.floor((Date.now() - startedAtRef.current) / 1000));
      setElapsedSec(diff);
    }, 1000);

    return () => clearInterval(id);
  }, []);

  const timerText = formatMMSS(elapsedSec);
  const today = new Date().toLocaleDateString("ru-RU");

  const createDraftIfNeeded = React.useCallback(
  async (t: Template, ids: string[]) => {
    if (!uid) return null;
    if (draftIdRef.current) return draftIdRef.current;

    try {
      const draftId = await workoutsRepo.create(uid, {
        title: (t.title ?? "Тренировка").trim() || "Тренировка",
        note: (t.note ?? "").trim(),
        date: Date.now(),
        sets: [],
        exerciseIds: ids,
        status: "draft",
      });

      draftIdRef.current = draftId;
      return draftId;
    } catch (e) {
      console.log("Create draft (template) error:", e);
      return null;
    }
  },
  [uid, workoutsRepo]
);


  React.useEffect(() => {
    return () => {
      (async () => {
        try {
          const draftId = draftIdRef.current;
          if (!uid) return;
          if (!draftId) return;
          if (finishedRef.current) return;

          await withTimeout(workoutsRepo.delete(uid, draftId), 1500, "deleteDraft(template) timeout");
        } catch {}
      })();
    };
  }, [uid, workoutsRepo]);

  const safeCancel = React.useCallback(async () => {
    try {
      const draftId = draftIdRef.current;
      if (uid && draftId && !finishedRef.current) {
        await withTimeout(workoutsRepo.delete(uid, draftId), 1500, "cancelDelete(template) timeout");
        draftIdRef.current = null;
      }
    } catch {}
  }, [uid, workoutsRepo]);

  const confirmCancel = () => {
    Alert.alert("Отменить тренировку?", "Данные не будут сохранены.", [
      { text: "Нет", style: "cancel" },
      {
        text: "Отменить",
        style: "destructive",
        onPress: async () => {
          await safeCancel();
          navigation.goBack();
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

  const ensurePrevForExercise = React.useCallback(
    async (exerciseId: string) => {
      if (!uid) return;

      if (prevLoadedRef.current.has(exerciseId)) return;
      prevLoadedRef.current.add(exerciseId);

      try {
        const workouts = await workoutsRepo.list(uid);
        let best: { date: number; createdAt: number; weight: number; reps: number } | null = null;

        for (const w of workouts) {
          const wDate = typeof w.date === "number" ? w.date : 0;
          for (const s of w.sets ?? []) {
            if (s.exerciseId !== exerciseId) continue;
            const sCreatedAt =
              typeof (s as any).createdAt === "number" ? (s as any).createdAt : 0;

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
    [uid, workoutsRepo]
  );

  const onPickExercise = (ex: any) => {
    const id = ex.id;
    setPickerOpen(false);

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

    setPrevByExerciseId((prev) => (prev[id] != null ? prev : { ...prev, [id]: "—" }));
    ensurePrevForExercise(id);
  };

  const finishOptimistic = async () => {
    if (!uid) {
      Alert.alert("Ошибка", "Нужно войти в аккаунт");
      return;
    }
    if (!template) {
      Alert.alert("Ошибка", "Шаблон не найден");
      return;
    }
    if (exerciseIds.length === 0) {
      Alert.alert("Пустая тренировка", "В тренировке нет упражнений.");
      return;
    }
    if (finishing) return;

    setFinishing(true);

    try {
      const doneSets: WorkoutSet[] = flattenSets
        .filter((s) => !!s.done)
        .filter((s) => Number((s as any).weight ?? 0) > 0 && Number((s as any).reps ?? 0) > 0)
        .map(({ done, ...rest }) => rest as any);

      const filledSets: WorkoutSet[] = flattenSets
        .filter((s) => Number((s as any).weight ?? 0) > 0 && Number((s as any).reps ?? 0) > 0)
        .map(({ done, ...rest }) => rest as any);

      const setsToSave = doneSets.length > 0 ? doneSets : filledSets;

      if (setsToSave.length === 0) {
        Alert.alert("Нет заполненных сетов", "Заполни кг и повторы хотя бы в одном сете.");
        return;
      }

      const workoutId =
        draftIdRef.current ??
        (await createDraftIfNeeded(template, exerciseIds)) ??
        draftIdRef.current;

      if (!workoutId) {
        Alert.alert("Ошибка", "Не удалось создать тренировку (попробуй ещё раз).");
        return;
      }

      draftIdRef.current = workoutId;
      finishedRef.current = true;

      // ✅ навигация сразу + передаём initialWorkout (чтобы детали не были пустыми)
        navigation.replace("WorkoutDetails", {
          workoutId,
          initialWorkout: {
            id: workoutId,
            title: (template.title ?? "Тренировка").trim() || "Тренировка",
            note: (template.note ?? "").trim(),
            date: Date.now(),
            sets: setsToSave,
            exerciseIds,
            status: "done",
          },
        } as any);


      // ✅ finishDraft в фоне
      (async () => {
        try {
          await withTimeout(
            workoutsRepo.finishDraft(uid, workoutId, {
              title: (template.title ?? "Тренировка").trim() || "Тренировка",
              note: (template.note ?? "").trim(),
              date: Date.now(),
              sets: setsToSave,
              exerciseIds,
            }),
            2500,
            "finishDraft(template) timeout"
          );
        } catch (e) {
          console.log("finishDraft(template) background error:", e);
        }
      })();
    } finally {
      setFinishing(false);
    }
  };

  const confirmFinish = () => {
    Alert.alert("Завершить тренировку?", "Сохраним результаты в историю.", [
      { text: "Отмена", style: "cancel" },
      { text: "Конец", style: "default", onPress: () => finishOptimistic() },
    ]);
  };

  React.useEffect(() => {
    let cancelled = false;

    const run = async () => {
      if (!uid) {
        setError("Нужно войти в аккаунт");
        setTemplate(null);
        return;
      }

      setLoadingTemplate(true);
      setError(null);

      try {
        const t = await templatesRepo.getById(uid, templateId);

        if (cancelled) return;

        if (!t) {
          setTemplate(null);
          setError("Шаблон не найден (возможно офлайн и нет кэша).");
          return;
        }

        setTemplate(t);

        const ids = Array.isArray(t.exerciseIds) ? t.exerciseIds : [];
        setExerciseIds(ids);

        const init: Record<string, LocalSet[]> = {};
        for (const exId of ids) {
          init[exId] = [
            {
              id: makeId(),
              exerciseId: exId,
              reps: 0,
              weight: 0,
              createdAt: Date.now(),
              done: false,
            } as any,
          ];
        }
        setSetsByExercise(init);

        const prevInit: Record<string, string> = {};
        for (const exId of ids) prevInit[exId] = "—";
        setPrevByExerciseId(prevInit);

        prevLoadedRef.current = new Set(ids);

        createDraftIfNeeded(t, ids);

        (async () => {
          try {
            setLoadingPrev(true);
            for (const exId of ids) {
              prevLoadedRef.current.delete(exId);
              await ensurePrevForExercise(exId);
            }
          } finally {
            setLoadingPrev(false);
          }
        })();
      } catch (e: any) {
        console.log("StartWorkoutFromTemplate loadTemplate error:", e);
        setTemplate(null);
        setError(e?.message ?? "Ошибка загрузки шаблона");
      } finally {
        if (!cancelled) setLoadingTemplate(false);
      }
    };

    run();

    return () => {
      cancelled = true;
    };
  }, [uid, templateId, templatesRepo, createDraftIfNeeded, ensurePrevForExercise]);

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
        console.log("Exercises subscribe error (template):", e);
        setLoadingExercises(false);
      }
    );

    return () => unsub?.();
  }, [uid, exercisesRepo]);

  if (!uid) {
    return (
      <Screen>
        <View style={styles.center}>
          <Text style={styles.muted}>Нужно войти в аккаунт</Text>
        </View>
      </Screen>
    );
  }

  if (!template) {
    return (
      <Screen>
        <View style={styles.center}>
          <Text style={styles.muted}>
            {error ?? (loadingTemplate ? "Загрузка шаблона…" : "Шаблон недоступен")}
          </Text>

          {loadingTemplate ? (
            <ActivityIndicator style={{ marginTop: 10 }} />
          ) : (
            <Pressable
              style={styles.retryBtn}
              onPress={() => navigation.replace("StartWorkoutFromTemplate", { templateId })}
            >
              <Text style={styles.retryBtnText}>Повторить</Text>
            </Pressable>
          )}
        </View>
      </Screen>
    );
  }

  const title = template.title?.trim() || "Тренировка";
  const note = template.note?.trim() || "";

  return (
    <Screen style={{ paddingHorizontal: 0 }}>
      <View style={styles.container}>
        <View style={styles.header}>
          <View style={styles.timerWrap}>
            <MaterialCommunityIcons name="timer-outline" size={24} color={theme.colors.subtext} />
            <Text style={styles.timerTop}>{timerText}</Text>

            {(loadingExercises || loadingPrev) && (
              <View style={{ marginLeft: 10 }}>
                <ActivityIndicator />
              </View>
            )}
          </View>

          <FinishWorkoutButton onPress={confirmFinish} disabled={finishing} loading={finishing} />
        </View>

        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="always"
          keyboardDismissMode="none"
        >
          <View style={styles.titleRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.h1} numberOfLines={2}>
                {title}
              </Text>
              <Text style={styles.h2}>{today}</Text>
              {note ? <Text style={styles.note}>{note}</Text> : null}
            </View>
          </View>

          {exerciseIds.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.muted}>В этой тренировке нет упражнений.</Text>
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
                    <DeleteExerciseButton onPress={() => removeExerciseFromWorkout(exId, name)} />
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
                      <MaterialCommunityIcons name="check-bold" size={14} color={theme.colors.subtext} />
                    </View>
                  </View>

                  <View style={{ gap: 10 }}>
                    {sets.map((s, idx) => {
                      const done = !!s.done;

                      return (
                        <View key={s.id} style={[styles.setRow, done && styles.setRowDoneSoft]}>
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
                              returnKeyType="done"
                              blurOnSubmit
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
                              returnKeyType="done"
                              blurOnSubmit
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
            <PrimaryGradientButton onPress={() => setPickerOpen(true)} />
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
  muted: { color: theme.colors.subtext, fontWeight: "700", textAlign: "center" },

  retryBtn: {
    marginTop: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.card,
  },
  retryBtnText: { color: theme.colors.text, fontWeight: "900" },
});
