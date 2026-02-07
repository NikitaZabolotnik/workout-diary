//useTemplatesViewModel.ts
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext";
import TemplatesRepo, { ITemplatesRepository } from "../repositories/TemplatesRepository";
import type { Template } from "../models/Template";

type State = {
  loading: boolean;
  error: string | null;
  templates: Template[];
};

export function useTemplatesViewModel(templatesRepo?: ITemplatesRepository) {
  const { user } = useAuth();
  const uid = user?.uid ?? null;

  const tRepo = useMemo(
    () => templatesRepo ?? new TemplatesRepo.FirestoreTemplatesRepository(),
    [templatesRepo]
  );

  const [state, setState] = useState<State>({
    loading: true,
    error: null,
    templates: [],
  });

  useEffect(() => {
    if (!uid) {
      setState({ loading: false, error: null, templates: [] });
      return;
    }

    // ✅ не затираем templates — чтобы офлайн/кеш не выглядел как "пусто"
    setState((s) => ({ ...s, loading: true, error: null }));

    const unsub = tRepo.subscribe(
      uid,
      (templates) => {
        setState({ loading: false, error: null, templates });
      },
      (err) => {
        console.log("Templates subscribe error:", err);

        // ✅ не очищаем templates при ошибке
        setState((s) => ({
          ...s,
          loading: false,
          error: "Не удалось загрузить шаблоны",
        }));
      }
    );

    return () => unsub?.();
  }, [uid, tRepo]);

  async function remove(templateId: string): Promise<void> {
    if (!uid) return;
    await tRepo.delete(uid, templateId);
  }

  const reload = () => {};

  return {
    ...state,
    remove,
    reload,
  };
}
