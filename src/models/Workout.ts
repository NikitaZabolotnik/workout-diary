// src/models/Workout.ts
import type { Set as WorkoutSet } from "./Set";

export type WorkoutStatus = "draft" | "done";

export type Workout = {
  id: string;
  title: string;
  note: string;
  date: number;          // ms
  sets: WorkoutSet[];

  exerciseIds?: string[];

  // ✅ важно: НЕ "draft" только, а "draft" | "done"
  status?: WorkoutStatus;
};
