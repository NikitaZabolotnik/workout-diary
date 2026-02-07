import type { Set as WorkoutSet } from "./Set";

export type WorkoutTemplate = {
  id: string;
  title: string;
  note?: string;
  exerciseIds: string[]; // порядок упражнений
  sets: WorkoutSet[];    // как у workout, но без даты
  createdAt?: number;
  updatedAt?: number;
};
