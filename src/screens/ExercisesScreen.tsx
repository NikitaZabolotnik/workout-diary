// src/screens/ExercisesScreen.tsx
import React from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  Keyboard,
  Alert,
  SectionList,
  Modal,
  ScrollView,
  type DimensionValue,
} from "react-native";
import { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image as ExpoImage } from "expo-image";

import { TabsParamList } from "../navigation/types";
import { useAuth } from "../context/AuthContext";
import ExercisesRepo from "../repositories/ExercisesRepository";
import type { Exercise } from "../models/Exercise";
import type { MuscleGroup } from "../models/MuscleGroup";
import { MUSCLE_GROUP_LABELS } from "../constants/muscleGroups";
import { theme } from "../theme/theme";
import ExerciseDetailsModal from "../components/exercises/ExerciseDetailsModal";
import WorkoutsRepo from "../repositories/WorkoutsRepository";
import type { Set as WorkoutSet } from "../models/Set";
import { Screen } from "../components/Screen";
import {GradientButton} from "../components/GradientButton";

type Props = BottomTabScreenProps<TabsParamList, "Exercises">;

type Scope = "all" | "mine" | "public";
type SortMode = "nameAsc" | "nameDesc" | "muscleGroup";

const SCOPE_LABEL: Record<Scope, string> = {
  all: "Люб. категория",
  mine: "Мои",
  public: "Публичные",
};

function formatLastSetHint(s: WorkoutSet): string {
  const reps = Number(s.reps ?? 0);
  const w = Number(s.weight ?? 0);

  if (!reps) return "";
  if (w > 0) return `${w} кг (x${reps})`;
  return `${reps} повт.`;
}

function normalizeName(name: string) {
  return name.trim().replace(/\s+/g, " ");
}

function getFirstLetter(name: string) {
  const s = (name ?? "").trim();
  if (!s) return "#";
  const ch = s[0].toUpperCase();
  return /[A-ZА-ЯЁ]/.test(ch) ? ch : "#";
}

function buildSectionsAlpha(list: Exercise[]) {
  const map = new Map<string, Exercise[]>();
  for (const ex of list) {
    const key = getFirstLetter(ex.name);
    const arr = map.get(key) ?? [];
    arr.push(ex);
    map.set(key, arr);
  }

  const keys = Array.from(map.keys()).sort((a, b) => {
    if (a === "#") return 1;
    if (b === "#") return -1;
    return a.localeCompare(b, "ru", { sensitivity: "base" });
  });

  return keys.map((k) => ({
    title: k,
    data: map.get(k) ?? [],
  }));
}

function buildSectionsByMuscle(list: Exercise[]) {
  const order: MuscleGroup[] = [
    "chest",
    "back",
    "legs",
    "shoulders",
    "biceps",
    "triceps",
    "abs",
  ];
  const map = new Map<MuscleGroup, Exercise[]>();

  for (const ex of list) {
    const key = ex.muscleGroup as MuscleGroup;
    if (key === "all") continue;
    const arr = map.get(key) ?? [];
    arr.push(ex);
    map.set(key, arr);
  }

  return order
    .map((g) => {
      const data = (map.get(g) ?? [])
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name, "ru", { sensitivity: "base" }));
      return {
        title: MUSCLE_GROUP_LABELS[g as Exclude<MuscleGroup, "all">] ?? String(g),
        data,
      };
    })
    .filter((s) => s.data.length > 0);
}

