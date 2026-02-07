// src/context/AuthContext.tsx
import React from "react";
import type { FirebaseAuthTypes } from "@react-native-firebase/auth";
import { auth } from "../firebase/firebase";

type AuthContextValue = {
  user: FirebaseAuthTypes.User | null;
  initializing: boolean;
};

const AuthContext = React.createContext<AuthContextValue>({
  user: null,
  initializing: true,
});

export const AuthProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [user, setUser] = React.useState<FirebaseAuthTypes.User | null>(null);
  const [initializing, setInitializing] = React.useState(true);

  React.useEffect(() => {
    let alive = true;

    // ✅ страховка: если по каким-то причинам колбэк не придёт — не зависаем навсегда
    const watchdog = setTimeout(() => {
      if (!alive) return;
      setInitializing(false);
    }, 6000);

    const unsub = auth.onAuthStateChanged((u: FirebaseAuthTypes.User | null) => {
      if (!alive) return;
      setUser(u);
      setInitializing(false);
      clearTimeout(watchdog);
    });

    return () => {
      alive = false;
      clearTimeout(watchdog);
      unsub?.();
    };
  }, []);

  return (
    <AuthContext.Provider value={{ user, initializing }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => React.useContext(AuthContext);
