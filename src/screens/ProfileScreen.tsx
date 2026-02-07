// src/screens/ProfileScreen.tsx
import React from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
  Platform,
} from "react-native";
import { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons } from "@expo/vector-icons";

import { TabsParamList, RootStackParamList } from "../navigation/types";
import { useAuth } from "../context/AuthContext";

import WorkoutsRepo from "../repositories/WorkoutsRepository";
import ExercisesRepo from "../repositories/ExercisesRepository";
import AuthRepo from "../repositories/AuthRepository";

import type { Workout } from "../models/Workout";
import type { Exercise } from "../models/Exercise";
import { Screen } from "../components/Screen";
import { theme } from "../theme/theme";
import { ScreenScroll } from "../components/ScreenScroll";

type Props = BottomTabScreenProps<TabsParamList, "Profile">;
type StackNav = NativeStackNavigationProp<RootStackParamList>;

const TILE_GRADIENT = ["rgba(44, 93, 253, 0.16)", "rgba(56, 103, 255, 0.04)"] as const;
// Аватар — более насыщенный “как на примере”
const AVATAR_GRADIENT = ["#4F46E5", "#2F5BFF"] as const;
const GRADIENT_START = { x: 0, y: 0 };
const GRADIENT_END = { x: 1, y: 1 };

function formatKg(n: number) {
  const v = Math.round(Number.isFinite(n) ? n : 0);
  return `${v} кг`;
}

function formatShortDate(ms: number) {
  try {
    return new Date(ms).toLocaleDateString("ru-RU");
  } catch {
    return "";
  }
}

function pickGreeting() {
  const h = new Date().getHours();
  if (h < 6) return "Доброй ночи";
  if (h < 12) return "Доброе утро";
  if (h < 18) return "Добрый день";
  return "Добрый вечер";
}

function calcWorkoutVolumeKg(workout: Workout) {
  return (workout.sets ?? []).reduce(
    (sum, s) => sum + Number(s.weight ?? 0) * Number(s.reps ?? 0),
    0
  );
}

/** Универсальная “плитка” в одном стиле по всему экрану */
function GradientTile({
  children,
  style,
  onPress,
  pressedOpacity = 0.78,
}: {
  children: React.ReactNode;
  style?: any;
  onPress?: () => void;
  pressedOpacity?: number;
}) {
  const Inner = (
    <LinearGradient
  colors={TILE_GRADIENT}
  start={GRADIENT_START}
  end={GRADIENT_END}
  style={[styles.tileBase, style]}
>
  {children}
</LinearGradient>

  );

  if (!onPress) return Inner;

  return (
    <Pressable onPress={onPress} style={({ pressed }) => pressed && { opacity: pressedOpacity }}>
      {Inner}
    </Pressable>
  );
}

/** Аватар с насыщенным синим градиентом */
function GradientAvatar({ letter }: { letter: string }) {
  return (
    <LinearGradient
      colors={AVATAR_GRADIENT}
      start={GRADIENT_START}
      end={GRADIENT_END}
      style={styles.avatar}
    >
      <Text style={styles.avatarText}>{letter}</Text>
    </LinearGradient>
  );
}

