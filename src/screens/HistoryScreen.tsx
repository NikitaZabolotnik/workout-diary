// src/screens/HistoryScreen.tsx
import React from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import { CompositeScreenProps } from "@react-navigation/native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";

import { TabsParamList, RootStackParamList } from "../navigation/types";
import { useAuth } from "../context/AuthContext";

import WorkoutsRepo from "../repositories/WorkoutsRepository";

import type { Workout } from "../models/Workout";
import { theme } from "../theme/theme";
import { Screen } from "../components/Screen";

import { LinearGradient } from "expo-linear-gradient";
import { Calendar } from "react-native-calendars";

// ✅ RNFirebase Firestore instance (у тебя это rnFirestore())
import { db } from "../firebase/firebase";

type Props = CompositeScreenProps<
  BottomTabScreenProps<TabsParamList, "History">,
  NativeStackScreenProps<RootStackParamList>
>;

type Mode = "feed" | "calendar";

type WorkoutCardVM = {
  workout: Workout;
  setsCount: number;
  exercisesCount: number;
  volumeKg: number;
  rows: Array<{
    left: string;
    right: string;
  }>;
};

function formatDateShort(ms: number) {
  try {
    return new Date(ms).toLocaleDateString("ru-RU");
  } catch {
    return "";
  }
}

function roundNice(n: number) {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n);
}

function calcWorkoutVolumeKg(workout: Workout) {
  return (workout.sets ?? []).reduce(
    (sum, s) => sum + (s.weight ?? 0) * (s.reps ?? 0),
    0
  );
}

function buildCardVM(workout: Workout, nameById: Record<string, string>): WorkoutCardVM {
  const sets = workout.sets ?? [];
  const setsCount = sets.length;

  // ✅ безопасно считаем уникальные id, учитывая разные названия поля
  const uniqueExerciseIds = Array.from(
    new Set(
      sets
        .map((s: any) => s?.exerciseId ?? s?.exerciseID ?? s?.exercise_id ?? null)
        .filter(Boolean)
        .map(String)
    )
  );

  const exercisesCount = uniqueExerciseIds.length;

  const volumeKg = calcWorkoutVolumeKg(workout);

  const byEx: Record<string, typeof sets> = {};
  for (const s of sets as any[]) {
    const exId = s?.exerciseId ?? s?.exerciseID ?? s?.exercise_id;
    if (!exId) continue;
    const key = String(exId);
    if (!byEx[key]) byEx[key] = [];
    byEx[key].push(s);
  }

  const rowsRaw = Object.entries(byEx).map(([exerciseId, arr]) => {
    // ✅ Сначала пробуем имя из самих сетов (если оно уже есть)
    const exName =
      (arr?.[0] as any)?.exerciseName ??
      (arr?.[0] as any)?.exerciseTitle ??
      nameById[exerciseId] ??
      "Unknown exercise";

    const count = arr.length;

    let best = arr[0];
    for (const s of arr) {
      const vBest = (best.weight ?? 0) * (best.reps ?? 0);
      const vCur = (s.weight ?? 0) * (s.reps ?? 0);
      if (vCur > vBest) best = s;
      else if (vCur === vBest && (s.weight ?? 0) > (best.weight ?? 0)) best = s;
    }

    const bestText =
      (best.weight ?? 0) > 0 || (best.reps ?? 0) > 0
        ? `${best.weight ?? 0} кг × ${best.reps ?? 0}`
        : "—";

    return {
      left: `${count} × ${exName}`,
      right: bestText,
      score: (best.weight ?? 0) * (best.reps ?? 0),
    };
  });

  rowsRaw.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  const rows = rowsRaw.slice(0, 3).map(({ left, right }) => ({ left, right }));

  return {
    workout,
    setsCount,
    exercisesCount,
    volumeKg,
    rows,
  };
}

