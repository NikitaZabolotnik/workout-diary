// src/viewmodels/useTemplateDetailsViewModel.ts
import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../context/AuthContext";
import TemplatesRepo from "../repositories/TemplatesRepository";
import type { Template } from "../models/Template";
import WorkoutsRepo from "../repositories/WorkoutsRepository";
import type { Workout } from "../models/Workout";
import type { Set as WorkoutSet } from "../models/Set";

type State = {
  loading: boolean;
  error: string | null;
  template: Template | null;
};

export function useTemplateDetailsViewModel(templateId: string) {
  const { user } = useAuth();
  const uid = user?.uid ?? "";

  const tRepo = useMemo(() => new TemplatesRepo.FirestoreTemplatesRepository(), []);
  const wRepo = useMemo(() => new WorkoutsRepo.FirestoreWorkoutsRepository(), []);

  const [state, setState] = useState<State>({
    loading: true,
    error: null,
    template: null,
  });

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // ✅ 1) Сначала пытаемся получить конкретный документ (cache-first)
  // ✅ 2) Потом подпиской обновляем список/документ
  useEffect(() => {
    if (!uid || !templateId) {
      setState({ loading: false, error: null, template: null });
      return;
    }

    let unsub: null | (() => void) = null;

    (async () => {
      // не стираем template при повторном заходе — только включаем loading
      setState((s) => ({ ...s, loading: true, error: null }));

      // 1) getById — чтобы не зависнуть на loading
      try {
        const doc = await tRepo.getById(uid, templateId);
        if (!mountedRef.current) return;

        if (doc) {
          setState((s) => ({ ...s, loading: false, error: null, template: doc }));
        } else {
          // не найдено (может офлайн и нет кэша)
          setState((s) => ({
            ...s,
            loading: false,
            error: "Шаблон не найден (возможно офлайн и нет кэша).",
            template: null,
          }));
        }
      } catch (e) {
        if (!mountedRef.current) return;
        setState((s) => ({
          ...s,
          loading: false,
          error: "Не удалось загрузить шаблон",
          // template не затираем если уже был
        }));
      }

      // 2) subscribe — подхватываем изменения
      unsub = tRepo.subscribe(
        uid,
        (templates) => {
          if (!mountedRef.current) return;
          const found = templates.find((t) => t.id === templateId) ?? null;

          // если подписка пришла пустой, но у нас уже есть template — не затираем
          setState((s) => ({
            ...s,
            loading: false,
            error: null,
            template: found ?? s.template,
          }));
        },
        (err) => {
          console.log("TemplateDetails subscribe error:", err);
          if (!mountedRef.current) return;
          // не убиваем данные, просто показываем ошибку
          setState((s) => ({
            ...s,
            loading: false,
            error: "Не удалось обновить шаблон (офлайн?)",
          }));
        }
      );
    })();

    return () => {
      unsub?.();
    };
  }, [uid, templateId, tRepo]);

  async function remove(): Promise<boolean> {
    if (!uid) return false;
    try {
      await tRepo.delete(uid, templateId);
      return true;
    } catch {
      setState((s) => ({ ...s, error: "Не удалось удалить шаблон" }));
      return false;
    }
  }

  async function addExercise(exerciseId: string): Promise<boolean> {
    if (!uid) return false;
    const t = state.template;
    if (!t) return false;

    if ((t.exerciseIds ?? []).includes(exerciseId)) return true;

    const nextExerciseIds = [...(t.exerciseIds ?? []), exerciseId];
    const nextSets = t.sets ?? [];

    try {
      await tRepo.updateStructure(uid, templateId, {
        exerciseIds: nextExerciseIds,
        sets: nextSets,
      });
      return true;
    } catch {
      setState((s) => ({ ...s, error: "Не удалось добавить упражнение" }));
      return false;
    }
  }

  async function removeExercise(exerciseId: string): Promise<boolean> {
    if (!uid) return false;
    const t = state.template;
    if (!t) return false;

    const nextExerciseIds = (t.exerciseIds ?? []).filter((id) => id !== exerciseId);
    const nextSets = (t.sets ?? []).filter((s) => s.exerciseId !== exerciseId);

    try {
      await tRepo.updateStructure(uid, templateId, {
        exerciseIds: nextExerciseIds,
        sets: nextSets,
      });
      return true;
    } catch {
      setState((s) => ({ ...s, error: "Не удалось удалить упражнение" }));
      return false;
    }
  }

  async function updateMeta(patch: { title: string; note?: string }): Promise<boolean> {
    if (!uid) return false;
    try {
      const title = patch.title.trim();
      const note = (patch.note ?? "").trim();

      await tRepo.updateMeta(uid, templateId, { title, note });
      return true;
    } catch {
      setState((s) => ({ ...s, error: "Не удалось обновить шаблон" }));
      return false;
    }
  }

  // ⚠️ ВАЖНО:
  // Запуск тренировки из шаблона НЕ должен создавать done-тренировку и открывать WorkoutDetails.
  // Правильно: создать DRAFT и перейти на StartWorkoutFromTemplate, где будет таймер и ввод сетов.
  async function startWorkoutFromTemplate(): Promise<string | null> {
    if (!uid) return null;
    const t = state.template;
    if (!t) return null;

    try {
      const workoutId = await wRepo.create(uid, {
        title: (t.title ?? "Тренировка").trim() || "Тренировка",
        note: (t.note ?? "").trim(),
        date: Date.now(),
        sets: [], // ✅ черновик пустой
        exerciseIds: Array.isArray(t.exerciseIds) ? t.exerciseIds : [],
        status: "draft",
      } as any);

      return workoutId;
    } catch {
      setState((s) => ({ ...s, error: "Не удалось создать тренировку" }));
      return null;
    }
  }

  return {
    ...state,
    remove,
    updateMeta,
    startWorkoutFromTemplate,
    addExercise,
    removeExercise,
  };
}

export default { useTemplateDetailsViewModel };
