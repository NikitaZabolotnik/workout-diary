import { useEffect, useMemo, useState } from "react";
import WorkoutsRepo from "../repositories/WorkoutsRepository";
import ExercisesRepo from "../repositories/ExercisesRepository";
import {
  calcTopExerciseVolume,
  calcVolume,
  countUniqueExercises,
} from "../services/workoutMetrics";
import type { Workout } from "../models/Workout";
import { useAuth } from "../context/AuthContext";

export type HistoryItem = {
  id: string;
  title: string;
  dateMs: number;

  volume: number;
  setsCount: number;
  exercisesCount: number;

  exercisePreview: string[];
  exerciseMoreCount: number;

  topExercise?: { name: string; volume: number };
};

export type HistorySection = {
  title: string;
  key: string;
  data: HistoryItem[];
};

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function monthKey(dateMs: number) {
  const d = new Date(dateMs);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

function monthTitleRu(dateMs: number) {
  const d = new Date(dateMs);
  const month = d.toLocaleString("ru-RU", { month: "long" }).toUpperCase();
  return `${month} ${d.getFullYear()}`;
}

function uniqueInOrder(values: string[]) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of values) {
    if (!seen.has(v)) {
      seen.add(v);
      out.push(v);
    }
  }
  return out;
}

// ✅ ключ дня: YYYY-MM-DD (локальное время)
function dayKeyLocal(dateMs: number) {
  const d = new Date(dateMs);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

// ✅ парс ключа дня (YYYY-MM-DD) -> ms (локальная дата, полдень чтобы избежать сдвигов)
function dayKeyToMs(dayKey: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey);
  if (!m) return Date.now();

  const year = Number(m[1]);
  const month = Number(m[2]) - 1; // 0-11
  const day = Number(m[3]);

  return new Date(year, month, day, 12, 0, 0, 0).getTime();
}

export function useHistoryViewModel() {
  const { user } = useAuth();
  const uid = user?.uid;

  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [exerciseNames, setExerciseNames] = useState<Map<string, string>>(new Map());

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const workoutsRepo = useMemo(() => new WorkoutsRepo.FirestoreWorkoutsRepository(), []);
  const exercisesRepo = useMemo(() => new ExercisesRepo.FirestoreExercisesRepository(), []);

  useEffect(() => {
    if (!uid) {
      setWorkouts([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    const unsub = workoutsRepo.subscribe(
      uid,
      (data) => {
        setWorkouts(data);
        setLoading(false);
      },
      () => {
        setError("Не удалось загрузить историю тренировок");
        setLoading(false);
      }
    );

    return () => unsub();
  }, [uid, workoutsRepo]);

  useEffect(() => {
    let cancelled = false;

    async function loadExerciseNames() {
      if (!uid) {
        if (!cancelled) setExerciseNames(new Map());
        return;
      }

      const ids = new Set<string>();
      for (const w of workouts) {
        for (const s of w.sets) ids.add(s.exerciseId);
      }

      if (ids.size === 0) {
        if (!cancelled) setExerciseNames(new Map());
        return;
      }

      const map = new Map<string, string>();

      await Promise.all(
        Array.from(ids).map(async (id) => {
          try {
            // ✅ правильный метод репозитория
            const ex = await exercisesRepo.getById(id);
            map.set(id, ex?.name ?? "Unknown exercise");
          } catch {
            map.set(id, "Unknown exercise");
          }
        })
      );

      if (!cancelled) setExerciseNames(map);
    }

    loadExerciseNames();
    return () => {
      cancelled = true;
    };
  }, [uid, workouts, exercisesRepo]);

  async function remove(workoutId: string) {
    if (!uid) return;
    await workoutsRepo.delete(uid, workoutId);
  }

  // ✅ создать тренировку на выбранный день (dayKey = YYYY-MM-DD)
  async function createForDay(dayKey: string): Promise<string> {
    if (!uid) throw new Error("NO_AUTH");

    const dateMs = dayKeyToMs(dayKey);

    const payload: Omit<Workout, "id"> = {
      title: "Тренировка",
      note: "",
      date: dateMs,
      sets: [],
    };

    const id = await workoutsRepo.create(uid, payload);
    return id;
  }

  const items: HistoryItem[] = useMemo(() => {
    return workouts.map((w) => {
      const volume = calcVolume(w.sets);
      const setsCount = w.sets.length;

      // Если у тебя в Workout нет exerciseIds — это не страшно.
      // countUniqueExercises у тебя уже умеет работать с w.exerciseIds, если они есть.
      const exercisesCount = countUniqueExercises(w.sets, (w as any).exerciseIds);

      const idsInOrder = uniqueInOrder(
        w.sets?.length ? w.sets.map((s) => s.exerciseId) : ((w as any).exerciseIds ?? [])
      );

      const namesInOrder = idsInOrder.map((id) => exerciseNames.get(id) ?? "Unknown exercise");

      const PREVIEW_LIMIT = 3;
      const exercisePreview = namesInOrder.slice(0, PREVIEW_LIMIT);
      const exerciseMoreCount = Math.max(0, namesInOrder.length - PREVIEW_LIMIT);

      const top = w.sets?.length ? calcTopExerciseVolume(w.sets) : null;
      const topExercise = top
        ? {
            name: exerciseNames.get(top.exerciseId) ?? "Unknown exercise",
            volume: top.volume,
          }
        : undefined;

      return {
        id: w.id,
        title: w.title || "Тренировка",
        dateMs: w.date,
        volume,
        setsCount,
        exercisesCount,
        exercisePreview,
        exerciseMoreCount,
        topExercise,
      };
    });
  }, [workouts, exerciseNames]);

  const sections: HistorySection[] = useMemo(() => {
    const map = new Map<string, HistorySection>();

    for (const it of items) {
      const key = monthKey(it.dateMs);

      let sec = map.get(key);
      if (!sec) {
        sec = { key, title: monthTitleRu(it.dateMs), data: [] };
        map.set(key, sec);
      }
      sec.data.push(it);
    }

    return Array.from(map.values());
  }, [items]);

  // ✅ day -> items[]
  const byDay: Map<string, HistoryItem[]> = useMemo(() => {
    const map = new Map<string, HistoryItem[]>();
    for (const it of items) {
      const key = dayKeyLocal(it.dateMs);
      const arr = map.get(key) ?? [];
      arr.push(it);
      map.set(key, arr);
    }
    for (const [k, arr] of map.entries()) {
      arr.sort((a, b) => b.dateMs - a.dateMs);
      map.set(k, arr);
    }
    return map;
  }, [items]);

  return { sections, items, byDay, loading, error, remove, createForDay };
}