// YYYY-MM-DD для react-native-calendars
function toYMD(ms: number) {
  const d = new Date(ms);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export default function HistoryScreen({ navigation }: Props) {
  const { user } = useAuth();
  const uid = user?.uid ?? null;

  const workoutsRepo = React.useMemo(() => new WorkoutsRepo.FirestoreWorkoutsRepository(), []);

  const [mode, setMode] = React.useState<Mode>("feed");

  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [workouts, setWorkouts] = React.useState<Workout[]>([]);
  const [nameById, setNameById] = React.useState<Record<string, string>>({});

  // ✅ popover-меню (как в Strong)
  const [menuVisible, setMenuVisible] = React.useState(false);
  const [menuWorkoutId, setMenuWorkoutId] = React.useState<string | null>(null);
  const [menuPos, setMenuPos] = React.useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // календарь
  const [selectedDay, setSelectedDay] = React.useState<string>(toYMD(Date.now()));

  const openMenu = (e: any, workoutId: string) => {
    const { pageX, pageY } = e.nativeEvent;
    setMenuPos({ x: pageX, y: pageY });
    setMenuWorkoutId(workoutId);
    setMenuVisible(true);
  };

  const closeMenu = () => {
    setMenuVisible(false);
    setMenuWorkoutId(null);
  };

  // ✅ Подгружаем имена упражнений из /exercises по id, которые реально встречаются в workouts
  // ❗️ВАЖНО: используем RNFirebase API, не Web SDK
  const loadExercisesNames = React.useCallback(async () => {
    try {
      const ids = new Set<string>();

      for (const w of workouts ?? []) {
        // 1) если sets внутри workout
        for (const s of (w.sets ?? []) as any[]) {
          const id = s?.exerciseId ?? s?.exerciseID ?? s?.exercise_id;
          if (id) ids.add(String(id));
        }

        // 2) если у workout есть exerciseIds полем (на скрине было так)
        for (const id of ((w as any)?.exerciseIds ?? []) as any[]) {
          if (id) ids.add(String(id));
        }
      }

      const all = Array.from(ids);
      if (all.length === 0) return;

      // докачиваем только недостающие
      const missing = all.filter((id) => !nameById[id]);
      if (missing.length === 0) return;

      const next: Record<string, string> = { ...nameById };

      await Promise.all(
        missing.map(async (id) => {
          try {
            const snap = await (db as any).collection("exercises").doc(id).get();
            if (snap?.exists) {
              const data: any = snap.data();
              next[id] = data?.name ?? data?.title ?? id;
            }
          } catch (e) {
            console.log("History loadExercisesNames get ex error:", id, e);
          }
        })
      );

      setNameById(next);
    } catch (e) {
      console.log("History loadExercisesNames error:", e);
    }
  }, [workouts, nameById]);

  React.useEffect(() => {
    if (!uid) {
      setLoading(false);
      setError("Пользователь не авторизован");
      return;
    }

    let unsub: null | (() => void) = null;
    let alive = true;

    (async () => {
      try {
        setLoading(true);
        setError(null);

        unsub = workoutsRepo.subscribe(
          uid,
          (items: any[]) => {
            if (!alive) return;
            const doneOnly = (items ?? []).filter((w) => (w?.status ?? "done") === "done");
            setWorkouts(doneOnly as Workout[]);
            setLoading(false);
          },
          (e) => {
            if (!alive) return;
            const msg = String((e as any)?.message ?? "");
            if (msg.includes("requires an index")) {
              setError(
                "Firestore просит индекс для запроса. Мы убрали его в репозитории — перезапусти приложение."
              );
            } else {
              setError("Ошибка загрузки истории");
            }
            setLoading(false);
          }
        );
      } catch (e: any) {
        if (!alive) return;
        const msg = String(e?.message ?? "");
        if (msg.includes("requires an index")) {
          setError(
            "Firestore просит индекс для запроса. Мы убрали его в репозитории — перезапусти приложение."
          );
        } else {
          setError(msg || "Ошибка загрузки истории");
        }
        setLoading(false);
      }
    })();

    return () => {
      alive = false;
      unsub?.();
    };
  }, [uid, workoutsRepo]);

  // ✅ когда workouts пришли/обновились — подгружаем имена упражнений
  React.useEffect(() => {
    if (!uid) return;
    if (!workouts?.length) return;
    loadExercisesNames();
  }, [uid, workouts, loadExercisesNames]);

  const onDeleteWorkout = async (workoutId: string) => {
    if (!uid) return;

    closeMenu();

    Alert.alert("Удалить тренировку?", "Действие нельзя отменить.", [
      { text: "Отмена", style: "cancel" },
      {
        text: "Удалить",
        style: "destructive",
        onPress: async () => {
          try {
            await workoutsRepo.delete(uid, workoutId);
          } catch {
            Alert.alert("Ошибка", "Не удалось удалить тренировку");
          }
        },
      },
    ]);
  };

  const onEditWorkout = (workoutId: string) => {
    closeMenu();
    navigation.navigate("WorkoutDetails", { workoutId });
  };

  const cards = React.useMemo(() => {
    return (workouts ?? []).map((w) => buildCardVM(w, nameById));
  }, [workouts, nameById]);

  const groups = React.useMemo(() => {
    const out: Array<{ title: string; items: WorkoutCardVM[] }> = [];
    const keyToIdx: Record<string, number> = {};

    for (const c of cards) {
      const d = new Date(c.workout.date);
      const title = d
        .toLocaleDateString("ru-RU", { month: "long", year: "numeric" })
        .toUpperCase();

      if (keyToIdx[title] === undefined) {
        keyToIdx[title] = out.length;
        out.push({ title, items: [] });
      }
      out[keyToIdx[title]].items.push(c);
    }

    return out;
  }, [cards]);

  // ✅ данные для календаря
  const workoutsByDay = React.useMemo(() => {
    const map: Record<string, Workout[]> = {};
    for (const w of workouts ?? []) {
      const key = toYMD(w.date);
      if (!map[key]) map[key] = [];
      map[key].push(w);
    }
    return map;
  }, [workouts]);

  const markedDates = React.useMemo(() => {
    const out: Record<string, any> = {};
    for (const day of Object.keys(workoutsByDay)) {
      out[day] = {
        marked: true,
        dotColor: "#1F3FCC",
      };
    }

    // выбранный день
    if (selectedDay) {
      out[selectedDay] = {
        ...(out[selectedDay] ?? {}),
        selected: true,
        selectedColor: "rgba(31,63,204,0.15)",
      };
    }
    return out;
  }, [workoutsByDay, selectedDay]);

  const selectedList = workoutsByDay[selectedDay] ?? [];

  if (loading) {
    return (
      <Screen>
        <View style={styles.center}>
          <ActivityIndicator />
          <Text style={styles.muted}>Загрузка…</Text>
        </View>
      </Screen>
    );
  }

  if (error) {
    return (
      <Screen>
        <View style={styles.center}>
          <Text style={styles.errorTitle}>Ошибка</Text>
          <Text style={styles.muted}>{error}</Text>
        </View>
      </Screen>
    );
  }

  return (
    <Screen edges={["top"]}>
      <View style={styles.container}>
        <View style={styles.topRow}>
          <Text style={styles.headerTitle}>История</Text>

          <LinearGradient
            colors={["#D6E0FF", "#C5D4FF"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.topTabs}
          >
            <Pressable
              style={[styles.topTab, mode === "feed" && styles.topTabActive]}
              onPress={() => setMode("feed")}
            >
              <Text style={[styles.topTabText, mode === "feed" && styles.topTabTextActive]}>
                История
              </Text>
            </Pressable>

            <Pressable
              style={[styles.topTab, mode === "calendar" && styles.topTabActive]}
              onPress={() => setMode("calendar")}
            >
              <Text style={[styles.topTabText, mode === "calendar" && styles.topTabTextActive]}>
                Календарь
              </Text>
            </Pressable>
          </LinearGradient>
        </View>

        {mode === "calendar" ? (
          <View style={{ flex: 1, gap: 12 }}>
            <View style={styles.calendarCard}>
              <Calendar
                markedDates={markedDates}
                onDayPress={(day) => setSelectedDay(day.dateString)}
                firstDay={1}
                theme={{
                  calendarBackground: "transparent",
                  todayTextColor: "#1F3FCC",
                  arrowColor: "#1F3FCC",
                  monthTextColor: theme.colors.text,
                  textDayFontWeight: "800",
                  textMonthFontWeight: "900",
                  textDayHeaderFontWeight: "800",
                }}
              />
            </View>

            <View style={{ flex: 1, gap: 10 }}>
              <Text style={styles.monthTitle}>{selectedDay.split("-").reverse().join(".")}</Text>

              {selectedList.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Text style={styles.muted}>В этот день тренировок нет.</Text>
                </View>
              ) : (
                <ScrollView contentContainerStyle={{ gap: 10 }} keyboardShouldPersistTaps="handled">
                  {selectedList.map((w) => (
                    <Pressable
                      key={w.id}
                      style={styles.card}
                      onPress={() => navigation.navigate("WorkoutDetails", { workoutId: w.id })}
                    >
                      <Text style={styles.cardTitle} numberOfLines={1}>
                        {w.title || "Тренировка"}
                      </Text>
                      <Text style={styles.cardDate}>{formatDateShort(w.date)}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              )}
            </View>
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            {groups.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={styles.muted}>Пока нет тренировок.</Text>
              </View>
            ) : (
              groups.map((g) => (
                <View key={g.title} style={{ gap: 10 }}>
                  <Text style={styles.monthTitle}>{g.title}</Text>

                  {g.items.map((c) => {
                    const w = c.workout;

                    return (
                      <Pressable
                        key={w.id}
                        style={styles.card}
                        onPress={() => navigation.navigate("WorkoutDetails", { workoutId: w.id })}
                      >
                        <View style={styles.cardTop}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.cardTitle} numberOfLines={1}>
                              {w.title || "Тренировка"}
                            </Text>
                            <Text style={styles.cardDate}>{formatDateShort(w.date)}</Text>
                          </View>

                          <Pressable onPress={(e) => openMenu(e, w.id)} hitSlop={12}>
                            {({ pressed }) => (
                              <LinearGradient
                                colors={pressed ? ["#C7D4FF", "#B7C8FF"] : ["#aec4fb", "#e0e8ff"]}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 1 }}
                                style={styles.dotsBtn}
                              >
                                <Text style={styles.dotsText}>⋯</Text>
                              </LinearGradient>
                            )}
                          </Pressable>
                        </View>

                        <View style={styles.metricsRow}>
                          <View style={styles.metric}>
                            <Text style={styles.metricValue}>{c.setsCount}</Text>
                            <Text style={styles.metricLabel}>Подходов</Text>
                          </View>

                          <View style={styles.metric}>
                            <Text style={styles.metricValue}>{c.exercisesCount}</Text>
                            <Text style={styles.metricLabel}>Упражнений</Text>
                          </View>

                          <View style={styles.metric}>
                            <Text style={styles.metricValue}>{roundNice(c.volumeKg)} кг</Text>
                            <Text style={styles.metricLabel}>Объём</Text>
                          </View>
                        </View>

                        {c.rows.length > 0 ? (
                          <View style={styles.table}>
                            <View style={styles.tableHead}>
                              <Text style={styles.thLeft}>Упражнение</Text>
                              <Text style={styles.thRight}>Лучший сет</Text>
                            </View>

                            <View style={{ gap: 6 }}>
                              {c.rows.map((r, idx) => (
                                <View key={idx} style={styles.tr}>
                                  <Text style={styles.tdLeft} numberOfLines={1}>
                                    {r.left}
                                  </Text>
                                  <Text style={styles.tdRight} numberOfLines={1}>
                                    {r.right}
                                  </Text>
                                </View>
                              ))}
                            </View>
                          </View>
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              ))
            )}
          </ScrollView>
        )}

        {/* ✅ Popover-меню рядом с троеточием */}
        <Modal visible={menuVisible} transparent animationType="fade" onRequestClose={closeMenu}>
          <Pressable style={styles.popoverBackdrop} onPress={closeMenu}>
            <LinearGradient
              colors={["#686c82", "#7594eaed"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[
                styles.popoverCard,
                {
                  top: menuPos.y + 10,
                  left: Math.max(12, menuPos.x - 210),
                },
              ]}
            >
              <Pressable
                style={styles.popoverItem}
                onPress={() => menuWorkoutId && onEditWorkout(menuWorkoutId)}
              >
                <Text style={styles.popoverText}>Изменить тренировку</Text>
              </Pressable>

              <View style={styles.popoverDivider} />

              <Pressable
                style={styles.popoverItem}
                onPress={() => menuWorkoutId && onDeleteWorkout(menuWorkoutId)}
              >
                <Text style={[styles.popoverText, styles.popoverDanger]}>Удалить</Text>
              </Pressable>
            </LinearGradient>
          </Pressable>
        </Modal>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },

  headerTitle: {
    ...theme.typography.screenTitle,
    marginRight: 12,
  },

  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.mutedBorder,
    marginBottom: 12,
  },

  topTabs: {
    flexDirection: "row",
    padding: 2,
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: "transparent",
  },

  topTab: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: theme.radius.lg,
    alignItems: "center",
    justifyContent: "center",
  },

  topTabActive: {
    backgroundColor: "rgba(255,255,255,0.9)",
  },

  topTabText: {
    fontSize: 13,
    fontWeight: "900",
    color: "#475569",
  },

  topTabTextActive: {
    color: "#1F3FCC",
  },

  content: { gap: 14 },

  monthTitle: { color: theme.colors.subtext, fontWeight: "900", letterSpacing: 0.5 },

  calendarCard: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.xl,
    overflow: "hidden",
  },

  card: {
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.xl,
    padding: 14,
    gap: 12,
  },

  cardTop: { flexDirection: "row", alignItems: "center", gap: 10 },
  cardTitle: { color: theme.colors.text, fontSize: 16, fontWeight: "900" },
  cardDate: { marginTop: 4, color: theme.colors.subtext, fontWeight: "800" },

  dotsBtn: {
    width: 30,
    height: 26,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    marginTop: -24,
  },

  dotsText: {
    color: "#1F3FCC",
    fontSize: 18,
    fontWeight: "900",
    marginTop: -2,
  },

  metricsRow: { flexDirection: "row", gap: 10 },
  metric: { flex: 1 },
  metricValue: { color: theme.colors.text, fontWeight: "900" },
  metricLabel: { marginTop: 2, color: theme.colors.subtext, fontWeight: "800", fontSize: 12 },

  table: {
    borderTopWidth: 1,
    borderTopColor: theme.colors.mutedBorder,
    paddingTop: 10,
    gap: 8,
  },
  tableHead: { flexDirection: "row", justifyContent: "space-between" },
  thLeft: { color: theme.colors.subtext, fontWeight: "900", fontSize: 12 },
  thRight: { color: theme.colors.subtext, fontWeight: "900", fontSize: 12 },
  tr: { flexDirection: "row", alignItems: "center", gap: 10 },
  tdLeft: { flex: 1, color: theme.colors.text, fontWeight: "900" },
  tdRight: { width: 120, textAlign: "right", color: theme.colors.text, fontWeight: "900" },

  emptyBox: {
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.xl,
    padding: 14,
  },
  muted: { color: theme.colors.subtext, fontWeight: "800" },

  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10, padding: 16 },
  errorTitle: { fontSize: 18, fontWeight: "900", color: theme.colors.text },

  // ✅ popover styles
  popoverBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.12)",
  },

  popoverCard: {
    position: "absolute",
    width: 220,
    borderRadius: theme.radius.lg,
    overflow: "hidden",

    // iOS shadow — красивый
    shadowColor: "#4F46E5",
    shadowOpacity: 0.22,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },

    // Android: elevation + прозрачность = квадрат, поэтому выключаем
    elevation: 0,
  },

  popoverItem: {
    paddingVertical: 12,
    paddingHorizontal: 14,
  },

  popoverText: {
    color: "white",
    fontWeight: "900",
    fontSize: 14,
  },

  popoverDivider: {
    height: 1,
    backgroundColor: "rgba(255,255,255,0.25)",
  },

  popoverDanger: {
    color: "#b84c53", // мягкий красный на градиенте
  },
});
