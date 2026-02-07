import React from "react";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import AppTabs from "./AppTabs";
import AuthNavigator from "./AuthNavigator";
import { RootStackParamList } from "./types";
import { useAuth } from "../context/AuthContext";

import WorkoutDetailsScreen from "../screens/WorkoutDetailsScreen";
import CreateTemplateScreen from "../screens/CreateTemplateScreen";
import TemplateDetailsScreen from "../screens/TemplateDetailsScreen";
import CreateExerciseScreen from "../screens/CreateExerciseScreen";
import StartWorkoutFromTemplateScreen from "../screens/StartWorkoutFromTemplateScreen";
import StartWorkoutScreen from "../screens/StartWorkoutScreen";

import { theme } from "../theme/theme";

const Stack = createNativeStackNavigator<RootStackParamList>();

function Splash() {
  return (
    <View style={styles.splash}>
      <ActivityIndicator size="large" />
      <Text style={styles.splashText}>Загрузка…</Text>
    </View>
  );
}

export default function RootNavigator() {
  const { user, initializing } = useAuth();

  // ✅ НИКОГДА не возвращаем null — иначе получишь "пустоту"
  // и пользователь думает что приложение зависло.
  if (initializing) {
    return (
      <NavigationContainer>
        <Splash />
      </NavigationContainer>
    );
  }

  return (
    <NavigationContainer>
      {user ? (
        <Stack.Navigator
          screenOptions={{
            headerShown: false,
          }}
        >
          <Stack.Screen name="Tabs" component={AppTabs} />

          <Stack.Screen name="WorkoutDetails" component={WorkoutDetailsScreen} />
          <Stack.Screen name="CreateTemplate" component={CreateTemplateScreen} />
          <Stack.Screen name="TemplateDetails" component={TemplateDetailsScreen} />

          {/* ✅ ОТКРЫВАЕМ КАК ОКНО/МОДАЛКУ ПОВЕРХ */}
          <Stack.Screen
            name="CreateExercise"
            component={CreateExerciseScreen}
            options={{
              presentation: "transparentModal",
              animation: "fade",
              contentStyle: { backgroundColor: "transparent" },
            }}
          />

          <Stack.Screen name="StartWorkout" component={StartWorkoutScreen} />
          <Stack.Screen
            name="StartWorkoutFromTemplate"
            component={StartWorkoutFromTemplateScreen}
          />
        </Stack.Navigator>
      ) : (
        <AuthNavigator />
      )}
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.colors.bg,
    padding: 16,
    gap: 10,
  },
  splashText: {
    color: theme.colors.subtext,
    fontWeight: "800",
  },
});