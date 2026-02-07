// Exercise.ts
import type { MuscleGroup } from "./MuscleGroup";

export interface Exercise {
  id: string;
  name: string;
  muscleGroup: Exclude<MuscleGroup, "all">;
  isPublic: boolean;
  ownerId: string | null;
  createdAt: number;

  // ✅ только для публичных (может отсутствовать)
  gifUrl?: string;        // для карточки упражнения
  thumbnailUrl?: string;  // для списка
  instructions?: string[]; // удобно рендерить нумерацией
}

