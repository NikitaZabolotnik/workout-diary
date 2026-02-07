//src/navigation/types.ts
import type { Exercise } from "../models/Exercise";

export type TabsParamList = {
  History: undefined;
  Workouts: undefined;
  Exercises: undefined;
  Profile: undefined;
};

export type RootStackParamList = {
  Tabs: undefined;
  WorkoutDetails: { workoutId: string; initialWorkout?: any };
  CreateWorkout: undefined;
  CreateTemplate: undefined;
  TemplateDetails: { templateId: string };
  CreateExercise: undefined;
  ExerciseDetails: { exercise: Exercise };
  StartWorkoutFromTemplate: { templateId: string };
  StartWorkout: undefined;
};


