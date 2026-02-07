import React from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { CompositeScreenProps } from "@react-navigation/native";
import { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import { NativeStackScreenProps } from "@react-navigation/native-stack";

import { theme } from "../theme/theme";
import { RootStackParamList, TabsParamList } from "../navigation/types";
import { useTemplatesViewModel } from "../viewmodels/useTemplatesViewModel";
import { Screen } from "../components/Screen";
import { ScreenList } from "../components/ScreenList";

import { GradientChipButton } from "../components/GradientChipButton";
import { GradientButton } from "../components/GradientButton";

type Props = CompositeScreenProps<
  BottomTabScreenProps<TabsParamList, "Workouts">,
  NativeStackScreenProps<RootStackParamList>
>;

export default function WorkoutsScreen({ navigation }: Props) {
  const { loading, error, templates, remove } = useTemplatesViewModel();

  const onStartEmpty = () => {
    navigation.navigate("StartWorkout");
  };

  const onOpenTemplateWorkout = (templateId: string) => {
    navigation.navigate("StartWorkoutFromTemplate", { templateId });
  };

  const onDeleteTemplate = (templateId: string) => {
    Alert.alert("Удалить шаблон?", "Шаблон будет удалён навсегда.", [
      { text: "Отмена", style: "cancel" },
      {
        text: "Удалить",
        style: "destructive",
        onPress: async () => {
          try {
            await remove(templateId);
          } catch {
            Alert.alert("Ошибка", "Не удалось удалить шаблон");
          }
        },
      },
    ]);
  };

  return (
    <Screen edges={["top"]} style={styles.screen}>
      <Text style={styles.headerTitle}>Тренировки</Text>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" />
          <Text style={styles.muted}>Загрузка…</Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.errorTitle}>Ошибка</Text>
          <Text style={styles.muted}>{error}</Text>
        </View>
      ) : (
        <ScreenList
          data={templates}
          keyExtractor={(item) => item.id}
          extraBottom={12}
          contentContainerStyle={styles.listContent}
          ListHeaderComponent={
            <View style={{ gap: 14 }}>
              <View style={styles.card}>
                <Text style={styles.blockTitle}>Быстрый старт</Text>

                <GradientButton
                  title="Начать пустую тренировку"
                  icon="+"
                  onPress={onStartEmpty}
                />

                <Text style={styles.hint}>
                  История тренировок находится во вкладке «История».
                </Text>
              </View>

              <View style={styles.sectionRow}>
                <Text style={styles.sectionTitle}>Шаблоны</Text>

                <View style={styles.addTemplateWrap}>
                  <GradientChipButton
                    title="+ Шаблон"
                    onPress={() => navigation.navigate("CreateTemplate")}
                  />
                </View>
              </View>

              {templates.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyTitle}>Пока нет шаблонов</Text>
                  <Text style={styles.mutedSmall}>
                    Нажми «+ Шаблон», чтобы создать первый.
                  </Text>
                </View>
              ) : null}
            </View>
          }
          renderItem={({ item }) => {
            const exercisesCount = item.exerciseIds?.length ?? 0;
            const setsCount = item.sets?.length ?? 0;

            return (
              <Pressable
                style={({ pressed }) => [
                  styles.templateCard,
                  pressed && { opacity: 0.9 },
                ]}
                onPress={() => onOpenTemplateWorkout(item.id)}
                onLongPress={() => onDeleteTemplate(item.id)}
                delayLongPress={400}
              >
                <Text style={styles.templateTitle} numberOfLines={1}>
                  {item.title}
                </Text>

                <Text style={styles.templateMeta}>
                  упражнений: {exercisesCount} • сетов: {setsCount}
                </Text>

                <Text style={styles.templateHint}>
                  Нажми — начать • Удерживай — удалить
                </Text>
              </Pressable>
            );
          }}
          ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
          showsVerticalScrollIndicator={false}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: theme.colors.bg },

  headerTitle: {
    ...theme.typography.screenTitle,
    marginBottom: 12,
  },

  // ❗️ВАЖНО: тут НЕ должно быть paddingBottom,
  // потому что его добавляет ScreenList (tabBarHeight + safeArea)
  listContent: {
    paddingTop: 0,
  },

  card: {
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.xl,
    padding: 14,
    gap: 10,
  },

  blockTitle: {
    ...theme.typography.blockTitle,
  },

  hint: { color: theme.colors.subtext, fontSize: 12, fontWeight: "800" },

  sectionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionTitle: { ...theme.typography.blockTitle },

  addTemplateWrap: {
    marginBottom: 10,
  },

  templateCard: {
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.xl,
    padding: 14,
    gap: 6,
  },
  templateTitle: { color: theme.colors.text, fontSize: 16, fontWeight: "900" },
  templateMeta: { color: theme.colors.subtext, fontSize: 12, fontWeight: "800" },
  templateHint: {
    color: theme.colors.subtext,
    fontSize: 12,
    fontWeight: "700",
    opacity: 0.9,
  },

  emptyCard: {
    backgroundColor: theme.colors.card,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.xl,
    padding: 14,
    gap: 6,
  },
  emptyTitle: { color: theme.colors.text, fontSize: 15, fontWeight: "900" },
  mutedSmall: { color: theme.colors.subtext, fontSize: 12, fontWeight: "800" },

  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8 },
  muted: { color: theme.colors.subtext, fontWeight: "800" },
  errorTitle: { fontSize: 18, fontWeight: "900", color: theme.colors.text },
});
