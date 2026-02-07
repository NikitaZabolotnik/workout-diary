// src/firebase/firebase.ts
import rnAuth from "@react-native-firebase/auth";
import rnFirestore from "@react-native-firebase/firestore";

// Экспортируем сразу то, что используем в приложении
export const auth = rnAuth();
export const db = rnFirestore();
