import { useContext, useEffect, useMemo, useState } from "react";
import { Workout } from "../models/Workout";
import { useAuth } from "../context/AuthContext";
import WorkoutsRepo, { IWorkoutsRepository } from "../repositories/WorkoutsRepository";

type State = {
  loading: boolean;
  error: string | null;
  workouts: Workout[];
};

export function useWorkoutsViewModel(repo?: IWorkoutsRepository) {
  const { user } = useAuth();
  const uid = user?.uid;

  const repository = useMemo(
    () => repo ?? new WorkoutsRepo.FirestoreWorkoutsRepository(),
    [repo]
  );

  const [state, setState] = useState<State>({
    loading: true,
    error: null,
    workouts: [],
  });

  useEffect(() => {
    if (!uid) {
      setState({ loading: false, error: null, workouts: [] });
      return;
    }

    setState((s) => ({ ...s, loading: true, error: null }));

    const unsub = repository.subscribe(
      uid,
      (workouts) => {
        // сортировка по дате (новые сверху) — date это number
        workouts.sort((a, b) => b.date - a.date);
        setState({ loading: false, error: null, workouts });
      },
      (err: any) => {
        setState({
          loading: false,
          error: err?.message ?? "Ошибка загрузки",
          workouts: [],
        });
      }
    );

    return unsub;
  }, [uid, repository]);

  // reload теперь не нужен, но чтобы UI не ломать — оставим "пустышку"
  const reload = () => {};

  return {
    ...state,
    reload,
  };
}
