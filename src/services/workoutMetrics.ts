import { Workout } from "../models/Workout";



export function calcWorkoutVolumeKg(workout: Workout): number {
  return workout.sets.reduce((sum, s) => sum + s.weight * s.reps, 0);
}

export function calcWorkoutSetsCount(workout: Workout): number {
  return workout.sets.length;
}


// src/services/workoutMetrics.ts
import type { Set as WorkoutSet } from "../models/Set";

export function calcVolume(sets: WorkoutSet[]): number {
  return sets.reduce((sum, s) => sum + (Number(s.weight) || 0) * (Number(s.reps) || 0), 0);
}

export function countUniqueExercises(sets: WorkoutSet[], exerciseIds?: string[]) {
  if (sets?.length) {
    return new Set(sets.map((s) => s.exerciseId)).size;
  }
  if (exerciseIds?.length) {
    return new Set(exerciseIds).size;
  }
  return 0;
}

export function calcTopExerciseVolume(sets: WorkoutSet[]) {
  const map = new Map<string, number>(); // exerciseId -> volume
  for (const s of sets) {
    const v = (Number(s.weight) || 0) * (Number(s.reps) || 0);
    map.set(s.exerciseId, (map.get(s.exerciseId) ?? 0) + v);
  }

  let topId: string | null = null;
  let topVol = 0;
  for (const [id, vol] of map.entries()) {
    if (vol > topVol) {
      topVol = vol;
      topId = id;
    }
  }

  return topId ? { exerciseId: topId, volume: topVol } : null;
}
