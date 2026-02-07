// src/repositories/ExercisesRepository.ts
import firestore, { FirebaseFirestoreTypes } from "@react-native-firebase/firestore";

import type { Exercise } from "../models/Exercise";
import type { MuscleGroup } from "../models/MuscleGroup";

export type CreateExerciseInput = {
  name: string;
  muscleGroup: Exclude<MuscleGroup, "all">;
  // isPublic намеренно не даём снаружи, потому что rules не позволят сделать true
};

export type UpdateExerciseInput = Partial<CreateExerciseInput>;

export interface ExercisesRepository {
  subscribe(
    uid: string | null | undefined,
    onNext: (items: Exercise[]) => void,
    onError?: (error: unknown) => void
  ): () => void;

  list(uid: string): Promise<Exercise[]>;
  getById(id: string): Promise<Exercise | null>;
  create(uid: string, input: CreateExerciseInput): Promise<string>;
  update(id: string, patch: UpdateExerciseInput): Promise<void>;
  remove(id: string): Promise<void>;
  delete(id: string): Promise<void>;
}

/** ---------------- utils ---------------- */

function normalizeName(name: string) {
  return name.trim().replace(/\s+/g, " ");
}

function normalizeMuscleGroup(v: any): Exclude<MuscleGroup, "all"> {
  const s = String(v ?? "").trim().toLowerCase();

  const allowed = new Set([
    "chest",
    "back",
    "legs",
    "shoulders",
    "biceps",
    "triceps",
    "abs",
  ]);

  if (allowed.has(s)) return s as any;
  return "chest";
}

function tsToNumberMs(ts: any): number {
  if (ts && typeof ts.toDate === "function") return ts.toDate().getTime();
  if (typeof ts === "number") return ts;
  return Date.now();
}

/**
 * RNFirebase typings иногда бывают разными:
 * - snap.exists может быть boolean
 * - или exists() функция
 */
function snapExists(snap: any): boolean {
  const ex = snap?.exists;
  return typeof ex === "function" ? ex.call(snap) : Boolean(ex);
}

function mapDocToExercise(
  d: FirebaseFirestoreTypes.DocumentSnapshot<FirebaseFirestoreTypes.DocumentData>
): Exercise {
  const data: any = d.data() ?? {};

  return {
    id: d.id,
    name: String(data?.name ?? ""),
    muscleGroup: normalizeMuscleGroup(data?.muscleGroup),
    isPublic: Boolean(data?.isPublic ?? false),
    ownerId: data?.ownerId ? String(data.ownerId) : null,
    createdAt: tsToNumberMs(data?.createdAt),

    // ✅ миграция без боли:
    // если у тебя сейчас imageUrl=gif, то используем его как gifUrl
    gifUrl:
      typeof data?.gifUrl === "string"
        ? data.gifUrl
        : typeof data?.imageUrl === "string"
        ? data.imageUrl
        : undefined,

    thumbnailUrl:
      typeof data?.thumbnailUrl === "string" ? data.thumbnailUrl : undefined,

    instructions: Array.isArray(data?.instructions)
      ? data.instructions.map(String)
      : undefined,
  };
}

function exercisesCol() {
  return firestore().collection("exercises");
}

/**
 * Склеиваем:
 * - публичные упражнения
 * - мои упражнения
 * Без дублей по id.
 */
function mergeExercises(mine: Exercise[], pub: Exercise[]): Exercise[] {
  const map = new Map<string, Exercise>();

  // сначала публичные
  pub.forEach((x) => map.set(x.id, x));

  // потом мои (перекрывают при совпадении id)
  mine.forEach((x) => map.set(x.id, x));

  // сортировка: новые сверху
  return Array.from(map.values()).sort((a, b) => b.createdAt - a.createdAt);
}

/** ---------------- repo ---------------- */

