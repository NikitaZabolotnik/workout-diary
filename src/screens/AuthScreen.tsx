// src/screens/AuthScreen.tsx
import React from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useAuthViewModel } from "../viewmodels/useAuthViewModel";
import { Screen } from "../components/Screen";
import { GradientButton } from "../components/GradientButton";


const BLUE = "#2F6BFF";
const BG = "#F3F7FF";

export default function AuthScreen() {
  const vm = useAuthViewModel();

  const isLogin = vm.mode === "login";

  const title = isLogin ? "FitTrack" : "Создание аккаунта";
  const subtitle = isLogin
    ? "Отслеживайте прогресс силовых тренировок"
    : "Создайте аккаунт, чтобы сохранять тренировки и синхронизировать данные";

  const primaryText = isLogin ? "Войти" : "Зарегистрироваться";
  const switchText = isLogin
    ? "Нет аккаунта? Зарегистрироваться"
    : "Уже есть аккаунт? Войти";

  return (
    <Screen style={styles.screen} edges={["top"]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        // небольшой отступ, чтобы карточку не подпирало вплотную
        keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 24}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.card}>
            <Image
              source={require("../../assets/app-icon.png")}
              style={styles.logoImage}
              resizeMode="contain"
            />

            <Text style={styles.title}>{title}</Text>
            <Text style={styles.subtitle}>{subtitle}</Text>

            <Text style={styles.label}>Электронная почта</Text>
            <TextInput
              value={vm.email}
              onChangeText={vm.setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder="example@mail.com"
              style={styles.input}
              returnKeyType="next"
            />

            <Text style={styles.label}>Пароль</Text>
            <TextInput
              value={vm.password}
              onChangeText={vm.setPassword}
              placeholder="Введите пароль"
              secureTextEntry
              style={styles.input}
              returnKeyType="done"
              onSubmitEditing={vm.submit}
            />

            {/* ✅ Валидация / ошибка */}
            {vm.error ? <Text style={styles.error}>{translateAuthError(vm.error)}</Text> : null}

           <GradientButton
              title={primaryText}
              onPress={vm.submit}
              loading={vm.loading}
              disabled={vm.loading}
              style={styles.loginBtn}
            />

            <TouchableOpacity onPress={vm.toggleMode} style={styles.linkWrap} activeOpacity={0.8}>
              <Text style={styles.link}>{switchText}</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

/**
 * Простая локализация ошибок Firebase / Auth VM
 * (без i18n, но уже по-человечески)
 */
function translateAuthError(error: string): string {
  const e = error.toLowerCase();

  if (e.includes("invalid-email")) return "Некорректный формат электронной почты";
  if (e.includes("user-not-found")) return "Пользователь с такой почтой не найден";
  if (e.includes("wrong-password")) return "Неверный пароль";
  if (e.includes("email-already-in-use")) return "Аккаунт с такой почтой уже существует";
  if (e.includes("weak-password")) return "Пароль слишком простой (минимум 6 символов)";

  return "Ошибка авторизации. Проверьте введённые данные";
}

const styles = StyleSheet.create({
  loginBtn: {
  marginTop: 16,
},
  screen: {
    backgroundColor: BG,
    paddingHorizontal: 18,
    paddingTop: 18,
  },

  // ✅ Важно: центрируем карточку, но оставляем возможность скролла при клавиатуре
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    paddingBottom: 18,
  },

  card: {
    backgroundColor: "white",
    borderRadius: 18,
    padding: 18,
  },

  logoImage: {
    width: 72,
    height: 72,
    alignSelf: "center",
    marginTop: 8,
    marginBottom: 12,
    borderRadius: 16,
    shadowColor: "#0f0fe0",
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 30,
  },

  title: {
    fontSize: 28,
    fontWeight: "700",
    textAlign: "center",
    marginBottom: 6,
  },
  subtitle: {
    textAlign: "center",
    color: "#667085",
    marginBottom: 18,
  },

  label: {
    fontWeight: "600",
    marginBottom: 6,
    marginTop: 10,
  },

  input: {
    height: 46,
    borderRadius: 12,
    backgroundColor: "#F2F4F7",
    paddingHorizontal: 12,
  },

  error: {
    color: "#D92D20",
    marginTop: 10,
    fontWeight: "600",
  },

  primaryBtn: {
    height: 48,
    borderRadius: 12,
    backgroundColor: BLUE,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 16,
  },
  primaryBtnText: { color: "white", fontWeight: "700" },

  linkWrap: { marginTop: 14, alignItems: "center" },
  link: { color: BLUE, fontWeight: "600" },
});