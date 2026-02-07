// src/components/templates/ExercisePickerModal.tsx
import React from "react";
import {
  FlatList,
  Keyboard,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  ScrollView,
  type DimensionValue,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image as ExpoImage } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { Exercise } from "../../models/Exercise";
import { theme } from "../../theme/theme";

type Category = "all" | "mine" | "public";
type SortMode = "nameAsc" | "nameDesc" | "muscleGroup";

type MuscleKey =
  | "all"
  | "chest"
  | "back"
  | "legs"
  | "shoulders"
  | "biceps"
  | "triceps"
  | "abs";

const MUSCLE_LABELS: Record<Exclude<MuscleKey, "all">, string> = {
  chest: "Грудь",
  back: "Спина",
  legs: "Ноги",
  shoulders: "Плечи",
  biceps: "Бицепс",
  triceps: "Трицепс",
  abs: "Пресс",
};

const CATEGORY_LABEL: Record<Category, string> = {
  all: "Люб. категория",
  mine: "Мои",
  public: "Публичные",
};

function muscleToRu(muscle?: string | null) {
  const k = String(muscle ?? "").toLowerCase() as Exclude<MuscleKey, "all">;
  return (MUSCLE_LABELS as any)[k] ?? (muscle ? String(muscle) : "");
}

function normalizeName(name: string) {
  return name.trim().replace(/\s+/g, " ");
}

/** Picker modal — копия из ExercisesScreen (стили тоже) */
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

/** Градиентный чип фиксированной ширины — 1:1 с ExercisesScreen */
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

