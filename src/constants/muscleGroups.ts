import type { MuscleGroup } from "../models/MuscleGroup";

export const MUSCLE_GROUPS: MuscleGroup[] = [
  "all",
  "chest",
  "back",
  "legs",
  "shoulders",
  "biceps",
  "triceps",
  "abs",
];

export const MUSCLE_GROUP_LABELS: Record<MuscleGroup, string> = {
  all: "Все",
  chest: "Грудь",
  back: "Спина",
  legs: "Ноги",
  shoulders: "Плечи",
  biceps: "Бицепс",
  triceps: "Трицепс",
  abs: "Пресс",
};
