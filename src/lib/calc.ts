import { CATEGORIES, COURSES, SEVERITY_IDS } from '../constants';
import type {
  AppState, CategoryId, Day, Diner, GroupId, Ingredient, PlannedMeal, Recipe, Restriction, Severity, Substitution,
} from '../types';
import { byName, roundForShopping } from './format';

/** Stav s předpočítanými indexy. Všechny výpočty jsou čisté funkce nad ním. */
export interface Ctx {
  state: AppState;
  ingredients: Map<string, Ingredient>;
  recipes: Map<string, Recipe>;
}

export const makeCtx = (state: AppState): Ctx => ({
  state,
  ingredients: new Map(state.ingredients.map((i) => [i.id, i])),
  recipes: new Map(state.recipes.map((r) => [r.id, r])),
});

export function coefficient(state: AppState, groupId: GroupId): number {
  if (!state.useCoefficients) return 1;
  return state.groups.find((g) => g.id === groupId)?.coefficient ?? 1;
}

/** Lidé a přepočtené porce. Strávníci s omezením se přičítají ke skupinám. */
export function portionTotals(state: AppState) {
  const groupPeople = state.groups.reduce((sum, g) => sum + g.count, 0);
  const groupPortions = state.groups.reduce((sum, g) => sum + g.count * coefficient(state, g.id), 0);
  const dinerPortions = state.diners.reduce((sum, d) => sum + coefficient(state, d.groupId), 0);
  return {
    people: groupPeople + state.diners.length,
    groupPortions,
    portions: groupPortions + dinerPortions,
  };
}

export const matchingRestrictions = (ing: Ingredient, diner: Diner): Restriction[] =>
  diner.restrictions.filter((r) =>
    r.allergen === 'vlastni' ? r.ingredientIds.includes(ing.id) : ing.allergens.includes(r.allergen),
  );

const worst = (restrictions: Restriction[]): Severity =>
  SEVERITY_IDS[Math.max(...restrictions.map((r) => SEVERITY_IDS.indexOf(r.severity)))];

export type ConflictStatus =
  | 'nevyreseno'
  | 'nahrada-nevhodna' // náhrada sama obsahuje alergen strávníka
  | 'chybi-mnozstvi'
  | 'nahrazeno'
  | 'vynechano';

export interface Conflict {
  diner: Diner;
  ingredient: Ingredient;
  restrictions: Restriction[];
  severity: Severity;
  substitution?: Substitution;
  status: ConflictStatus;
  resolved: boolean;
}

export function mealConflicts(ctx: Ctx, meal: Pick<PlannedMeal, 'recipeId' | 'substitutions'>): Conflict[] {
  const recipe = ctx.recipes.get(meal.recipeId);
  if (!recipe) return [];
  const result: Conflict[] = [];
  for (const item of recipe.items) {
    const ingredient = ctx.ingredients.get(item.ingredientId);
    if (!ingredient) continue;
    for (const diner of ctx.state.diners) {
      const restrictions = matchingRestrictions(ingredient, diner);
      if (!restrictions.length) continue;
      const substitution = meal.substitutions.find(
        (s) => s.dinerId === diner.id && s.ingredientId === ingredient.id,
      );
      const status = substitutionStatus(ctx, diner, substitution);
      result.push({
        diner, ingredient, restrictions, substitution, status,
        severity: worst(restrictions),
        resolved: status === 'nahrazeno' || status === 'vynechano',
      });
    }
  }
  return result;
}

function substitutionStatus(ctx: Ctx, diner: Diner, sub?: Substitution): ConflictStatus {
  if (!sub) return 'nevyreseno';
  if (sub.substituteId === null) return 'vynechano';
  const replacement = ctx.ingredients.get(sub.substituteId);
  if (!replacement) return 'nevyreseno';
  if (matchingRestrictions(replacement, diner).length) return 'nahrada-nevhodna';
  return sub.ratio !== null && sub.ratio > 0 ? 'nahrazeno' : 'chybi-mnozstvi';
}

export const recipeConflicts = (ctx: Ctx, recipeId: string) =>
  mealConflicts(ctx, { recipeId, substitutions: [] });