export default function ProfileScreen({ navigation: tabNavigation }: Props) {
  void tabNavigation;

  const navigation = useNavigation<StackNav>();
  const { user } = useAuth();
  const uid = user?.uid ?? null;

  const workoutsRepo = React.useMemo(() => new WorkoutsRepo.FirestoreWorkoutsRepository(), []);
  const exercisesRepo = React.useMemo(() => new ExercisesRepo.FirestoreExercisesRepository(), []);

  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [workouts, setWorkouts] = React.useState<Workout[]>([]);
  const [nameById, setNameById] = React.useState<Record<string, string>>({});

  const email = user?.email ?? "user";
  const avatarLetter = (email?.[0] ?? "U").toUpperCase();
  const greeting = pickGreeting();

  const loadExerciseNames = React.useCallback(async () => {
    if (!uid) return;
    const list = (await exercisesRepo.list(uid)) as Exercise[];
    const map: Record<string, string> = {};
    for (const ex of list) map[ex.id] = ex.name;
    setNameById(map);
  }, [uid, exercisesRepo]);

  React.useEffect(() => {
    if (!uid) {
      setLoading(false);
      setError("Пользователь не авторизован");
      return;
    }

    let unsub: null | (() => void) = null;

    (async () => {
      try {
        setLoading(true);
        setError(null);

        await loadExerciseNames();

        unsub = workoutsRepo.subscribe(
          uid,
          (items: any[]) => {
            const doneOnly = (items ?? []).filter((w) => w?.status === "done");
            setWorkouts(doneOnly as Workout[]);
            setLoading(false);
          },
          () => {
            setError("Ошибка загрузки профиля");
            setLoading(false);
          }
        );
      } catch (e: any) {
        setError(String(e?.message ?? "Ошибка загрузки профиля"));
        setLoading(false);
      }
    })();

    return () => unsub?.();
  }, [uid, workoutsRepo, loadExerciseNames]);

  const computed = React.useMemo(() => {
    const totalWorkouts = workouts.length;

    let totalSets = 0;
    let totalVolume = 0;

    const uniqueExercises = new Set<string>();
    const volumeByExercise: Record<string, number> = {};

    for (const w of workouts) {
      const sets = w.sets ?? [];
      totalSets += sets.length;
      totalVolume += calcWorkoutVolumeKg(w);

      for (const s of sets) {
        const exId = s.exerciseId;
        if (!exId) continue;

        uniqueExercises.add(exId);

        const v = Number(s.weight ?? 0) * Number(s.reps ?? 0);
        volumeByExercise[exId] = (volumeByExercise[exId] ?? 0) + v;
      }
    }

    const avgVolume = totalWorkouts > 0 ? totalVolume / totalWorkouts : 0;
    const avgSets = totalWorkouts > 0 ? totalSets / totalWorkouts : 0;

    const exPerWorkout =
      totalWorkouts > 0
        ? workouts.reduce((sum, w) => {
            const ids = new Set((w.sets ?? []).map((s) => s.exerciseId).filter(Boolean));
            return sum + ids.size;
          }, 0) / totalWorkouts
        : 0;

    const now = Date.now();
    const d7 = now - 7 * 24 * 60 * 60 * 1000;
    const d30 = now - 30 * 24 * 60 * 60 * 1000;

    const workouts7 = workouts.filter((w) => (w.date ?? 0) >= d7).length;
    const workouts30 = workouts.filter((w) => (w.date ?? 0) >= d30).length;

    const last =
      workouts
        .slice()
        .sort((a, b) => (b.date ?? 0) - (a.date ?? 0))[0] ?? null;

    const top = Object.entries(volumeByExercise)
      .map(([exerciseId, volume]) => ({ exerciseId, volume }))
      .sort((a, b) => b.volume - a.volume)
      .slice(0, 5);

    return {
      totalWorkouts,
      totalSets,
      totalVolume,
      uniqueExercisesCount: uniqueExercises.size,
      avgVolume,
      avgSets,
      avgExercises: exPerWorkout,
      workouts7,
      workouts30,
      lastWorkout: last,
      topExercises: top,
    };
  }, [workouts]);

  const onLogout = async () => {
    Alert.alert("Выйти из аккаунта?", "Вы сможете войти снова в любое время.", [
      { text: "Отмена", style: "cancel" },
      {
        text: "Выйти",
        style: "destructive",
        onPress: async () => {
          try {
            const repo = new AuthRepo.FirebaseAuthRepository();
            await repo.signOut();
          } catch {
            Alert.alert("Ошибка", "Не удалось выйти из аккаунта");
          }
        },
      },
    ]);
  };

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
    <Screen edges={["top"]} style={styles.screen}>
      <ScreenScroll contentContainerStyle={styles.content}>
        {/* HERO */}
        <View style={styles.hero}>
          <LinearGradient
            colors={["rgba(216,225,253,0.70)", "rgba(246,248,252,0.0)"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />

          <View style={[styles.heroCard, styles.shadowSoft]}>
            <View style={styles.headerRow}>
              <GradientAvatar letter={avatarLetter} />

              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.hello}>{greeting}</Text>
                <Text style={styles.email} numberOfLines={1}>
                  {email}
                </Text>
              </View>

              <Pressable onPress={onLogout} hitSlop={8} style={styles.logoutIconBtn}>
                <MaterialCommunityIcons name="logout" size={22} color={theme.colors.subtext} />
              </Pressable>
            </View>

            <View style={styles.quickRow}>
              <GradientTile style={styles.quickTile}>
                <MaterialCommunityIcons name="calendar-check" size={18} color={theme.colors.subtext} />
                <View style={{ marginLeft: 8 }}>
                  <Text style={styles.quickValue}>{computed.workouts7}</Text>
                  <Text style={styles.quickLabel}>за 7 дней</Text>
                </View>
              </GradientTile>

              <GradientTile style={styles.quickTile}>
                <MaterialCommunityIcons name="calendar-month" size={18} color={theme.colors.subtext} />
                <View style={{ marginLeft: 8 }}>
                  <Text style={styles.quickValue}>{computed.workouts30}</Text>
                  <Text style={styles.quickLabel}>за 30 дней</Text>
                </View>
              </GradientTile>
            </View>
          </View>
        </View>

        {/* Статистика */}
        <View style={[styles.block, styles.shadowSoft]}>
          <Text style={styles.blockTitle}>Статистика</Text>

          <View style={styles.grid}>
            <GradientTile style={styles.statTile}>
              <View style={styles.statTopRow}>
                <MaterialCommunityIcons name="calendar" size={16} color={theme.colors.subtext} />
                <Text style={styles.statValue}>{computed.totalWorkouts}</Text>
              </View>
              <Text style={styles.statLabel}>Тренировки</Text>
            </GradientTile>

            <GradientTile style={styles.statTile}>
              <View style={styles.statTopRow}>
                <MaterialCommunityIcons name="dumbbell" size={16} color={theme.colors.subtext} />
                <Text style={styles.statValue}>{computed.uniqueExercisesCount}</Text>
              </View>
              <Text style={styles.statLabel}>Упражнения</Text>
            </GradientTile>

            <GradientTile style={styles.statTile}>
              <View style={styles.statTopRow}>
                <MaterialCommunityIcons
                  name="format-list-bulleted"
                  size={16}
                  color={theme.colors.subtext}
                />
                <Text style={styles.statValue}>{computed.totalSets}</Text>
              </View>
              <Text style={styles.statLabel}>Сеты</Text>
            </GradientTile>

            <GradientTile style={styles.statTile}>
              <View style={styles.statTopRow}>
                <MaterialCommunityIcons name="sigma" size={16} color={theme.colors.subtext} />
                <Text style={styles.statValue}>{formatKg(computed.totalVolume)}</Text>
              </View>
              <Text style={styles.statLabel}>Объём</Text>
            </GradientTile>
          </View>
        </View>

        {/* Аналитика */}
        <View style={[styles.block, styles.shadowSoft]}>
          <Text style={styles.blockTitle}>Аналитика</Text>

          <View style={{ gap: 10 }}>
            <GradientTile style={styles.kpiRow}>
              <Text style={styles.kpiLeft}>Средний объём / трен.</Text>
              <Text style={styles.kpiRight}>{formatKg(computed.avgVolume)}</Text>
            </GradientTile>

            <GradientTile style={styles.kpiRow}>
              <Text style={styles.kpiLeft}>Средние сеты / трен.</Text>
              <Text style={styles.kpiRight}>{Math.round(computed.avgSets)}</Text>
            </GradientTile>

            <GradientTile style={styles.kpiRow}>
              <Text style={styles.kpiLeft}>Средние упр. / трен.</Text>
              <Text style={styles.kpiRight}>{Math.round(computed.avgExercises)}</Text>
            </GradientTile>
          </View>
        </View>

        {/* Последняя тренировка */}
        <View style={[styles.block, styles.shadowSoft]}>
          <Text style={styles.blockTitle}>Последняя тренировка</Text>

          {computed.lastWorkout ? (
            <GradientTile
              style={styles.lastCard}
              onPress={() =>
                navigation.navigate("WorkoutDetails", { workoutId: computed.lastWorkout!.id })
              }
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.lastTitle} numberOfLines={1}>
                  {computed.lastWorkout.title || "Тренировка"}
                </Text>
                <Text style={styles.lastDate}>{formatShortDate(computed.lastWorkout.date)}</Text>

                <View style={styles.lastMetaRow}>
                  <GradientTile style={styles.pill}>
                    <Text style={styles.pillText}>Сеты: {computed.lastWorkout.sets?.length ?? 0}</Text>
                  </GradientTile>

                  <GradientTile style={styles.pill}>
                    <Text style={styles.pillText}>
                      Объём: {formatKg(calcWorkoutVolumeKg(computed.lastWorkout))}
                    </Text>
                  </GradientTile>
                </View>
              </View>

              <MaterialCommunityIcons name="chevron-right" size={22} color={theme.colors.subtext} />
            </GradientTile>
          ) : (
            <GradientTile style={styles.emptyBox}>
              <Text style={styles.muted}>Пока нет завершённых тренировок.</Text>
            </GradientTile>
          )}
        </View>

        {/* Топ упражнений */}
        <View style={[styles.block, styles.shadowSoft]}>
          <Text style={styles.blockTitle}>Топ упражнения по объёму</Text>

          {computed.topExercises.length === 0 ? (
            <GradientTile style={styles.emptyBox}>
              <Text style={styles.muted}>Добавь тренировки, чтобы увидеть лидеров.</Text>
            </GradientTile>
          ) : (
            <View style={{ gap: 10 }}>
              {computed.topExercises.map((x, idx) => {
                const name = nameById[x.exerciseId] ?? x.exerciseId;

                return (
                  <GradientTile key={x.exerciseId} style={styles.topRow}>
                    <GradientTile style={styles.rankBadge}>
                      <Text style={styles.rankText}>{idx + 1}</Text>
                    </GradientTile>

                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.topName} numberOfLines={1}>
                        {name}
                      </Text>
                      <Text style={styles.topSub}>{formatKg(x.volume)}</Text>
                    </View>

                    <GradientTile style={styles.topChip}>
                      <Text style={styles.topChipText}>VOL</Text>
                    </GradientTile>
                  </GradientTile>
                );
              })}
            </View>
          )}
        </View>

        {/* Аккаунт */}
        <View style={[styles.block, styles.shadowSoft]}>
          <Text style={styles.blockTitle}>Аккаунт</Text>

          <Pressable onPress={onLogout} style={[styles.bigBtn, styles.bigBtnDanger]}>
            <Text style={[styles.bigBtnText, styles.bigBtnTextDanger]}>Выйти</Text>
          </Pressable>
        </View>

        <View style={{ height: 10 }} />
      </ScreenScroll>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.bg },

  content: {
    gap: 12,
    paddingBottom: 10,
  },

  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10, padding: 16 },
  muted: { color: theme.colors.subtext, fontWeight: "800" },
  errorTitle: { fontSize: 18, fontWeight: "900", color: theme.colors.text },

  hero: {
    borderRadius: theme.radius.xl,
    overflow: "hidden",
    paddingBottom: 8,
  },

  heroCard: {
    borderRadius: theme.radius.xl,
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 14,
    gap: 12,
  },

  headerRow: { flexDirection: "row", alignItems: "center", gap: 12 },

  avatar: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.55)",
  },
  avatarText: { color: "white", fontWeight: "900", fontSize: 18 },

  hello: { color: theme.colors.text, fontWeight: "900", fontSize: 14 },
  email: { marginTop: 2, color: theme.colors.subtext, fontWeight: "800" },

  logoutIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: "rgba(255,255,255,0.7)",
  },

  // ✅ базовый стиль градиентных плиток
  tileBase: {
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },

  quickRow: { flexDirection: "row", gap: 10 },
  quickTile: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: theme.radius.lg,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  quickValue: { color: theme.colors.text, fontWeight: "900", fontSize: 16 },
  quickLabel: { marginTop: 2, color: theme.colors.subtext, fontWeight: "800", fontSize: 12 },

  block: {
    borderRadius: theme.radius.xl,
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 14,
    gap: 12,
  },

  blockTitle: { color: theme.colors.text, fontWeight: "900", fontSize: 16 },

  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },

  statTile: {
    width: "48%",
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  statTopRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  statValue: { color: theme.colors.text, fontWeight: "900", fontSize: 16 },
  statLabel: { marginTop: 6, color: theme.colors.subtext, fontWeight: "800", fontSize: 12 },

  kpiRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  kpiLeft: { color: theme.colors.subtext, fontWeight: "900" },
  kpiRight: { color: theme.colors.text, fontWeight: "900" },

  lastCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
  },
  lastTitle: { color: theme.colors.text, fontWeight: "900", fontSize: 15 },
  lastDate: { marginTop: 4, color: theme.colors.subtext, fontWeight: "800" },
  lastMetaRow: { flexDirection: "row", gap: 8, marginTop: 10, flexWrap: "wrap" },

  pill: {
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  pillText: { color: theme.colors.text, fontWeight: "900", fontSize: 12 },

  emptyBox: {
    padding: 12,
  },

  topRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },

  rankBadge: {
    width: 28,
    height: 28,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  rankText: { color: theme.colors.text, fontWeight: "900" },

  topName: { color: theme.colors.text, fontWeight: "900" },
  topSub: { marginTop: 2, color: theme.colors.subtext, fontWeight: "800", fontSize: 12 },

  topChip: {
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  topChipText: { color: "#1F3FCC", fontWeight: "900", fontSize: 12 },

  bigBtn: {
    borderRadius: theme.radius.xl,
    paddingVertical: 12,
    alignItems: "center",
    borderWidth: 1,
  },
  bigBtnText: { fontWeight: "900", fontSize: 15 },

  bigBtnDanger: {
    borderColor: "rgba(239,68,68,0.35)",
    backgroundColor: "rgba(239,68,68,0.10)",
  },
  bigBtnTextDanger: { color: theme.colors.danger ?? "#b00020" },

  shadowSoft: Platform.select({
    ios: {
      shadowColor: "#0F172A",
      shadowOpacity: 0.035,
      shadowRadius: 6,
      shadowOffset: { width: 0, height: 3 },
    },
    android: {
      elevation: 0,
    },
    default: {},
  }),
});
