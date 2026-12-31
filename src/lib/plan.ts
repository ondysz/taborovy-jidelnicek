import { COURSES, MAX_DAYS } from '../constants';
import type { AppState, CourseId, Day, PlannedMeal } from '../types';
import { formatDay } from './format';

export const uid = () => crypto.randomUUID();

export const emptyDay = (): Day => ({
  id: uid(),
  meals: { snidane: [], svacina1: [], obed: [], svacina2: [], vecere: [] },
});

const withDays = (state: AppState, days: Day[]): AppState => ({
  ...state,
  plan: { ...state.plan, days },
});

/** Projde všechna jídla v plánu; `fn` vrací nový obsah chodu. */
const mapSlots = (
  state: AppState,
  fn: (meals: PlannedMeal[], dayId: string, course: CourseId) => PlannedMeal[],
): AppState =>
  withDays(
    state,
    state.plan.days.map((day) => ({
      ...day,
      meals: Object.fromEntries(
        COURSES.map(({ id }) => [id, fn(day.meals[id], day.id, id)]),
      ) as Day['meals'],
    })),
  );

export interface MealLocation {
  meal: PlannedMeal;
  dayId: string;
  dayIndex: number;
  course: CourseId;
}

export function allMeals(state: AppState): MealLocation[] {
  return state.plan.days.flatMap((day, dayIndex) =>
    COURSES.flatMap(({ id: course }) =>
      day.meals[course].map((meal) => ({ meal, dayId: day.id, dayIndex, course })),
    ),
  );
}

export const findMeal = (state: AppState, mealId: string) =>
  allMeals(state).find((l) => l.meal.id === mealId);

export const addMeal = (state: AppState, dayId: string, course: CourseId, recipeId: string) =>
  mapSlots(state, (meals, d, c) =>
    d === dayId && c === course ? [...meals, { id: uid(), recipeId, substitutions: [] }] : meals,
  );

export const removeMeal = (state: AppState, mealId: string) =>
  mapSlots(state, (meals) => meals.filter((m) => m.id !== mealId));

export const updateMeal = (state: AppState, mealId: string, fn: (m: PlannedMeal) => PlannedMeal) =>
  mapSlots(state, (meals) => meals.map((m) => (m.id === mealId ? fn(m) : m)));

export function moveMeal(state: AppState, mealId: string, dayId: string, course: CourseId): AppState {
  const from = findMeal(state, mealId);
  if (!from || (from.dayId === dayId && from.course === course)) return state;
  if (!state.plan.days.some((d) => d.id === dayId)) return state;
  return mapSlots(state, (meals, d, c) => {
    const rest = meals.filter((m) => m.id !== mealId);
    return d === dayId && c === course ? [...rest, from.meal] : rest;
  });
}

export function swapMeals(state: AppState, aId: string, bId: string): AppState {
  const a = findMeal(state, aId)?.meal;
  const b = findMeal(state, bId)?.meal;
  if (!a || !b || aId === bId) return state;
  return mapSlots(state, (meals) => meals.map((m) => (m.id === aId ? b : m.id === bId ? a : m)));
}

const cloneDay = (day: Day): Day => ({
  id: uid(),
  meals: Object.fromEntries(
    COURSES.map(({ id }) => [
      id,
      day.meals[id].map((m) => ({ ...m, id: uid(), substitutions: m.substitutions.map((s) => ({ ...s })) })),
    ]),
  ) as Day['meals'],
});

/** Kopie se vloží hned za původní den, včetně náhrad. */
export function duplicateDay(state: AppState, dayId: string): AppState {
  const { days } = state.plan;
  const i = days.findIndex((d) => d.id === dayId);
  if (i < 0 || days.length >= MAX_DAYS) return state;
  return withDays(state, [...days.slice(0, i + 1), cloneDay(days[i]), ...days.slice(i + 1)]);
}

export function moveDay(state: AppState, dayId: string, toIndex: number): AppState {
  const { days } = state.plan;
  const i = days.findIndex((d) => d.id === dayId);
  if (i < 0 || toIndex < 0 || toIndex >= days.length || toIndex === i) return state;
  const rest = days.filter((d) => d.id !== dayId);
  return withDays(state, [...rest.slice(0, toIndex), days[i], ...rest.slice(toIndex)]);
}

/** Nákupní rozsah nesmí ukazovat za konec plánu. */
const clampRange = (state: AppState): AppState => {
  const last = state.plan.days.length - 1;
  const { from, to } = state.shopping;
  return from <= last && to <= last
    ? state
    : { ...state, shopping: { ...state.shopping, from: Math.min(from, last), to: Math.min(to, last) } };
};

export function removeDay(state: AppState, dayId: string): AppState {
  if (state.plan.days.length <= 1) return state;
  return clampRange(withDays(state, state.plan.days.filter((d) => d.id !== dayId)));
}

export function setDayCount(state: AppState, count: number): AppState {
  const n = Math.max(1, Math.min(MAX_DAYS, Math.round(count)));
  const { days } = state.plan;
  if (n <= days.length) return clampRange(withDays(state, days.slice(0, n)));
  return withDays(state, [...days, ...Array.from({ length: n - days.length }, emptyDay)]);
}

export function dayLabel(state: AppState, index: number): string {
  const date = formatDay(state.plan.startDate, index);
  return `${index + 1}. den${date ? `, ${date}` : ''}`;
}
