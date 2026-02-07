// src/viewmodels/useCreateTemplateViewModel.ts
import React, { useEffect, useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext";

import type { Exercise } from "../models/Exercise";
import type { Set as WorkoutSet } from "../models/Set";
import type { Template } from "../models/Template";

import TemplatesRepo, { type ITemplatesRepository } from "../repositories/TemplatesRepository";
import ExercisesRepo, { type ExercisesRepository } from "../repositories/ExercisesRepository";

function makeId() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function uniqueInOrder(values: string[]) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of values) {
    if (!v) continue;
    if (!seen.has(v)) {
      seen.add(v);
      out.push(v);
    }
  }
  return out;
}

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

export function useCreateTemplateViewModel(
  templatesRepo?: ITemplatesRepository,
  exercisesRepo?: ExercisesRepository
) {
  const { user } = useAuth();
  const uid = user?.uid ?? null;

  const tRepo = useMemo(
    () => templatesRepo ?? new TemplatesRepo.FirestoreTemplatesRepository(),
    [templatesRepo]
  );

  const eRepo = useMemo(
    () => exercisesRepo ?? new ExercisesRepo.FirestoreExercisesRepository(),
    [exercisesRepo]
  );

  // form state
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");

  // exercises
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [exercisesLoading, setExercisesLoading] = useState(true);
  const [selectedExerciseId, setSelectedExerciseId] = useState<string>("");

  // set inputs
  const [repsInput, setRepsInput] = useState("");
  const [weightInput, setWeightInput] = useState("");

  // draft sets in template
  const [draftSets, setDraftSets] = useState<WorkoutSet[]>([]);

  // ui state
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // load exercises
  useEffect(() => {
    let cancelled = false;

    async function load() {
      setExercisesLoading(true);
      try {
        if (!uid) {
          if (!cancelled) setExercises([]);
          return;
        }

        const list = await eRepo.list(uid);
        if (cancelled) return;

        setExercises(list);

        if (!selectedExerciseId && list.length > 0) {
          setSelectedExerciseId(list[0].id);
        }
      } catch {
        if (!cancelled) setExercises([]);
      } finally {
        if (!cancelled) setExercisesLoading(false);
      }
    }

    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, eRepo]);

  const addSet = () => {
    setError(null);

    if (!selectedExerciseId) {
      setError("Выберите упражнение");
      return;
    }

    const reps = Number(repsInput);
    const weight = Number(weightInput);

    if (!Number.isFinite(reps) || reps <= 0) {
      setError("Введите корректные повторы");
      return;
    }
    if (!Number.isFinite(weight) || weight < 0) {
      setError("Введите корректный вес");
      return;
    }

    const newSet: WorkoutSet = {
      id: makeId(),
      exerciseId: selectedExerciseId,
      reps,
      weight,
      createdAt: Date.now(),
    };

    setDraftSets((prev) => [...prev, newSet]);

    setRepsInput("");
    // weightInput оставляем как удобно (часто вес одинаковый)
  };

  const removeSet = (setId: string) => {
    setDraftSets((prev) => prev.filter((s) => s.id !== setId));
  };

  const save = async (): Promise<string | null> => {
    setError(null);

    if (!uid) {
      setError("Нет пользователя (не авторизован)");
      return null;
    }

    const t = title.trim();
    if (!t) {
      setError("Введите название шаблона");
      return null;
    }

    if (draftSets.length === 0) {
      setError("Добавьте хотя бы один сет");
      return null;
    }

    if (saving) return null;

    const exerciseIds = uniqueInOrder(draftSets.map((s) => s.exerciseId));

    const payload: Omit<Template, "id"> = {
      title: t,
      note: note.trim() || "",
      exerciseIds,
      sets: draftSets,
      // можно добавить createdAt/updatedAt если модель поддерживает
    };

    try {
      setSaving(true);

      // ✅ офлайн-страховка: не зависаем навсегда
      const id = await withTimeout(tRepo.create(uid, payload), 2500);

      return id;
    } catch (e: any) {
      if (String(e?.message ?? "").includes("timeout")) {
        // запись могла улететь в локальную очередь
        return "queued";
      }

      setError("Не удалось сохранить шаблон");
      return null;
    } finally {
      setSaving(false);
    }
  };

  return {
    title,
    note,
    exercises,
    exercisesLoading,
    selectedExerciseId,
    repsInput,
    weightInput,
    draftSets,
    saving,
    error,

    setTitle,
    setNote,
    setSelectedExerciseId,
    setRepsInput,
    setWeightInput,

    addSet,
    removeSet,
    save,
  };
}

export default useCreateTemplateViewModel;
