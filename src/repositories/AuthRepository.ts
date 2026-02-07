// src/repositories/AuthRepository.ts
import auth, { type FirebaseAuthTypes } from "@react-native-firebase/auth";

export interface IAuthRepository {
  signIn(email: string, password: string): Promise<FirebaseAuthTypes.User>;
  signUp(email: string, password: string): Promise<FirebaseAuthTypes.User>;
  signOut(): Promise<void>;
}

export class FirebaseAuthRepository implements IAuthRepository {
  async signIn(email: string, password: string): Promise<FirebaseAuthTypes.User> {
    const cred = await auth().signInWithEmailAndPassword(email.trim(), password);
    return cred.user;
  }

  async signUp(email: string, password: string): Promise<FirebaseAuthTypes.User> {
    const cred = await auth().createUserWithEmailAndPassword(email.trim(), password);
    return cred.user;
  }

  async signOut(): Promise<void> {
    await auth().signOut();
  }
}

const AuthRepository = { FirebaseAuthRepository };
export default AuthRepository;
