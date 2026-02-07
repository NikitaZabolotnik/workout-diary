//Set.ts
export type Set = {
  id: string;

  // идентификатор упражнения
  exerciseId: string;

  // количество повторений
  reps: number;

  // вес (кг)
  weight: number;

  // время создания (timestamp в миллисекундах)
  createdAt: number;
};
