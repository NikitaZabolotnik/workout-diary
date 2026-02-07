// src/screens/CreateTemplateScreen.tsx
import React from "react";
import {
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  ScrollView,
} from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { LinearGradient } from "expo-linear-gradient";

import { RootStackParamList } from "../navigation/types";
import { useAuth } from "../context/AuthContext";
import ExercisesRepo from "../repositories/ExercisesRepository";
import TemplatesRepo from "../repositories/TemplatesRepository";
import type { Exercise } from "../models/Exercise";
import { theme } from "../theme/theme";
import ExercisePickerModal from "../components/templates/ExercisePickerModal";
import { Screen } from "../components/Screen";

import PrimaryGradientButton from "../components/PrimaryGradientButton";
import SaveButton from "../components/SaveButton";

type Props = NativeStackScreenProps<RootStackParamList, "CreateTemplate">;

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const id = setTimeout(() => reject(new Error("timeout")), ms);
    p.then(
      (v) => {
        clearTimeout(id);
        resolve(v);
      },
      (e) => {
        clearTimeout(id);
        reject(e);
      }
    );
  });
}

export default function CreateTemplateScreen({ navigation }: Props) {
  const { user } = useAuth();
  const uid = user?.uid ?? null;

  const exercisesRepo = React.useMemo(
    () => new ExercisesRepo.FirestoreExercisesRepository(),
    []
  );
  const templatesRepo = React.useMemo(
    () => new TemplatesRepo.FirestoreTemplatesRepository(),
    []
  );

  const [title, setTitle] = React.useState("");
  const [note, setNote] = React.useState("");

  const [allExercises, setAllExercises] = React.useState<Exercise[]>([]);
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);

  const [pickerOpen, setPickerOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  const mountedRef = React.useRef(true);
  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  React.useEffect(() => {
    if (!uid) return;
    const unsub = exercisesRepo.subscribe(
      uid,
      (list) => setAllExercises(list),
      (e) => console.log("Exercises subscribe (template) error:", e)
    );
    return () => unsub?.();
  }, [uid, exercisesRepo]);

  const selectedExercises = React.useMemo(() => {
    const map = new Map(allExercises.map((e) => [e.id, e] as const));
    return selectedIds.map((id) => map.get(id)).filter(Boolean) as Exercise[];
  }, [selectedIds, allExercises]);

  const addExercise = (ex: Exercise) => {
    setSelectedIds((prev) => (prev.includes(ex.id) ? prev : [...prev, ex.id]));
    setPickerOpen(false);
  };

  const removeExercise = (id: string) => {
    setSelectedIds((prev) => prev.filter((x) => x !== id));
  };

  const save = async () => {
    if (!uid) {
      Alert.alert("Ошибка", "Нужно войти в аккаунт");
      return;
    }

    const t = title.trim();
    if (!t) {
      Alert.alert("Ошибка", "Введите название шаблона");
      return;
    }

    if (selectedIds.length === 0) {
      Alert.alert("Ошибка", "Добавьте хотя бы одно упражнение");
      return;
    }

    if (saving) return;

    try {
      setSaving(true);

      // В офлайне иногда промис может “ждать сеть”.
      // Нам важнее UX: локально оно всё равно запишется в очередь.
      // Поэтому ставим таймаут-страховку.
      await withTimeout(
        templatesRepo.create(uid, {
          title: t,
          note: note.trim(),
          exerciseIds: selectedIds,
          sets: [],
        } as any),
        2500
      );

      navigation.goBack();
    } catch (e: any) {
      // Если это таймаут — всё равно уходим назад:
      // запись могла успешно попасть в локальную очередь (и потом синхнется).
      if (String(e?.message ?? "").includes("timeout")) {
        navigation.goBack();
        return;
      }

      console.log("Create template error:", e?.message ?? e);
      Alert.alert("Ошибка", "Не удалось сохранить шаблон");
    } finally {
      if (mountedRef.current) setSaving(false);
    }
  };

  return (
    <Screen style={{ paddingHorizontal: 0 }}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topRow}>
          <Pressable
            onPress={() => navigation.goBack()}
            hitSlop={12}
            style={styles.backBtnWrap}
            disabled={saving}
          >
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

        <Text style={styles.h1}>Создать шаблон</Text>

        <Text style={styles.label}>Название шаблона</Text>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="Например: Грудь + трицепс"
          placeholderTextColor={theme.colors.muted}
          style={styles.input}
          editable={!saving}
        />

        <Text style={styles.label}>Заметка</Text>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="Необязательно"
          placeholderTextColor={theme.colors.muted}
          style={[styles.input, styles.noteInput]}
          multiline
          editable={!saving}
        />

        <View style={styles.blockHeader}>
          <Text style={styles.label}>Упражнения</Text>

          <PrimaryGradientButton
            title="Добавить упражнения"
            onPress={() => setPickerOpen(true)}
            disabled={saving}
          />
        </View>

        {selectedExercises.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>Упражнения не добавлены</Text>
          </View>
        ) : (
          <View style={{ marginTop: 10, gap: 10 }}>
            {selectedExercises.map((ex) => (
              <View key={ex.id} style={styles.exerciseRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.exerciseTitle}>{ex.name}</Text>
                  <Text style={styles.exerciseSub}>{ex.muscleGroup}</Text>
                </View>

                <Pressable
                  onPress={() => removeExercise(ex.id)}
                  hitSlop={10}
                  style={styles.removeBtn}
                  disabled={saving}
                >
                  <Text style={styles.removeText}>Удалить</Text>
                </Pressable>
              </View>
            ))}
          </View>
        )}

        <View style={{ marginTop: 18 }}>
          <SaveButton onPress={save} loading={saving} disabled={saving} />
        </View>
      </ScrollView>

      <ExercisePickerModal
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        items={allExercises}
        selectedIds={selectedIds}
        onPick={addExercise}
        uid={uid}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingBottom: 24 },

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

  h1: { fontSize: 22, fontWeight: "900", color: theme.colors.text, marginBottom: 6 },

  label: { color: theme.colors.text, fontWeight: "800", marginBottom: 6, marginTop: 12 },

  input: {
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.lg,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: theme.colors.text,
  },

  noteInput: { minHeight: 54, maxHeight: 90, textAlignVertical: "top" },

  blockHeader: { marginTop: 14, gap: 10 },

  emptyBox: {
    marginTop: 10,
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.xl,
    padding: 12,
  },
  emptyText: { color: theme.colors.subtext, fontWeight: "700" },

  exerciseRow: {
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.xl,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  exerciseTitle: { color: theme.colors.text, fontWeight: "900" },
  exerciseSub: { color: theme.colors.subtext, marginTop: 2, fontWeight: "700", fontSize: 12 },

  removeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.chipBg,
  },
  removeText: { color: theme.colors.danger ?? "#b00020", fontWeight: "900" },
});
