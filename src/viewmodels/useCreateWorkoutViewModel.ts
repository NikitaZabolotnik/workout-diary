import { useContext, useEffect, useMemo, useState } from "react";
import type { Workout } from "../models/Workout";

import { useAuth } from "../context/AuthContext";

import type { IWorkoutsRepository } from "../repositories/WorkoutsRepository";
import WorkoutsRepo from "../repositories/WorkoutsRepository";

import type { Exercise } from "../models/Exercise";
import type { ExercisesRepository } from "../repositories/ExercisesRepository";
import ExercisesRepo from "../repositories/ExercisesRepository";

function genId(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
}

type DraftSet = {
  id: string;
  exerciseId: string;
  reps: number;
  weight: number;
};

type State = {
  title: string;
  note: string;

  // упражнения
  exercises: Exercise[];
  exercisesLoading: boolean;

  // ввод одного сета
  selectedExerciseId: string;
  repsInput: string;
  weightInput: string;

  // добавленные сеты
  draftSets: DraftSet[];

  saving: boolean;
  error: string | null;
};

export function useCreateWorkoutViewModel(
  repo?: IWorkoutsRepository,
  exRepo?: ExercisesRepository
) {
  const { user } = useAuth();
  const uid = user?.uid;

  // ✅ Firestore по умолчанию (если repo не передали)
  const repository = useMemo(
    () => repo ?? new WorkoutsRepo.FirestoreWorkoutsRepository(),
    [repo]
  );

  // ✅ Firestore exercises repo по умолчанию
  const exercisesRepository = useMemo(
    () => exRepo ?? new ExercisesRepo.FirestoreExercisesRepository(),
    [exRepo]
  );

  const [state, setState] = useState<State>({
    title: "",
    note: "",

    exercises: [],
    exercisesLoading: true,

    selectedExerciseId: "",
    repsInput: "",
    weightInput: "",

    draftSets: [],

    saving: false,
    error: null,
  });

  useEffect(() => {
    let cancelled = false;

    async function load() {
      // если нет uid — не можем загрузить (repo.list(uid))
      if (!uid) {
        if (!cancelled) {
          setState((s) => ({ ...s, exercises: [], exercisesLoading: false }));
        }
        return;
      }

      try {
        const ex = await exercisesRepository.list(uid);
        if (cancelled) return;

        setState((s) => ({
          ...s,
          exercises: ex,
          exercisesLoading: false,
          selectedExerciseId: s.selectedExerciseId || ex[0]?.id || "",
        }));
      } catch {
        if (!cancelled) {
          setState((s) => ({ ...s, exercisesLoading: false, exercises: [] }));
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [uid, exercisesRepository]);

  const setTitle = (title: string) => setState((s) => ({ ...s, title }));
  const setNote = (note: string) => setState((s) => ({ ...s, note }));

  const setSelectedExerciseId = (id: string) =>
    setState((s) => ({ ...s, selectedExerciseId: id }));

  const setRepsInput = (v: string) =>
    setState((s) => ({ ...s, repsInput: v.replace(/[^0-9]/g, "") }));

  const setWeightInput = (v: string) =>
    setState((s) => ({ ...s, weightInput: v.replace(/[^0-9.]/g, "") }));

  const addSet = () => {
    const reps = Number(state.repsInput);
    const weight = Number(state.weightInput);

    if (!state.selectedExerciseId) {
      setState((s) => ({ ...s, error: "Выберите упражнение" }));
      return;
    }
    if (!Number.isFinite(reps) || reps <= 0) {
      setState((s) => ({ ...s, error: "Введите повторы" }));
      return;
    }
    if (!Number.isFinite(weight) || weight <= 0) {
      setState((s) => ({ ...s, error: "Введите вес" }));
      return;
    }

    const newSet: DraftSet = {
      id: genId("set"),
      exerciseId: state.selectedExerciseId,
      reps,
      weight,
    };

    setState((s) => ({
      ...s,
      error: null,
      draftSets: [newSet, ...s.draftSets],
      repsInput: "",
      weightInput: "",
    }));
  };

  const removeSet = (id: string) => {
    setState((s) => ({
      ...s,
      draftSets: s.draftSets.filter((x) => x.id !== id),
    }));
  };

  // ✅ сохранение в Firestore
  const save = async (): Promise<Workout | null> => {
    const title = state.title.trim();
    const note = state.note.trim();

    if (!uid) {
      setState((s) => ({ ...s, error: "Пользователь не авторизован" }));
      return null;
    }

    if (!title) {
      setState((s) => ({ ...s, error: "Введите название тренировки" }));
      return null;
    }

    try {
      setState((s) => ({ ...s, saving: true, error: null }));

      const now = Date.now();

      const payload: Omit<Workout, "id"> = {
        title,
        note: note?.trim() ?? "",
        date: now,
        sets: state.draftSets.map((s) => ({
          id: genId("s"),
          exerciseId: s.exerciseId,
          reps: s.reps,
          weight: s.weight,
          createdAt: now,
        })),
      };

      const createdId = await repository.create(uid, payload);

      const created: Workout = { id: createdId, ...payload };

      setState((s) => ({ ...s, saving: false }));
      return created;
    } catch (e: any) {
      setState((s) => ({
        ...s,
        saving: false,
        error: e?.message ?? "Ошибка сохранения",
      }));
      return null;
    }
  };

  return {
    ...state,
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

export default { useCreateWorkoutViewModel };
