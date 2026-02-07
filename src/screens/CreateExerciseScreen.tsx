// src/screens/CreateExerciseScreen.tsx
import React from "react";
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { RootStackParamList } from "../navigation/types";
import { useAuth } from "../context/AuthContext";
import ExercisesRepo from "../repositories/ExercisesRepository";
import { theme } from "../theme/theme";
import SaveExerciseButton from "../components/SaveButton";

// ✅ Храним ключи так же, как в Firestore: lowercase
const GROUPS = [
  "chest",
  "back",
  "legs",
  "shoulders",
  "biceps",
  "triceps",
  "abs",
] as const;
type GroupKey = (typeof GROUPS)[number];

const GROUP_LABEL: Record<GroupKey, string> = {
  chest: "Грудь",
  back: "Спина",
  legs: "Ноги",
  shoulders: "Плечи",
  biceps: "Бицепс",
  triceps: "Трицепс",
  abs: "Пресс",
};

type Props = NativeStackScreenProps<RootStackParamList, "CreateExercise">;

export default function CreateExerciseScreen({ navigation }: Props) {
  const { user } = useAuth();
  const uid = user?.uid;

  const repo = React.useMemo(
    () => new ExercisesRepo.FirestoreExercisesRepository(),
    []
  );

  const [name, setName] = React.useState("");
  const [group, setGroup] = React.useState<GroupKey>("chest");

  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const savingRef = React.useRef(false);
  const mountedRef = React.useRef(true);

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const canSave = name.trim().length >= 2 && !saving;

  // ✅ ВАЖНО: close ВСЕГДА доступен.
  // Если пользователь нажал закрыть во время "saving" — просто закрываем.
  const close = () => {
    navigation.goBack();
  };

  const validate = () => {
    if (!uid) return "Пользователь не авторизован";
    const n = name.trim();
    if (n.length < 2) return "Название слишком короткое";
    return null;
  };

  const save = async () => {
    // защита от двойного тапа
    if (savingRef.current) return;

    setError(null);

    const v = validate();
    if (v) {
      setError(v);
      return;
    }

    const n = name.trim();
    const g = group;

    savingRef.current = true;
    setSaving(true);

    // ✅ OFFLINE-FIRST / Optimistic UI:
    // закрываем экран сразу, не дожидаясь сети.
    navigation.goBack();

    try {
      await repo.create(uid!, {
        name: n,
        muscleGroup: g, // ✅ lowercase как в БД
      });
    } catch (e: any) {
      console.log("CreateExercise error:", e?.message ?? e);

      // Экран уже закрыт. Можем только показать Alert (он всё равно появится).
      Alert.alert(
        "Ошибка",
        "Не удалось создать упражнение. Если вы офлайн — проверь соединение позже."
      );
    } finally {
      savingRef.current = false;
      if (mountedRef.current) setSaving(false);
    }
  };

  return (
    <View style={styles.root}>
      {/* Backdrop (тап по фону закрывает) */}
      <Pressable style={styles.backdrop} onPress={close} />

      {/* Sheet */}
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 10 : 0}
        style={styles.kav}
      >
        <View style={styles.sheet}>
          {/* Header: X + title + Save */}
          <View style={styles.sheetHeader}>
            <Pressable onPress={close} hitSlop={10} style={styles.iconBtn}>
              <Text style={styles.iconText}>✕</Text>
            </Pressable>

            <Text style={styles.sheetTitle} numberOfLines={1}>
              Создать нов. упражн.
            </Text>

            <View style={{ flex: 1 }} />

            <Pressable
              onPress={save}
              disabled={!canSave}
              hitSlop={10}
              style={styles.saveBtn}
            >
              <Text style={[styles.saveText, !canSave && styles.saveTextDisabled]}>
                {saving ? "Сохранение…" : "Сохранить"}
              </Text>
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 14 }}
            keyboardShouldPersistTaps="handled"
          >
            {/* Name */}
            <Text style={styles.label}>Название</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Например: Жим лёжа"
              placeholderTextColor={theme.colors.muted}
              style={styles.input}
              autoFocus
              // ✅ не блокируем ввод/закрытие, но можно блокировать редактирование при saving
              editable={!saving}
              returnKeyType="done"
              onSubmitEditing={save}
            />

            {/* Group */}
            <Text style={[styles.label, { marginTop: 16 }]}>Группа мышц</Text>

            <FlatList
              data={GROUPS}
              keyExtractor={(x) => x}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chips}
              renderItem={({ item }) => {
                const active = item === group;

                return (
                  <Pressable
                    onPress={() => setGroup(item)}
                    style={[styles.chip, active && styles.chipActive]}
                    disabled={saving}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {GROUP_LABEL[item]}
                    </Text>
                  </Pressable>
                );
              }}
            />

            {error ? <Text style={styles.error}>{error}</Text> : null}

            {/* Нижняя кнопка-дубль */}
            <View style={{ marginTop: 14 }}>
              <SaveExerciseButton
                onPress={save}
                disabled={!canSave}
                loading={saving}
                title={saving ? "Сохранение…" : "Сохранить"}
              />
            </View>

            <Pressable
              style={styles.secondaryBtn}
              onPress={close}
              // ✅ отмена всегда доступна
            >
              <Text style={styles.secondaryBtnText}>Отмена</Text>
            </Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "transparent",
  },

  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.55)",
  },

  kav: {
    flex: 1,
    justifyContent: "flex-end",
  },

  sheet: {
    marginHorizontal: 12,
    marginBottom: 12,
    backgroundColor: theme.colors.bg,
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 14,
  },

  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },

  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  iconText: {
    color: theme.colors.text,
    fontSize: 18,
    fontWeight: "900",
  },

  sheetTitle: {
    marginLeft: 10,
    color: theme.colors.text,
    fontSize: 18,
    fontWeight: "900",
    maxWidth: "70%",
  },

  saveBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  saveText: {
    color: theme.colors.primary,
    fontSize: 16,
    fontWeight: "900",
  },
  saveTextDisabled: {
    color: theme.colors.muted,
  },

  label: {
    fontSize: 13,
    fontWeight: "900",
    color: theme.colors.text,
    marginBottom: 8,
  },

  input: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.card,
    borderRadius: theme.radius.lg,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: theme.colors.text,
  },

  chips: { gap: 10, paddingTop: 4, paddingBottom: 2 },

  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  chipActive: {
    backgroundColor: theme.colors.primarySoft,
    borderColor: theme.colors.primary,
  },
  chipText: {
    fontWeight: "900",
    fontSize: 13,
    color: theme.colors.text,
  },
  chipTextActive: {
    color: theme.colors.primary,
  },

  error: { marginTop: 10, color: theme.colors.danger, fontWeight: "800" },

  secondaryBtn: {
    marginTop: 10,
    borderRadius: theme.radius.lg,
    paddingVertical: 12,
    alignItems: "center",
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.card,
  },
  secondaryBtnText: { fontWeight: "900", color: theme.colors.text },
});
