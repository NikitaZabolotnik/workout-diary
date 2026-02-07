// src/navigation/AppTabs.tsx
import React from "react";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import WorkoutsScreen from "../screens/WorkoutsScreen";
import ExercisesScreen from "../screens/ExercisesScreen";
import ProfileScreen from "../screens/ProfileScreen";
import HistoryScreen from "../screens/HistoryScreen";
import { TabsParamList } from "./types";
import { theme } from "../theme/theme";

const Tab = createBottomTabNavigator<TabsParamList>();

export default function AppTabs() {
  const insets = useSafeAreaInsets();

  const baseHeight = 58; // “нормальная” высота таббара без safe area

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarHideOnKeyboard: true,

        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.muted,

        // ✅ главное: высота + padding с учетом нижнего inset
        tabBarStyle: {
          backgroundColor: "#fff",
          borderTopColor: theme.colors.border,
          borderTopWidth: 1,

          height: baseHeight + insets.bottom,
          paddingBottom: Math.max(insets.bottom, 6),
          paddingTop: 6,
        },

        tabBarItemStyle: {
          justifyContent: "center",
          alignItems: "center",
        },

        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "800",
          marginTop: 2,
        },

        tabBarIcon: ({ color, focused }) => {
          let iconName: keyof typeof MaterialCommunityIcons.glyphMap;

          switch (route.name) {
            case "History":
              iconName = "history";
              break;
            case "Workouts":
              iconName = focused ? "play-circle" : "play-circle-outline";
              break;
            case "Exercises":
              iconName = "dumbbell";
              break;
            case "Profile":
              iconName = focused ? "account" : "account-outline";
              break;
            default:
              iconName = "circle-outline";
          }

          return <MaterialCommunityIcons name={iconName} size={22} color={color} />;
        },
      })}
    >
      <Tab.Screen name="History" component={HistoryScreen} options={{ title: "История" }} />
      <Tab.Screen name="Workouts" component={WorkoutsScreen} options={{ title: "Тренировки" }} />
      <Tab.Screen name="Exercises" component={ExercisesScreen} options={{ title: "Упражнения" }} />
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ title: "Профиль" }} />
    </Tab.Navigator>
  );
}
