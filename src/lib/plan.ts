import { ALL, COURSES, MAX_DAYS, REST } from '../constants';
import type { AppState, CourseId, Day, Party, PlannedMeal } from '../types';
import { formatDay } from './format';

export const uid = () => crypto.randomUUID();

export const emptyDay = (): Day => ({
  id: uid(),
  parties: [],
  note: '',
  shoppingDay: false,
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

/** Jídlo přesunuté do dne, kde jeho skupina není, bude pro všechny. */
const fixParties = (state: AppState): AppState => {
  const days = new Map(state.plan.days.map((d) => [d.id, d.parties]));
  return mapSlots(state, (meals, dayId) =>
    meals.map((m) => {
      const parties = days.get(dayId)!;
      const known = m.partyId === ALL || (m.partyId === REST ? parties.length > 0 : parties.some((p) => p.id === m.partyId));
      return known ? m : { ...m, partyId: ALL };
    }),
  );
};

/** Jídla zrušené skupiny připadnou těm, kdo zůstali v táboře. */
export function setParties(state: AppState, dayId: string, parties: Party[]): AppState {
  const next = withDays(state, state.plan.days.map((d) => (d.id === dayId ? { ...d, parties } : d)));
  return fixParties(
    mapSlots(next, (meals, d) =>
      d !== dayId ? meals : meals.map((m) =>
        m.partyId === ALL || parties.some((p) => p.id === m.partyId) ? m : { ...m, partyId: REST },
      ),
    ),
  );
}

export interface MealLocation {
  meal: PlannedMeal;
  day: Day;
  dayId: string;
  dayIndex: number;
  course: CourseId;
}

export function allMeals(state: AppState): MealLocation[] {
  return state.plan.days.flatMap((day, dayIndex) =>
    COURSES.flatMap(({ id: course }) =>
      day.meals[course].map((meal) => ({ meal, day, dayId: day.id, dayIndex, course })),
    ),
  );
}

export const findMeal = (state: AppState, mealId: string) =>
  allMeals(state).find((l) => l.meal.id === mealId);

export const addMeal = (state: AppState, dayId: string, course: CourseId, recipeId: string, partyId: string = ALL) =>
  mapSlots(state, (meals, d, c) =>
    d === dayId && c === course ? [...meals, { id: uid(), recipeId, partyId, substitutions: [] }] : meals,
  );

export const removeMeal = (state: AppState, mealId: string) =>
  mapSlots(state, (meals) => meals.filter((m) => m.id !== mealId));

export const updateMeal = (state: AppState, mealId: string, fn: (m: PlannedMeal) => PlannedMeal) =>
  mapSlots(state, (meals) => meals.map((m) => (m.id === mealId ? fn(m) : m)));

export function moveMeal(state: AppState, mealId: string, dayId: string, course: CourseId): AppState {
  const from = findMeal(state, mealId);
  if (!from || (from.dayId === dayId && from.course === course)) return state;
  if (!state.plan.days.some((d) => d.id === dayId)) return state;
  return fixParties(mapSlots(state, (meals, d, c) => {
    const rest = meals.filter((m) => m.id !== mealId);
    return d === dayId && c === course ? [...rest, from.meal] : rest;
  }));
}

export function swapMeals(state: AppState, aId: string, bId: string): AppState {
  const a = findMeal(state, aId)?.meal;
  const b = findMeal(state, bId)?.meal;
  if (!a || !b || aId === bId) return state;
  return fixParties(mapSlots(state, (meals) => meals.map((m) => (m.id === aId ? b : m.id === bId ? a : m))));
}

const cloneDay = (day: Day): Day => ({
  id: uid(),
  note: day.note,
  shoppingDay: false,
  parties: structuredClone(day.parties),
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