export default function ExercisePickerModal({
  visible,
  onClose,
  items,
  selectedIds,
  onPick,
  uid,
}: {
  visible: boolean;
  onClose: () => void;
  items: Exercise[];
  selectedIds: string[];
  onPick: (exercise: Exercise) => void;
  uid: string | null;
}) {
  const insets = useSafeAreaInsets();

  const [query, setQuery] = React.useState("");
  const [group, setGroup] = React.useState<MuscleKey>("all");
  const [category, setCategory] = React.useState<Category>("all");
  const [sortMode, setSortMode] = React.useState<SortMode>("nameAsc");

  const [musclePickerOpen, setMusclePickerOpen] = React.useState(false);
  const [scopePickerOpen, setScopePickerOpen] = React.useState(false);
  const [sortPickerOpen, setSortPickerOpen] = React.useState(false);

  React.useEffect(() => {
    if (!visible) {
      setQuery("");
      setGroup("all");
      setCategory("all");
      setSortMode("nameAsc");
      setMusclePickerOpen(false);
      setScopePickerOpen(false);
      setSortPickerOpen(false);
      Keyboard.dismiss();
    }
  }, [visible]);

  const clearQuery = () => {
    setQuery("");
    Keyboard.dismiss();
  };

  const isSelected = React.useCallback(
    (id: string) => selectedIds.includes(id),
    [selectedIds]
  );

  const filtered = React.useMemo(() => {
    const q = normalizeName(query).toLowerCase();

    const list = (items ?? []).filter((x) => {
      const isMine = uid ? x.ownerId === uid : false;
      const isPublic = x.isPublic === true && (x.ownerId === null || x.ownerId === undefined);

      const okCategory = category === "all" ? true : category === "mine" ? isMine : isPublic;
      const okQuery = !q || String(x.name ?? "").toLowerCase().includes(q);
      const okGroup = group === "all" || String(x.muscleGroup ?? "").toLowerCase() === group;

      return okCategory && okQuery && okGroup;
    });

    if (sortMode === "nameAsc" || sortMode === "nameDesc") {
      list.sort((a, b) => {
        const cmp = String(a.name ?? "").localeCompare(String(b.name ?? ""), "ru", {
          sensitivity: "base",
        });
        return sortMode === "nameAsc" ? cmp : -cmp;
      });
    } else {
      list.sort((a, b) => {
        const am = muscleToRu(a.muscleGroup);
        const bm = muscleToRu(b.muscleGroup);
        const c = am.localeCompare(bm, "ru", { sensitivity: "base" });
        if (c !== 0) return c;
        return String(a.name ?? "").localeCompare(String(b.name ?? ""), "ru", { sensitivity: "base" });
      });
    }

    return list;
  }, [items, query, group, category, uid, sortMode]);

  const muscleLabel = group === "all" ? "Любая часть тела" : MUSCLE_LABELS[group as Exclude<MuscleKey, "all">];

  const showEmpty = filtered.length === 0;

  const muscleOptions = React.useMemo(
    () => [
      { key: "all", label: "Любая часть тела" },
      { key: "chest", label: "Грудь" },
      { key: "back", label: "Спина" },
      { key: "legs", label: "Ноги" },
      { key: "shoulders", label: "Плечи" },
      { key: "biceps", label: "Бицепс" },
      { key: "triceps", label: "Трицепс" },
      { key: "abs", label: "Пресс" },
    ],
    []
  );

  const categoryOptions = React.useMemo(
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

  const renderEmpty = () => {
    return (
      <View style={styles.emptyWrap}>
        <Text style={styles.emptyTitle}>Ничего не найдено</Text>
        <Text style={styles.emptyText}>
          Если ты без интернета и это первый запуск, список упражнений может быть пустым —
          упражнения появятся после того, как они однажды загрузятся в кэш.
        </Text>
      </View>
    );
  };

  return (
    <>
      <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
        <Pressable style={styles.backdrop} onPress={onClose}>
          <Pressable
            style={[
              styles.card,
              // ✅ чтобы контент не уходил под навигацию
              { paddingBottom: Math.max(insets.bottom, 12) },
            ]}
            onPress={() => {}}
            onPressIn={(e) => e.stopPropagation?.()}
          >
            {/* Header */}
            <View style={styles.topRow}>
              <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
                <Text style={styles.closeText}>✕</Text>
              </Pressable>
              <Text style={styles.title}>Добавить упражнения</Text>
              <View style={{ width: 36 }} />
            </View>

            {/* Search — как в ExercisesScreen */}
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
                autoCorrect={false}
                autoCapitalize="none"
              />

              {query.trim().length > 0 ? (
                <Pressable onPress={clearQuery} hitSlop={10} style={styles.clearBtn}>
                  <Text style={styles.clearBtnText}>✕</Text>
                </Pressable>
              ) : null}
            </LinearGradient>

            {/* Filters row — выравнивание 1:1 */}
            <View style={styles.filtersRow}>
              <View style={styles.filtersPack}>
                <GradientChip text={muscleLabel} onPress={() => setMusclePickerOpen(true)} width={173} />
                <GradientChip
                  text={CATEGORY_LABEL[category]}
                  onPress={() => setScopePickerOpen(true)}
                  width={146}
                />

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

            {/* List */}
            <FlatList
              data={filtered}
              keyExtractor={(x) => x.id}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={[
                { paddingBottom: Math.max(insets.bottom, 12) + 14 },
                showEmpty && { flexGrow: 1 },
              ]}
              ItemSeparatorComponent={() => <View style={styles.sep} />}
              ListEmptyComponent={renderEmpty}
              renderItem={({ item }) => {
                const selected = isSelected(item.id);
                const thumbUrl = (item as any).thumbnailUrl as string | undefined;

                return (
                  <Pressable
                    onPress={() => {
                      if (!selected) onPick(item);
                    }}
                    style={({ pressed }) => [styles.row, pressed && { opacity: 0.65 }]}
                  >
                    <View style={styles.thumbWrap}>
                      {thumbUrl ? (
                        <ExpoImage
                          source={{ uri: thumbUrl }}
                          style={styles.thumbImg}
                          contentFit="cover"
                          cachePolicy="disk"
                          transition={120}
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
                          {muscleToRu(item.muscleGroup)}
                        </Text>
                      </View>
                    </View>

                    {selected ? (
                      <Text style={styles.selectedMark}>✓</Text>
                    ) : (
                      <Text style={styles.addMark}>＋</Text>
                    )}
                  </Pressable>
                );
              }}
            />
          </Pressable>
        </Pressable>
      </Modal>

      {/* Pickers */}
      <PickerModal
        visible={musclePickerOpen}
        title="Часть тела"
        options={muscleOptions}
        selectedKey={group}
        onSelect={(k) => setGroup(k as MuscleKey)}
        onClose={() => setMusclePickerOpen(false)}
      />

      <PickerModal
        visible={scopePickerOpen}
        title="Категория"
        options={categoryOptions}
        selectedKey={category}
        onSelect={(k) => setCategory(k as Category)}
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
    </>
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
    maxHeight: "90%",
  },

  topRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 10,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.chipBg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  closeText: { color: theme.colors.text, fontSize: 16, fontWeight: "900" },
  title: { flex: 1, color: theme.colors.text, fontSize: 16, fontWeight: "900" },

  // ✅ Search — 1:1 с ExercisesScreen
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

  // ✅ Filters row — 1:1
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

  // ✅ List row — делаем как в ExercisesScreen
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

  selectedMark: { color: theme.colors.primary, fontSize: 18, fontWeight: "900" },
  addMark: { color: theme.colors.subtext, fontSize: 18, fontWeight: "900" },

  sep: { height: 1, backgroundColor: theme.colors.mutedBorder },

  emptyWrap: {
    flex: 1,
    paddingVertical: 26,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  emptyTitle: { color: theme.colors.text, fontWeight: "900", fontSize: 16 },
  emptyText: {
    color: theme.colors.subtext,
    fontWeight: "700",
    textAlign: "center",
    lineHeight: 18,
    paddingHorizontal: 12,
  },

  // ✅ Picker styles — 1:1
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
