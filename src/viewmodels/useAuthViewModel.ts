import React from "react";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
} from "@react-native-firebase/auth";
import { auth } from "../firebase/firebase";

type Mode = "login" | "signup";

export function useAuthViewModel() {
  const [mode, setMode] = React.useState<Mode>("login");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const toggleMode = () => {
    setError(null);
    setMode((m) => (m === "login" ? "signup" : "login"));
  };

  const submit = async () => {
    setError(null);

    const e = email.trim();
    const p = password;

    if (!e) return setError("Введите email");
    if (p.length < 6) return setError("Пароль минимум 6 символов");

    try {
      setLoading(true);
      if (mode === "login") {
        await signInWithEmailAndPassword(auth, e, p);
      } else {
        await createUserWithEmailAndPassword(auth, e, p);
      }
    } catch (err: any) {
      setError(err?.message ?? "Ошибка авторизации");
    } finally {
      setLoading(false);
    }
  };

  return { mode, email, password, loading, error, setEmail, setPassword, toggleMode, submit };
}