export namespace ExercisesRepo {
  export class FirestoreExercisesRepository implements ExercisesRepository {
    subscribe(
      uid: string | null | undefined,
      onNext: (items: Exercise[]) => void,
      onError?: (error: unknown) => void
    ) {
      // ⚠️ Если правила требуют auth даже для public read,
      // то без uid подписки делать нельзя — будет ошибка.
      if (!uid) {
        onNext([]);
        return () => {};
      }

      let lastPublic: Exercise[] = [];
      let lastMine: Exercise[] = [];

      const push = () => onNext(mergeExercises(lastMine, lastPublic));

      const unsubPublic = exercisesCol()
        .where("isPublic", "==", true)
        .orderBy("name", "asc")
        .onSnapshot(
          (snap) => {
            lastPublic = snap.docs.map(mapDocToExercise);
            push();
          },
          (err) => onError?.(err)
        );

      const unsubMine = exercisesCol()
        .where("ownerId", "==", uid)
        .orderBy("createdAt", "desc")
        .onSnapshot(
          (snap) => {
            lastMine = snap.docs.map(mapDocToExercise);
            push();
          },
          (err) => onError?.(err)
        );

      return () => {
        unsubPublic();
        unsubMine();
      };
    }

    async list(uid: string): Promise<Exercise[]> {
      // OFFLINE-FIRST: cache-first -> fallback
      const publicQuery = exercisesCol()
        .where("isPublic", "==", true)
        .orderBy("name", "asc");

      const mineQuery = uid
        ? exercisesCol().where("ownerId", "==", uid).orderBy("createdAt", "desc")
        : null;

      const getSafe = async (q: FirebaseFirestoreTypes.Query) => {
        try {
          return await q.get({ source: "cache" });
        } catch {
          return await q.get();
        }
      };

      const [publicSnap, mineSnap] = await Promise.all([
        getSafe(publicQuery),
        mineQuery ? getSafe(mineQuery) : Promise.resolve(null as any),
      ]);

      const pub = publicSnap.docs.map(mapDocToExercise);
      const mine = mineSnap ? mineSnap.docs.map(mapDocToExercise) : [];

      return mergeExercises(mine, pub);
    }

    async getById(id: string): Promise<Exercise | null> {
      if (!id) throw new Error("exercise id is required");

      const ref = exercisesCol().doc(id);

      // cache-first
      try {
        const snapCache = await ref.get({ source: "cache" });
        if (snapExists(snapCache)) return mapDocToExercise(snapCache as any);
      } catch {
        // ignore
      }

      // fallback
      const snap = await ref.get();
      return snapExists(snap) ? mapDocToExercise(snap as any) : null;
    }

    async create(uid: string, input: CreateExerciseInput): Promise<string> {
      if (!uid) throw new Error("uid is required");

      const name = normalizeName(input.name);
      if (!name) throw new Error("name is required");

      const muscleGroup = normalizeMuscleGroup(input.muscleGroup);

      const ref = await exercisesCol().add({
        name,
        muscleGroup,
        isPublic: false,
        ownerId: uid,
        createdAt: firestore.FieldValue.serverTimestamp(),
        updatedAt: firestore.FieldValue.serverTimestamp(),
      });

      return ref.id;
    }

    async update(id: string, patch: UpdateExerciseInput): Promise<void> {
      if (!id) throw new Error("exercise id is required");

      const data: Record<string, any> = {
        updatedAt: firestore.FieldValue.serverTimestamp(),
      };

      if (patch.name !== undefined) {
        const name = normalizeName(patch.name);
        if (!name) throw new Error("name must not be empty");
        data.name = name;
      }

      if (patch.muscleGroup !== undefined) {
        data.muscleGroup = normalizeMuscleGroup(patch.muscleGroup);
      }

      await exercisesCol().doc(id).update(data);
    }

    async remove(id: string): Promise<void> {
      if (!id) throw new Error("exercise id is required");
      await exercisesCol().doc(id).delete();
    }

    async delete(id: string): Promise<void> {
      await exercisesCol().doc(id).delete();
    }
  }
}

export default ExercisesRepo;
