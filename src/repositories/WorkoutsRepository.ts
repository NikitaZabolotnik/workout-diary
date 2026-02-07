// src/repositories/WorkoutsRepository.ts
import firestore from "@react-native-firebase/firestore";
import type { FirebaseFirestoreTypes } from "@react-native-firebase/firestore";

import type { Workout } from "../models/Workout";
import type { Set as WorkoutSet } from "../models/Set";

export type WorkoutStatus = "draft" | "done";

type WorkoutDoc = {
  title: string;
  note: string;

  status: WorkoutStatus;

  date: FirebaseFirestoreTypes.Timestamp;

  sets: WorkoutSet[];
  exerciseIds?: string[];

  createdAt: FirebaseFirestoreTypes.Timestamp;
  updatedAt: FirebaseFirestoreTypes.Timestamp;

  createdAtServer?: any;
  updatedAtServer?: any;
};

export type WorkoutWithStatus = Workout & { status?: WorkoutStatus };

export interface IWorkoutsRepository {
  list(uid: string): Promise<WorkoutWithStatus[]>;
  getById(uid: string, workoutId: string): Promise<WorkoutWithStatus | null>;

  create(
    uid: string,
    workout: Omit<Workout, "id"> & { status?: WorkoutStatus }
  ): Promise<string>;

  delete(uid: string, workoutId: string): Promise<void>;

  subscribe(
    uid: string,
    onData: (workouts: WorkoutWithStatus[]) => void,
    onError?: (error: unknown) => void
  ): () => void;

  updateMeta(
    uid: string,
    workoutId: string,
    patch: { title: string; note?: string }
  ): Promise<void>;

  // ✅ теперь возвращает готовый объект тренировки (для initialWorkout)
  finishDraft(
    uid: string,
    workoutId: string,
    data: {
      title: string;
      note?: string;
      date: number;
      sets: WorkoutSet[];
      exerciseIds?: string[];
    }
  ): Promise<WorkoutWithStatus>;
}

function assertUid(uid: string) {
  if (!uid) throw new Error("uid is required");
}

function snapExists(snap: any): boolean {
  const ex = snap?.exists;
  return typeof ex === "function" ? ex.call(snap) : Boolean(ex);
}

function tsToMs(ts: any): number {
  if (ts && typeof ts.toDate === "function") return ts.toDate().getTime();
  if (ts && typeof ts.toMillis === "function") return ts.toMillis();
  if (typeof ts === "number") return ts;
  return Date.now();
}

function nowTs(): FirebaseFirestoreTypes.Timestamp {
  return firestore.Timestamp.fromMillis(Date.now()) as any;
}

function normalizeStatus(v: any): WorkoutStatus {
  return v === "draft" ? "draft" : "done";
}

function docToWorkout(
  d: FirebaseFirestoreTypes.QueryDocumentSnapshot
): WorkoutWithStatus {
  const data = d.data() as unknown as Partial<WorkoutDoc>;

  return {
    id: d.id,
    title: String(data.title ?? ""),
    note: String(data.note ?? ""),
    date: tsToMs((data as any).date),
    sets: Array.isArray(data.sets) ? data.sets : [],
    exerciseIds: Array.isArray(data.exerciseIds) ? data.exerciseIds : [],
    status: normalizeStatus((data as any).status),
  };
}

export class FirestoreWorkoutsRepository implements IWorkoutsRepository {
  private workoutsCol(uid: string) {
    return firestore().collection("users").doc(uid).collection("workouts");
  }

  private async getQuerySafe(q: FirebaseFirestoreTypes.Query) {
    try {
      return await q.get({ source: "cache" });
    } catch {
      return await q.get();
    }
  }

  private async getDocSafe(ref: FirebaseFirestoreTypes.DocumentReference) {
    try {
      const snapCache = await ref.get({ source: "cache" });
      if (snapExists(snapCache)) return snapCache;
    } catch {}
    return await ref.get();
  }

  async delete(uid: string, workoutId: string): Promise<void> {
    assertUid(uid);
    if (!workoutId) throw new Error("workoutId is required");
    await this.workoutsCol(uid).doc(workoutId).delete();
  }

  async updateMeta(
    uid: string,
    workoutId: string,
    patch: { title: string; note?: string }
  ): Promise<void> {
    assertUid(uid);
    if (!workoutId) throw new Error("workoutId is required");

    await this.workoutsCol(uid).doc(workoutId).update({
      title: patch.title,
      note: patch.note ?? "",
      updatedAt: nowTs(),
      updatedAtServer: firestore.FieldValue.serverTimestamp(),
    });
  }

