//workoutsStore.ts
import type { Workout } from "../models/Workout";

const now = Date.now();

let workouts: Workout[] = [
  {
    id: "w1",
    title: "Грудь + трицепс",
    date: now - 1000 * 60 * 60 * 24 * 1,
    note: "Хорошее самочувствие",
    sets: [
      { id: "s1", exerciseId: "e1", reps: 8, weight: 60, createdAt: now - 1 },
      { id: "s2", exerciseId: "e1", reps: 8, weight: 60, createdAt: now - 1 },
      { id: "s3", exerciseId: "e2", reps: 10, weight: 25, createdAt: now - 1 },
    ],
  },
  {
    id: "w2",
    title: "Спина + бицепс",
    date: now - 1000 * 60 * 60 * 24 * 3,
    note: "", 
    sets: [
      { id: "s4", exerciseId: "e3", reps: 10, weight: 50, createdAt: now - 1 },
      { id: "s5", exerciseId: "e4", reps: 12, weight: 12, createdAt: now - 1 },
    ],
  },
];

export function getWorkoutsStore(): Workout[] {
  return workouts;
}

export function addWorkoutToStore(w: Workout) {
  workouts = [w, ...workouts]; // новые сверху
}
