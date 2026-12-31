import { ALL, CATEGORIES, COURSES, REST, SEVERITY_IDS } from '../constants';
import type {
  AppState, CategoryId, CourseId, Day, Diner, ExtraItem, GroupId, Ingredient, PlannedMeal, Recipe, Restriction, Severity, Substitution, Unit,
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

type Parties = Pick<Day, 'parties'>;

export interface Audience {
  people: number;
  diners: Diner[];
  /** Porce lidí bez omezení. */
  groupPortions: number;
  portions: number;
}

const assigned = (day: Parties, groupId: GroupId) => day.parties.reduce((sum, p) => sum + p.counts[groupId], 0);

/** Kdo jídlo jí. Neznámá skupina znamená všechny, ať se radši navaří víc než míň. */
export function audience(state: AppState, day: Parties, partyId: string): Audience {
  const party = day.parties.find((p) => p.id === partyId);
  const rest = partyId === REST && day.parties.length > 0;
  const counts = state.groups.map((g) => ({
    id: g.id,
    count: party ? party.counts[g.id] : rest ? Math.max(0, g.count - assigned(day, g.id)) : g.count,
  }));
  const diners = state.diners.filter((d) =>
    party ? party.dinerIds.includes(d.id) : !rest || !day.parties.some((p) => p.dinerIds.includes(d.id)),
  );
  const groupPortions = counts.reduce((sum, c) => sum + c.count * coefficient(state, c.id), 0);
  return {
    people: counts.reduce((sum, c) => sum + c.count, 0) + diners.length,
    diners,
    groupPortions,
    portions: groupPortions + diners.reduce((sum, d) => sum + coefficient(state, d.groupId), 0),
  };
}

/** Celý tábor. Strávníci s omezením se přičítají ke skupinám porcí. */
export const portionTotals = (state: AppState) => audience(state, { parties: [] }, ALL);

export const partyName = (day: Parties, partyId: string) =>
  partyId === REST ? 'V táboře' : day.parties.find((p) => p.id === partyId)?.name ?? 'Všichni';

/** Skupiny porcí, ze kterých je na výletech víc lidí, než kolik jich v táboře je. */
export const overAssigned = (state: AppState, day: Parties) =>
  state.groups.filter((g) => assigned(day, g.id) > g.count);

/** Části tábora, na které se v chodu zapomnělo. Prázdný chod se nehlásí. */
export function uncoveredParties(state: AppState, day: Day, course: CourseId): string[] {
  const meals = day.meals[course];
  if (!day.parties.length || !meals.length || meals.some((m) => m.partyId === ALL)) return [];
  return [REST, ...day.parties.map((p) => p.id)].filter(
    (id) => !meals.some((m) => m.partyId === id) && audience(state, day, id).people > 0,
  );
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

export function mealConflicts(ctx: Ctx, meal: Omit<PlannedMeal, 'id'>, day: Parties): Conflict[] {
  const recipe = ctx.recipes.get(meal.recipeId);
  if (!recipe) return [];
  const { diners } = audience(ctx.state, day, meal.partyId);
  const result: Conflict[] = [];
  for (const id of new Set(recipe.items.map((i) => i.ingredientId))) {
    const ingredient = ctx.ingredients.get(id);
    if (!ingredient) continue;
    for (const diner of diners) {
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

export const recipeConflicts = (ctx: Ctx, recipeId: string, day: Parties, partyId: string) =>
  mealConflicts(ctx, { recipeId, partyId, substitutions: [] }, day);

export const dayMeals = (day: Day): PlannedMeal[] => COURSES.flatMap((c) => day.meals[c.id]);

export const unresolvedInDay = (ctx: Ctx, day: Day): Conflict[] =>
  dayMeals(day).flatMap((m) => mealConflicts(ctx, m, day).filter((c) => !c.resolved));

/** Vlastní omezení bez přiřazených surovin aplikace neumí sama pohlídat. */
export const uncheckableDiners = (state: AppState): Diner[] =>
  state.diners.filter((d) => d.restrictions.some((r) => r.allergen === 'vlastni' && !r.ingredientIds.length));

export interface Need {
  ingredient: Ingredient;
  unit: Unit;
  amount: number;
  /** Část množství, která vznikla z náhrad. */
  substituteAmount: number;
  /** Aspoň jeden recept surovinu uvádí bez množství. */
  asNeeded: boolean;
  substitute: boolean;
}

/** Suroviny na jedno jídlo pro ty, kdo ho jedí, včetně náhrad. */
export function mealNeeds(ctx: Ctx, meal: PlannedMeal, day: Parties): Need[] {
  const recipe = ctx.recipes.get(meal.recipeId);
  if (!recipe) return [];
  const { groupPortions, diners } = audience(ctx.state, day, meal.partyId);
  const conflicts = mealConflicts(ctx, meal, day);
  const needs = new Map<string, Need>();
  const add = (id: string, unit: Unit, amount: number | null, isSubstitute: boolean) => {
    const ingredient = ctx.ingredients.get(id);
    if (!ingredient || (amount !== null && amount <= 0)) return;
    const key = `${id}|${unit}`;
    const need = needs.get(key) ?? {
      ingredient, unit, amount: 0, substituteAmount: 0, asNeeded: false, substitute: isSubstitute,
    };
    if (amount === null) need.asNeeded = true;
    else need.amount += amount;
    if (isSubstitute) need.substituteAmount += amount ?? 0;
    else need.substitute = false;
    needs.set(key, need);
  };

  for (const item of recipe.items) {
    const perPortion = item.amount === null ? null : item.amount / recipe.portions;
    let portions = groupPortions;
    for (const diner of diners) {
      const coef = coefficient(ctx.state, diner.groupId);
      const sub = conflicts.find(
        (c) => c.diner.id === diner.id && c.ingredient.id === item.ingredientId,
      )?.substitution;
      if (!sub) portions += coef;
      else if (sub.substituteId)
        add(sub.substituteId, sub.unit ?? item.unit, perPortion === null ? null : perPortion * (sub.ratio ?? 0) * coef, true);
    }
    if (portions > 0) add(item.ingredientId, item.unit, perPortion === null ? null : perPortion * portions, false);
  }
  return [...needs.values()];
}

export type ShoppingStatus = 'koupit' | 'dokoupit' | 'koupeno';
export interface Amount { unit: Unit; amount: number }

/** Jedna surovina v nákupu. Prázdné `amounts` = koupit podle potřeby. */
export interface ShoppingLine {
  ingredient: Ingredient;
  amounts: Amount[];
  /** Kolik ještě chybí, když množství po odškrtnutí narostlo. */
  missing: Amount[];
  asNeeded: boolean;
  /** Celá položka se kupuje jen jako náhrada. */
  substitute: boolean;
  substituteAmounts: Amount[];
  status: ShoppingStatus;
}

export interface ShoppingList {
  sections: { category: CategoryId; name: string; lines: ShoppingLine[]; extras: ExtraItem[] }[];
  unresolved: number;
  /** Jídla, ke kterým chybí suroviny, takže v nákupu nejsou. */
  withoutItems: string[];
}

export const rangeKey = (from: number, to: number) => `${from}-${to}`;

export function shoppingList(ctx: Ctx, from: number, to: number): ShoppingList {
  const totals = new Map<string, Need[]>();
  const withoutItems = new Set<string>();
  const days = ctx.state.plan.days.slice(from, to + 1);
  for (const { meal, day } of days.flatMap((d) => dayMeals(d).map((m) => ({ meal: m, day: d })))) {
    const recipe = ctx.recipes.get(meal.recipeId);
    if (recipe && !recipe.items.length) withoutItems.add(recipe.name);
    for (const need of mealNeeds(ctx, meal, day)) {
      const list = totals.get(need.ingredient.id) ?? [];
      const total = list.find((n) => n.unit === need.unit);
      if (total) {
        total.amount += need.amount;
        total.substituteAmount += need.substituteAmount;
        total.asNeeded ||= need.asNeeded;
        total.substitute &&= need.substitute;
      } else list.push({ ...need });
      totals.set(need.ingredient.id, list);
    }
  }
  const checked = ctx.state.shopping.checked[rangeKey(from, to)] ?? {};
  const round = (needs: Need[], value: (n: Need) => number): Amount[] =>
    needs.filter((n) => value(n) > 0).map((n) => ({ unit: n.unit, amount: roundForShopping(value(n)) }));
  const lines = [...totals.values()]
    .map((needs): ShoppingLine => {
      const { ingredient } = needs[0];
      const amounts = round(needs, (n) => n.amount);
      const bought = checked[ingredient.id];
      const missing = amounts
        .map((a) => ({ unit: a.unit, amount: a.amount - (bought?.[a.unit] ?? 0) }))
        .filter((a) => a.amount > 0);
      return {
        ingredient, amounts, missing,
        asNeeded: needs.some((n) => n.asNeeded),
        substitute: needs.every((n) => n.substitute),
        substituteAmounts: round(needs, (n) => n.substituteAmount),
        status: !bought ? 'koupit' : missing.length ? 'dokoupit' : 'koupeno',
      };
    })
    .sort((a, b) => byName(a.ingredient, b.ingredient));

  return {
    sections: CATEGORIES.map((c) => ({
      category: c.id,
      name: c.name,
      lines: lines.filter((l) => l.ingredient.category === c.id),
      extras: ctx.state.shopping.extras.filter((e) => e.category === c.id),
    })).filter((s) => s.lines.length || s.extras.length),
    unresolved: days.reduce((sum, d) => sum + unresolvedInDay(ctx, d).length, 0),
    withoutItems: [...withoutItems],
  };
}

/** Doplní první doporučenou náhradu, která strávníkovi vyhovuje. Zbytek nechá na člověku. */
export function fillSuggested(state: AppState): AppState {
  const ctx = makeCtx(state);
  const fill = (meal: PlannedMeal, day: Day): PlannedMeal => {
    const added = mealConflicts(ctx, meal, day).flatMap((c): Substitution[] => {
      if (c.substitution) return [];
      const id = c.ingredient.substitutes.find((x) => {
        const i = ctx.ingredients.get(x);
        return i && !matchingRestrictions(i, c.diner).length;
      });
      return id ? [{ dinerId: c.diner.id, ingredientId: c.ingredient.id, substituteId: id, ratio: 1 }] : [];
    });
    return added.length ? { ...meal, substitutions: [...meal.substitutions, ...added] } : meal;
  };
  const days = state.plan.days.map((day) => ({
    ...day,
    meals: Object.fromEntries(COURSES.map(({ id }) => [id, day.meals[id].map((m) => fill(m, day))])) as Day['meals'],
  }));
  return { ...state, plan: { ...state.plan, days } };
}

/** Úseky mezi nákupními dny: každý nákup vystačí do dne před dalším. */
export function shoppingTrips(state: AppState): { from: number; to: number }[] {
  const starts = state.plan.days.flatMap((d, i) => (d.shoppingDay ? [i] : []));
  return starts.map((from, i) => ({ from, to: (starts[i + 1] ?? state.plan.days.length) - 1 }));
}