function PickerModal({
  visible,
  title,
  options,
  selectedKey,
  onSelect,
  onClose,
}: {
  visible: boolean;
  title: string;
  options: { key: string; label: string }[];
  selectedKey: string;
  onSelect: (key: string) => void;
  onClose: () => void;
}) {
  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.pBackdrop} onPress={onClose}>
        <Pressable style={styles.pCard} onPress={() => {}} onPressIn={(e) => e.stopPropagation?.()}>
          <Text style={styles.pTitle}>{title}</Text>

          <ScrollView style={{ maxHeight: 360 }}>
            {options.map((o) => {
              const active = o.key === selectedKey;
              return (
                <Pressable
                  key={o.key}
                  onPress={() => {
                    onSelect(o.key);
                    onClose();
                  }}
                  style={[styles.pRow, active && styles.pRowActive]}
                >
                  <Text style={[styles.pRowText, active && styles.pRowTextActive]}>{o.label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <Pressable onPress={onClose} style={styles.pCloseBtn}>
            <Text style={styles.pCloseText}>Закрыть</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** Градиентный чип фиксированной ширины (без стрелочки) */
function GradientChip({
  text,
  onPress,
  width,
}: {
  text: string;
  onPress: () => void;
  width?: DimensionValue;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.chipOuter, width != null ? { width } : null]}>
      {({ pressed }) => (
        <LinearGradient
          colors={
            pressed
              ? ["rgba(214,224,255,0.85)", "rgba(197,212,255,0.85)"]
              : ["rgba(216, 225, 253, 0.55)", "rgba(154, 181, 253, 0.55)"]
          }
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.chipGrad}
        >
          <Text style={styles.chipText} numberOfLines={1} ellipsizeMode="tail">
            {text}
          </Text>
        </LinearGradient>
      )}
    </Pressable>
  );
}

export default function ExercisesScreen({ navigation }: Props) {
  const { user } = useAuth();
  const uid = user?.uid ?? null;

  const repo = React.useMemo(() => new ExercisesRepo.FirestoreExercisesRepository(), []);
  const workoutsRepo = React.useMemo(() => new WorkoutsRepo.FirestoreWorkoutsRepository(), []);

  const prefetchedThumbsRef = React.useRef<Set<string>>(new Set());

  const [lastSetByExercise, setLastSetByExercise] = React.useState<Record<string, WorkoutSet>>({});
  const [items, setItems] = React.useState<Exercise[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [query, setQuery] = React.useState("");
  const [group, setGroup] = React.useState<MuscleGroup>("all");
  const [scope, setScope] = React.useState<Scope>("all");
  const [sortMode, setSortMode] = React.useState<SortMode>("nameAsc");

  const [selected, setSelected] = React.useState<Exercise | null>(null);

  const [musclePickerOpen, setMusclePickerOpen] = React.useState(false);
  const [scopePickerOpen, setScopePickerOpen] = React.useState(false);
  const [sortPickerOpen, setSortPickerOpen] = React.useState(false);

  // локальный флаг ошибок превьюшек (нужно, чтобы офлайн не выглядел как баг)
  const [thumbErrorById, setThumbErrorById] = React.useState<Record<string, boolean>>({});

  // ✅ ключ для "Повторить" (переподписка без утечек)
  const [reloadKey, setReloadKey] = React.useState(0);

  const removeExercise = (item: Exercise) => {
    if (!uid || item.ownerId !== uid) return;

    Alert.alert("Удалить упражнение", `Удалить «${item.name}»?`, [
      { text: "Отмена", style: "cancel" },
      {
        text: "Удалить",
        style: "destructive",
        onPress: async () => {
          try {
            await repo.delete(item.id);
          } catch {
            Alert.alert("Ошибка", "Не удалось удалить упражнение");
          }
        },
      },
    ]);
  };

  // ✅ Подписка на упражнения (одна, управляемая)
  React.useEffect(() => {
    // если нет uid — дальше всё равно могут быть публичные, но если rules требуют auth,
    // то покажем понятное сообщение, а не вечную загрузку
    if (!uid) {
      setItems([]);
      setLoading(false);
      setError("Нужно войти в аккаунт");
      return;
    }

    setLoading(true);
    setError(null);

    const unsub = repo.subscribe(
      uid,
      (list) => {
        setItems(list);
        setLoading(false);
      },
      (e) => {
        console.log("Exercises subscribe error:", e);
        setItems([]);
        setError("Не удалось загрузить упражнения");
        setLoading(false);
      }
    );

    return () => unsub?.();
  }, [uid, repo, reloadKey]);

  // ✅ Prefetch превью (используем ExpoImage.prefetch)
  React.useEffect(() => {
    if (!items.length) return;

    const MAX = 40;

    const urls = items
      .map((x) => x.thumbnailUrl)
      .filter((u): u is string => Boolean(u))
      .filter((u) => !prefetchedThumbsRef.current.has(u))
      .slice(0, MAX);

    if (!urls.length) return;

    urls.forEach((u) => prefetchedThumbsRef.current.add(u));

    ExpoImage.prefetch(urls).catch(() => {});
  }, [items]);

  // ✅ Подписка на историю (для последнего сета)
  React.useEffect(() => {
    if (!uid) {
      setLastSetByExercise({});
      return;
    }

    const unsub = workoutsRepo.subscribe(
      uid,
      (workouts) => {
        const map: Record<string, WorkoutSet> = {};

        for (const w of workouts) {
          const sets = Array.isArray(w.sets) ? w.sets : [];
          for (const s of sets) {
            if (!s?.exerciseId) continue;

            const prev = map[s.exerciseId];
            if (!prev || (s.createdAt ?? 0) > (prev.createdAt ?? 0)) {
              map[s.exerciseId] = s;
            }
          }
        }

        setLastSetByExercise(map);
      },
      (e) => {
        console.log("Workouts subscribe error:", e);
        setLastSetByExercise({});
      }
    );

    return () => unsub?.();
  }, [uid, workoutsRepo]);

  const filtered = React.useMemo(() => {
    const q = normalizeName(query).toLowerCase();

    const list = items.filter((x) => {
      const isMine = uid ? x.ownerId === uid : false;
      const isPublic = x.isPublic === true && x.ownerId === null;

      const okScope = scope === "all" ? true : scope === "mine" ? isMine : isPublic;
      const okQuery = !q || String(x.name ?? "").toLowerCase().includes(q);
      const okGroup = group === "all" || x.muscleGroup === group;

      return okScope && okQuery && okGroup;
    });

    if (sortMode === "nameAsc" || sortMode === "nameDesc") {
      list.sort((a, b) => {
        const cmp = a.name.localeCompare(b.name, "ru", { sensitivity: "base" });
        return sortMode === "nameAsc" ? cmp : -cmp;
      });
    }

    return list;
  }, [items, query, group, scope, uid, sortMode]);

  const sections = React.useMemo(() => {
    if (sortMode === "muscleGroup") {
      if (group !== "all") {
        return [
          {
            title:
              MUSCLE_GROUP_LABELS[group as Exclude<MuscleGroup, "all">] ?? "Упражнения",
            data: filtered
              .slice()
              .sort((a, b) => a.name.localeCompare(b.name, "ru", { sensitivity: "base" })),
          },
        ];
      }
      return buildSectionsByMuscle(filtered);
    }

    return buildSectionsAlpha(filtered);
  }, [filtered, sortMode, group]);

  const openCreate = () => {
    navigation.getParent()?.navigate("CreateExercise" as never);
  };

  const clearQuery = () => {
    setQuery("");
    Keyboard.dismiss();
  };

  const muscleLabel = group === "all" ? "Любая часть тела" : MUSCLE_GROUP_LABELS[group];
  const showEmpty = !loading && !error && filtered.length === 0;

  const muscleOptions = React.useMemo(() => {
    const order: MuscleGroup[] = [
      "all",
      "chest",
      "back",
      "legs",
      "shoulders",
      "biceps",
      "triceps",
      "abs",
    ];
    return order.map((k) => ({
      key: k,
      label:
        k === "all"
          ? "Любая часть тела"
          : MUSCLE_GROUP_LABELS[k as Exclude<MuscleGroup, "all">],
    }));
  }, []);

  const scopeOptions = React.useMemo(
    () => [
      { key: "all", label: "Люб. категория" },
      { key: "public", label: "Публичные" },
      { key: "mine", label: "Мои" },
    ],
    []
  );

  const sortOptions = React.useMemo(
    () => [
      { key: "nameAsc", label: "По алфавиту (А → Я)" },
      { key: "nameDesc", label: "По алфавиту (Я → А)" },
      { key: "muscleGroup", label: "По группам мышц" },
    ],
    []
  );

  const retry = () => setReloadKey((x) => x + 1);

  return (
    <Screen edges={["top"]}>
      <View style={styles.container}>
        {/* Header row: title + +Новое */}
        <View style={styles.headerRow}>
          <Text style={styles.headerTitle}>Упражнения</Text>

          <Pressable onPress={openCreate} style={styles.newBtnOuter} hitSlop={8}>
            {({ pressed }) => (
              <LinearGradient
                colors={pressed ? ["#aabffb", "#aabffb"] : ["#e4e9fb", "#92aaea"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.newBtn}
              >
                <Text style={styles.newBtnText}>+ Новое</Text>
              </LinearGradient>
            )}
          </Pressable>
        </View>

        {/* Search */}
        <LinearGradient
          colors={["rgba(255,255,255,0.10)", "rgba(255,255,255,0.04)"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.searchBox}
        >
          <MaterialCommunityIcons name="magnify" size={18} color={theme.colors.muted} />

          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Поиск"
            placeholderTextColor={theme.colors.muted}
            style={styles.searchInput}
            returnKeyType="search"
          />

          {query.trim().length > 0 ? (
            <Pressable onPress={clearQuery} hitSlop={10} style={styles.clearBtn}>
              <Text style={styles.clearBtnText}>✕</Text>
            </Pressable>
          ) : null}
        </LinearGradient>

        {/* Filters row */}
        <View style={styles.filtersRow}>
          <View style={styles.filtersPack}>
            <GradientChip text={muscleLabel} onPress={() => setMusclePickerOpen(true)} width={173} />
            <GradientChip text={SCOPE_LABEL[scope]} onPress={() => setScopePickerOpen(true)} width={146} />

            <Pressable onPress={() => setSortPickerOpen(true)} style={styles.sortOuter} hitSlop={8}>
              {({ pressed }) => (
                <LinearGradient
                  colors={
                    pressed
                      ? ["rgba(214,224,255,0.85)", "rgba(197,212,255,0.85)"]
                      : ["rgba(214,224,255,0.55)", "rgba(197,212,255,0.55)"]
                  }
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.sortBtn}
                >
                  <Text style={styles.sortIcon}>↑↓</Text>
                </LinearGradient>
              )}
            </Pressable>
          </View>
        </View>

        {/* Content */}
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" />
          </View>
        ) : error ? (
          <View style={styles.center}>
            <Text style={styles.error}>{error}</Text>

            <Pressable style={styles.retryBtn} onPress={retry}>
              <Text style={styles.retryText}>Повторить</Text>
            </Pressable>
          </View>
        ) : showEmpty ? (
          <View style={styles.center}>
            <Text style={styles.emptyTitle}>Ничего не найдено</Text>
            <Text style={styles.emptySub}>Попробуйте изменить поиск или фильтры.</Text>

            <GradientButton
                title="Добавить упражнение"
                onPress={openCreate}
                style={{ alignSelf: "stretch" }}
              />
          </View>
        ) : (
          <View style={styles.listWrap}>
            <SectionList
              sections={sections}
              keyExtractor={(x) => x.id}
              stickySectionHeadersEnabled={false}
              contentContainerStyle={{}}
              renderSectionHeader={({ section }) => (
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionHeaderText}>{section.title}</Text>
                </View>
              )}
              ItemSeparatorComponent={() => <View style={styles.sep} />}
              renderItem={({ item }) => {
                const isMine = uid && item.ownerId === uid;

                const last = lastSetByExercise[item.id];
                const lastText = last ? formatLastSetHint(last) : "";

                const thumbErrored = Boolean(thumbErrorById[item.id]);

                return (
                  <Pressable
                    onPress={() => setSelected(item)}
                    onLongPress={() => isMine && removeExercise(item)}
                    delayLongPress={400}
                    style={({ pressed }) => [styles.row, pressed && { opacity: 0.65 }]}
                  >
                    <View style={styles.thumbWrap}>
                      {item.thumbnailUrl && !thumbErrored ? (
                        <ExpoImage
                          source={{ uri: item.thumbnailUrl }}
                          style={styles.thumbImg}
                          contentFit="cover"
                          cachePolicy="disk"
                          transition={120}
                          onError={() => setThumbErrorById((p) => ({ ...p, [item.id]: true }))}
                        />
                      ) : (
                        <View style={styles.thumbFallback} />
                      )}
                    </View>

                    <View style={styles.rowMid}>
                      <Text style={styles.rowTitle} numberOfLines={2} ellipsizeMode="tail">
                        {item.name}
                      </Text>

                      <View style={styles.rowMeta}>
                        <Text style={styles.rowSubtitle} numberOfLines={1}>
                          {MUSCLE_GROUP_LABELS[item.muscleGroup]}
                        </Text>

                        {!!lastText && (
                          <Text style={styles.rowLastSet} numberOfLines={1}>
                            {lastText}
                          </Text>
                        )}
                      </View>
                    </View>
                  </Pressable>
                );
              }}
            />
          </View>
        )}

        {/* Modals */}
        <ExerciseDetailsModal visible={!!selected} exercise={selected} onClose={() => setSelected(null)} />

        <PickerModal
          visible={musclePickerOpen}
          title="Часть тела"
          options={muscleOptions}
          selectedKey={group}
          onSelect={(k) => setGroup(k as MuscleGroup)}
          onClose={() => setMusclePickerOpen(false)}
        />

        <PickerModal
          visible={scopePickerOpen}
          title="Категория"
          options={scopeOptions}
          selectedKey={scope}
          onSelect={(k) => setScope(k as Scope)}
          onClose={() => setScopePickerOpen(false)}
        />

        <PickerModal
          visible={sortPickerOpen}
          title="Сортировка"
          options={sortOptions}
          selectedKey={sortMode}
          onSelect={(k) => setSortMode(k as SortMode)}
          onClose={() => setSortPickerOpen(false)}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },

  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },

  headerTitle: {
    ...theme.typography.screenTitle,
  },

  newBtnOuter: { borderRadius: 999 },
  newBtn: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  newBtnText: { color: "#1F3FCC", fontWeight: "900" },

  searchBox: {
    height: 44,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    marginBottom: 10,
    gap: 8,
  },
  searchInput: { flex: 1, color: theme.colors.text, fontSize: 16 },

  clearBtn: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 10 },
  clearBtnText: { color: theme.colors.muted, fontSize: 16, fontWeight: "900" },

  filtersRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 0,
  },

  filtersPack: {
    marginLeft: "auto",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },

  chipOuter: { borderRadius: theme.radius.lg },
  chipGrad: {
    height: 33,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    backgroundColor: "transparent",
  },
  chipText: { color: theme.colors.text, fontSize: 14, fontWeight: "900" },

  sortOuter: { borderRadius: theme.radius.lg },
  sortBtn: {
    height: 33,
    width: 44,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  sortIcon: { color: theme.colors.text, fontSize: 16, fontWeight: "900" },

  listWrap: { flex: 1, marginTop: 12 },

  sectionHeader: { paddingVertical: 8 },
  sectionHeaderText: { color: theme.colors.muted, fontSize: 16, fontWeight: "900" },

  row: { flexDirection: "row", alignItems: "center", paddingVertical: 12 },

  thumbWrap: {
    width: 44,
    height: 44,
    borderRadius: 10,
    overflow: "hidden",
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginRight: 12,
  },
  thumbImg: { width: "100%", height: "100%" },
  thumbFallback: { flex: 1, backgroundColor: theme.colors.card },

  rowMid: { flex: 1, minWidth: 0 },

  rowTitle: { color: theme.colors.text, fontSize: 16, fontWeight: "900" },

  rowMeta: {
    flexDirection: "row",
    alignItems: "baseline",
    marginTop: 3,
  },
  rowSubtitle: {
    flex: 1,
    color: theme.colors.subtext,
    fontSize: 13,
    fontWeight: "800",
    opacity: 0.9,
  },
  rowLastSet: {
    marginLeft: 10,
    color: theme.colors.subtext,
    fontSize: 12,
    fontWeight: "800",
    opacity: 0.85,
  },

  sep: { height: 1, backgroundColor: theme.colors.mutedBorder },

  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: theme.spacing(2),
    gap: 10,
  },
  error: { color: theme.colors.danger, fontWeight: "900", textAlign: "center" },

  emptyTitle: { fontSize: 18, fontWeight: "900", color: theme.colors.text },
  emptySub: { marginTop: 6, color: theme.colors.subtext, textAlign: "center", fontWeight: "800" },

  primaryBtn: {
    marginTop: 14,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radius.lg,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  primaryBtnText: { color: "white", fontWeight: "900" },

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

  pBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
  },
  pCard: {
    width: "100%",
    maxWidth: 520,
    backgroundColor: theme.colors.bg,
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 14,
  },
  pTitle: { color: theme.colors.text, fontSize: 16, fontWeight: "900", marginBottom: 10 },
  pRow: {
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: 8,
  },
  pRowActive: {
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.primarySoft,
  },
  pRowText: { color: theme.colors.text, fontSize: 14, fontWeight: "800" },
  pRowTextActive: { color: theme.colors.primary, fontWeight: "900" },
  pCloseBtn: {
    marginTop: 6,
    borderRadius: theme.radius.lg,
    paddingVertical: 12,
    alignItems: "center",
    backgroundColor: theme.colors.chipBg,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  pCloseText: { color: theme.colors.text, fontWeight: "900" },
});