export const dayMeals = (day: Day): PlannedMeal[] => COURSES.flatMap((c) => day.meals[c.id]);

export const unresolvedInDay = (ctx: Ctx, day: Day): Conflict[] =>
  dayMeals(day).flatMap((m) => mealConflicts(ctx, m).filter((c) => !c.resolved));

/** Vlastní omezení bez přiřazených surovin aplikace neumí sama pohlídat. */
export const uncheckableDiners = (state: AppState): Diner[] =>
  state.diners.filter((d) => d.restrictions.some((r) => r.allergen === 'vlastni' && !r.ingredientIds.length));

export interface Need {
  ingredient: Ingredient;
  amount: number;
  /** Část množství, která vznikla z náhrad. */
  substituteAmount: number;
}

/** Suroviny na jedno jídlo pro všechny strávníky, včetně náhrad. */
export function mealNeeds(ctx: Ctx, meal: PlannedMeal): Need[] {
  const recipe = ctx.recipes.get(meal.recipeId);
  if (!recipe) return [];
  const { groupPortions } = portionTotals(ctx.state);
  const conflicts = mealConflicts(ctx, meal);
  const needs = new Map<string, Need>();
  const add = (id: string, amount: number, isSubstitute: boolean) => {
    const ingredient = ctx.ingredients.get(id);
    if (!ingredient || amount <= 0) return;
    const need = needs.get(id) ?? { ingredient, amount: 0, substituteAmount: 0 };
    need.amount += amount;
    if (isSubstitute) need.substituteAmount += amount;
    needs.set(id, need);
  };

  for (const item of recipe.items) {
    let portions = groupPortions;
    for (const diner of ctx.state.diners) {
      const coef = coefficient(ctx.state, diner.groupId);
      const sub = conflicts.find(
        (c) => c.diner.id === diner.id && c.ingredient.id === item.ingredientId,
      )?.substitution;
      if (!sub) portions += coef;
      else if (sub.substituteId) add(sub.substituteId, item.amount * (sub.ratio ?? 0) * coef, true);
    }
    add(item.ingredientId, item.amount * portions, false);
  }
  return [...needs.values()];
}

export type ShoppingStatus = 'koupit' | 'dokoupit' | 'koupeno';

export interface ShoppingLine extends Need {
  /** Kolik už bylo koupeno, když množství po odškrtnutí narostlo. */
  bought: number;
  status: ShoppingStatus;
}

export interface ShoppingList {
  sections: { category: CategoryId; name: string; lines: ShoppingLine[] }[];
  unresolved: number;
}

export const rangeKey = (from: number, to: number) => `${from}-${to}`;

export function shoppingList(ctx: Ctx, from: number, to: number): ShoppingList {
  const totals = new Map<string, Need>();
  const days = ctx.state.plan.days.slice(from, to + 1);
  for (const meal of days.flatMap(dayMeals)) {
    for (const need of mealNeeds(ctx, meal)) {
      const total = totals.get(need.ingredient.id) ?? { ingredient: need.ingredient, amount: 0, substituteAmount: 0 };
      total.amount += need.amount;
      total.substituteAmount += need.substituteAmount;
      totals.set(need.ingredient.id, total);
    }
  }
  const checked = ctx.state.shopping.checked[rangeKey(from, to)] ?? {};
  const lines = [...totals.values()]
    .map((t): ShoppingLine => {
      const amount = roundForShopping(t.amount);
      const bought = checked[t.ingredient.id];
      return {
        ...t,
        amount,
        bought: bought ?? 0,
        status: bought === undefined ? 'koupit' : bought >= amount ? 'koupeno' : 'dokoupit',
      };
    })
    .sort((a, b) => byName(a.ingredient, b.ingredient));

  return {
    sections: CATEGORIES.map((c) => ({
      category: c.id,
      name: c.name,
      lines: lines.filter((l) => l.ingredient.category === c.id),
    })).filter((s) => s.lines.length),
    unresolved: days.reduce((sum, d) => sum + unresolvedInDay(ctx, d).length, 0),
  };
}
