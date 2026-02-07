// src/viewmodels/useWorkoutDetailsViewModel.ts
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Workout } from "../models/Workout";
import { useAuth } from "../context/AuthContext";
import type { IWorkoutsRepository } from "../repositories/WorkoutsRepository";
import WorkoutsRepo from "../repositories/WorkoutsRepository";
import type { ExercisesRepository } from "../repositories/ExercisesRepository";
import ExercisesRepo from "../repositories/ExercisesRepository";

type State = {
  loading: boolean;
  error: string | null;
  workout: Workout | null;
  exerciseNameById: Record<string, string>;
};

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const id = setTimeout(() => reject(new Error("timeout")), ms);
    p.then(
      (v) => {
        clearTimeout(id);
        resolve(v);
      },
      (e) => {
        clearTimeout(id);
        reject(e);
      }
    );
  });
}

export function useWorkoutDetailsViewModel(
  workoutId: string,
  repo?: IWorkoutsRepository,
  exRepo?: ExercisesRepository
) {
  const { user } = useAuth();
  const uid = user?.uid ?? null;

  const repository = useMemo(
    () => repo ?? new WorkoutsRepo.FirestoreWorkoutsRepository(),
    [repo]
  );

  const exercisesRepository = useMemo(
    () => exRepo ?? new ExercisesRepo.FirestoreExercisesRepository(),
    [exRepo]
  );

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const [state, setState] = useState<State>({
    loading: true,
    error: null,
    workout: null,
    exerciseNameById: {},
  });

  const safeSetState = useCallback((updater: any) => {
    if (!mountedRef.current) return;
    setState(updater);
  }, []);

  const load = useCallback(async () => {
    if (!uid) {
      safeSetState({
        loading: false,
        error: "Пользователь не авторизован",
        workout: null,
        exerciseNameById: {},
      });
      return;
    }

    try {
      safeSetState((s: State) => ({ ...s, loading: true, error: null }));

      // ✅ если офлайн и репо вдруг ждёт сеть — не зависаем
      const w = await withTimeout(repository.getById(uid, workoutId), 3500);

      if (!w) {
        safeSetState({
          loading: false,
          error: "Тренировка не найдена",
          workout: null,
          exerciseNameById: {},
        });
        return;
      }

      // имена упражнений тоже не должны “висеть”
      const exercises = await withTimeout(exercisesRepository.list(uid) as any, 3500);

      const exerciseMap: Record<string, string> = {};
      for (const ex of (exercises as any[]) ?? []) {
        exerciseMap[ex.id] = ex.name ?? ex.title ?? ex.id;
      }

      safeSetState({
        loading: false,
        error: null,
        workout: w as any,
        exerciseNameById: exerciseMap,
      });
    } catch (e: any) {
      // ✅ таймаут: оставляем то, что уже есть (если есть), и не зависаем на “loading”
      const msg = String(e?.message ?? "");
      if (msg.includes("timeout")) {
        safeSetState((s: State) => ({
          ...s,
          loading: false,
          error: null, // не пугаем пользователя, просто не дождались
        }));
        return;
      }

      safeSetState({
        loading: false,
        error: e?.message ?? "Ошибка загрузки",
        workout: null,
        exerciseNameById: {},
      });
    }
  }, [uid, repository, exercisesRepository, workoutId, safeSetState]);

  const remove = useCallback(async (): Promise<boolean> => {
    if (!uid) {
      safeSetState((s: State) => ({ ...s, error: "Пользователь не авторизован" }));
      return false;
    }

    try {
      safeSetState((s: State) => ({ ...s, loading: true, error: null }));

      // ✅ тоже страхуемся таймаутом
      await withTimeout(repository.delete(uid, workoutId), 3500);

      safeSetState({
        loading: false,
        error: null,
        workout: null,
        exerciseNameById: {},
      });

      return true;
    } catch (e: any) {
      const msg = String(e?.message ?? "");
      if (msg.includes("timeout")) {
        // удаление могло уйти в очередь — не держим loading
        safeSetState((s: State) => ({ ...s, loading: false, error: null }));
        return true;
      }

      safeSetState((s: State) => ({
        ...s,
        loading: false,
        error: e?.message ?? "Ошибка удаления",
      }));
      return false;
    }
  }, [uid, repository, workoutId, safeSetState]);

  /**
   * ✅ Ключевой фикс:
   * updateMeta НЕ должен зависнуть, даже если репо ждёт сеть.
   * Мы:
   * 1) ставим loading=true
   * 2) пробуем update с таймаутом
   * 3) сразу обновляем UI локально
   * 4) load() запускаем в фоне (и тоже не блокируем)
   */
  const updateMeta = useCallback(
    async (title: string, note?: string): Promise<boolean> => {
      if (!uid) {
        safeSetState((s: State) => ({ ...s, error: "Пользователь не авторизован" }));
        return false;
      }

      const t = title.trim();
      const n = (note ?? "").trim();

      if (!t) {
        safeSetState((s: State) => ({ ...s, error: "Введите название тренировки" }));
        return false;
      }

      try {
        safeSetState((s: State) => ({ ...s, loading: true, error: null }));

        // ✅ не висим вечно
        await withTimeout(
          repository.updateMeta(uid, workoutId, { title: t, note: n ? n : undefined }),
          2500
        );

        // ✅ мгновенно обновляем UI
        safeSetState((s: State) => ({
          ...s,
          loading: false,
          error: null,
          workout: s.workout
            ? ({
                ...s.workout,
                title: t,
                note: n,
              } as any)
            : s.workout,
        }));

        // ✅ обновим данные в фоне, но не блокируем
        load().catch(() => {});
        return true;
      } catch (e: any) {
        const msg = String(e?.message ?? "");
        if (msg.includes("timeout")) {
          // ✅ офлайн/очередь: считаем успехом, UI обновляем, не держим loading
          safeSetState((s: State) => ({
            ...s,
            loading: false,
            error: null,
            workout: s.workout
              ? ({
                  ...s.workout,
                  title: t,
                  note: n,
                } as any)
              : s.workout,
          }));

          load().catch(() => {});
          return true;
        }

        safeSetState((s: State) => ({
          ...s,
          loading: false,
          error: e?.message ?? "Ошибка обновления",
        }));
        return false;
      }
    },
    [uid, repository, workoutId, load, safeSetState]
  );

  useEffect(() => {
    load();
  }, [load]);

  return { ...state, reload: load, remove, updateMeta };
}

// ✅ ВАЖНО: не экспортируем объектом
export default useWorkoutDetailsViewModel;
