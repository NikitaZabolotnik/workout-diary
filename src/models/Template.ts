//src/models/Template.ts
import type { Set as WorkoutSet } from "./Set";

export type Template = {
  id: string;
  title: string;
  note?: string;

  // для списка/превью (можно быстро считать сколько упражнений)
  exerciseIds: string[];

  // главное: структура тренировки
  sets: WorkoutSet[];
};