  async list(uid: string): Promise<WorkoutWithStatus[]> {
    assertUid(uid);

    const q = this.workoutsCol(uid).orderBy("date", "desc");
    const snap = await this.getQuerySafe(q);

    return snap.docs
      .map(docToWorkout)
      .filter((w) => (w.status ?? "done") === "done");
  }

  subscribe(
    uid: string,
    onData: (workouts: WorkoutWithStatus[]) => void,
    onError?: (error: unknown) => void
  ): () => void {
    if (!uid) {
      onData([]);
      return () => {};
    }

    return this.workoutsCol(uid)
      .orderBy("date", "desc")
      .onSnapshot(
        (snap: FirebaseFirestoreTypes.QuerySnapshot) => {
          const workouts = snap.docs
            .map(docToWorkout)
            .filter((w) => (w.status ?? "done") === "done");

          onData(workouts);
        },
        (err: unknown) => onError?.(err)
      );
  }

  async getById(
    uid: string,
    workoutId: string
  ): Promise<WorkoutWithStatus | null> {
    assertUid(uid);
    if (!workoutId) throw new Error("workoutId is required");

    const ref = this.workoutsCol(uid).doc(workoutId);
    const snap = await this.getDocSafe(ref);

    if (!snapExists(snap)) return null;

    const data = (snap.data() ?? {}) as Partial<WorkoutDoc>;

    return {
      id: snap.id,
      title: String(data.title ?? ""),
      note: String(data.note ?? ""),
      date: tsToMs((data as any).date),
      sets: Array.isArray(data.sets) ? data.sets : [],
      exerciseIds: Array.isArray(data.exerciseIds) ? data.exerciseIds : [],
      status: normalizeStatus((data as any).status),
    };
  }

  /**
   * ✅ OFFLINE-FIRST create:
   * - id возвращаем СРАЗУ
   * - запись делаем в фоне (может быть долгой/офлайн) — но UI не блокируем
   */
  async create(
    uid: string,
    workout: Omit<Workout, "id"> & { status?: WorkoutStatus }
  ): Promise<string> {
    assertUid(uid);

    const dateMs = typeof workout.date === "number" ? workout.date : Date.now();
    const now = nowTs();

    const setsArr = Array.isArray(workout.sets) ? workout.sets : [];
    const exIdsArr = Array.isArray((workout as any).exerciseIds)
      ? (workout as any).exerciseIds
      : [];

    let status: WorkoutStatus = workout.status ?? "done";

    // done нельзя создавать пустым → станет draft
    if (status === "done" && setsArr.length === 0) {
      status = "draft";
    }

    const payload: WorkoutDoc = {
      title: workout.title?.trim() || "Тренировка",
      note: workout.note ?? "",
      status,
      date: firestore.Timestamp.fromMillis(dateMs) as any,
      sets: setsArr,
      exerciseIds: exIdsArr,

      createdAt: now,
      updatedAt: now,

      createdAtServer: firestore.FieldValue.serverTimestamp(),
      updatedAtServer: firestore.FieldValue.serverTimestamp(),
    };

    const ref = this.workoutsCol(uid).doc();
    const id = ref.id;

    // 🔥 НЕ ждём set() — чтобы никогда не зависало
    void ref.set(payload as any).catch((e) => {
      console.log("WorkoutsRepository.create set() error:", e);
    });

    return id;
  }

  // ✅ ВАЖНО: возвращаем объект тренировки сразу (для initialWorkout)
  async finishDraft(
    uid: string,
    workoutId: string,
    data: {
      title: string;
      note?: string;
      date: number;
      sets: WorkoutSet[];
      exerciseIds?: string[];
    }
  ): Promise<WorkoutWithStatus> {
    assertUid(uid);
    if (!workoutId) throw new Error("workoutId is required");

    const dateMs = typeof data.date === "number" ? data.date : Date.now();

    const finished: WorkoutWithStatus = {
      id: workoutId,
      title: data.title?.trim() || "Тренировка",
      note: data.note ?? "",
      date: dateMs,
      sets: Array.isArray(data.sets) ? data.sets : [],
      exerciseIds: Array.isArray(data.exerciseIds) ? data.exerciseIds : [],
      status: "done",
    };

    // 🔥 OFFLINE-FIRST: не блокируем UI ожиданием сети
    void this.workoutsCol(uid).doc(workoutId).update({
      title: finished.title,
      note: finished.note,
      date: firestore.Timestamp.fromMillis(dateMs) as any,
      sets: finished.sets,
      exerciseIds: finished.exerciseIds,
      status: "done",

      updatedAt: nowTs(),
      updatedAtServer: firestore.FieldValue.serverTimestamp(),
    } as any).catch((e) => {
      console.log("WorkoutsRepository.finishDraft update() error:", e);
    });

    return finished;
  }
}

export default { FirestoreWorkoutsRepository };
