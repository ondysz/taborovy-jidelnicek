import { describe, expect, it } from 'vitest';
import { createSeed } from '../data/seed';
import type { AppState } from '../types';
import { makeCtx, mealConflicts, mealNeeds, portionTotals, shoppingList } from './calc';
import { formatAmount, plural } from './format';
import { allMeals, duplicateDay, findMeal, moveDay, moveMeal, removeDay, setDayCount, swapMeals, updateMeal } from './plan';
import { validateState } from './validate';

const need = (s: AppState, mealId: string, ing: string) =>
  mealNeeds(makeCtx(s), findMeal(s, mealId)!.meal).find((n) => n.ingredient.id === ing)?.amount ?? 0;
const mealOf = (s: AppState, day: number, recipeId: string) =>
  allMeals(s).find((l) => l.dayIndex === day && l.meal.recipeId === recipeId)!.meal;
const line = (s: AppState, from: number, to: number, ing: string) =>
  shoppingList(makeCtx(s), from, to).sections.flatMap((x) => x.lines).find((l) => l.ingredient.id === ing);

describe('porce a suroviny', () => {
  it('počítá skupiny, strávníky navíc a koeficienty', () => {
    const s = createSeed();
    // 2×1 + 24×0,8 + 5×1,2 = 27,2; strávníci 3×0,8 + 1,2 = 3,6
    expect(portionTotals(s).people).toBe(35);
    expect(portionTotals(s).portions).toBeCloseTo(30.8);
    expect(portionTotals({ ...s, useCoefficients: false }).portions).toBe(35);
  });

  it('náhrada se odečte od původní suroviny a přičte k nové', () => {
    const s = createSeed();
    const id = mealOf(s, 0, 'bolonske').id;
    expect(need(s, id, 'spagety')).toBeCloseTo(100 * 30);
    expect(need(s, id, 'spagety-bl')).toBeCloseTo(100 * 0.8);
  });

  it('vynechaná surovina se nekupuje, poměr náhrady se započte', () => {
    const s = createSeed();
    const id = mealOf(s, 0, 'bolonske').id;
    const set = (substituteId: string | null, ratio: number | null) =>
      updateMeal(s, id, (m) => ({ ...m, substitutions: [{ dinerId: 'matej', ingredientId: 'syr', substituteId, ratio }] }));
    expect(need(set(null, null), id, 'syr')).toBeCloseTo(20 * 30);
    expect(need(set('syr-bl', 1.5), id, 'syr-bl')).toBeCloseTo(20 * 1.5 * 0.8);
  });

  it('náhrada po odebrání strávníka nebo alergie neovlivní výpočet', () => {
    const s = createSeed();
    const id = mealOf(s, 0, 'bolonske').id;
    const healed = { ...s, diners: s.diners.map((d) => (d.id === 'anicka' ? { ...d, restrictions: [] } : d)) };
    expect(need(healed, id, 'spagety-bl')).toBe(0);
    expect(need(healed, id, 'spagety')).toBeCloseTo(100 * 30.8);
  });
});

describe('varování', () => {
  it('najde alergeny i vlastní omezení', () => {
    const s = createSeed();
    const c = mealConflicts(makeCtx(s), mealOf(s, 2, 'palacinky'));
    expect(c.map((x) => `${x.diner.id}:${x.ingredient.id}`).sort()).toEqual(['anicka:mouka', 'matej:mleko', 'tomas:marmelada']);
    expect(c.every((x) => !x.resolved)).toBe(true);
  });

  it('náhrada s alergenem ani náhrada bez množství konflikt nevyřeší', () => {
    const s = createSeed();
    const m = mealOf(s, 2, 'palacinky');
    const status = (substituteId: string, ratio: number | null) =>
      mealConflicts(makeCtx(s), { ...m, substitutions: [{ dinerId: 'matej', ingredientId: 'mleko', substituteId, ratio }] })
        .find((x) => x.diner.id === 'matej')!.status;
    expect(status('jogurt', 1)).toBe('nahrada-nevhodna');
    expect(status('mleko-bl', null)).toBe('chybi-mnozstvi');
    expect(status('mleko-bl', 1)).toBe('nahrazeno');
  });
});

describe('přehazování', () => {
  it('přesune a prohodí jídla i s náhradami', () => {
    const s = createSeed();
    const a = mealOf(s, 0, 'bolonske');
    const b = mealOf(s, 1, 'cockova');
    const moved = moveMeal(s, a.id, 'den-3', 'vecere');
    expect(moved.plan.days[2].meals.vecere.at(-1)).toEqual(a);
    expect(allMeals(moved)).toHaveLength(allMeals(s).length);
    const swapped = swapMeals(s, a.id, b.id);
    expect(swapped.plan.days[1].meals.vecere).toEqual([a]);
    expect(swapped.plan.days[0].meals.obed[1]).toEqual(b);
  });

  it('duplikuje den s novými id a drží limit 14 dní', () => {
    const s = duplicateDay(createSeed(), 'den-1');
    expect(s.plan.days).toHaveLength(5);
    expect(s.plan.days[1].meals.obed.map((m) => m.recipeId)).toEqual(['cockova', 'bolonske']);
    const ids = allMeals(s).map((l) => l.meal.id);
    expect(new Set(ids).size).toBe(ids.length);
    const full = setDayCount(s, 99);
    expect(full.plan.days).toHaveLength(14);
    expect(duplicateDay(full, 'den-1')).toBe(full);
  });

  it('přesune celý den a ořízne nákupní rozsah po smazání', () => {
    const s = createSeed();
    expect(moveDay(s, 'den-1', 2).plan.days.map((d) => d.id)).toEqual(['den-2', 'den-3', 'den-1', 'den-4']);
    expect(moveDay(s, 'den-4', 0).plan.days[0].id).toBe('den-4');
    expect(removeDay(s, 'den-4').shopping.to).toBe(2);
  });
});

describe('nákup', () => {
  it('sečte rozsah dnů a kusy zaokrouhlí až nakonec', () => {
    const s = createSeed();
    // Jablka: dny 1, 3 a 4 po 30,8 ks = 92,4
    expect(line(s, 0, 3, 'jablko')!.amount).toBe(93);
    expect(line(s, 0, 0, 'jablko')!.amount).toBe(31);
  });

  it('po navýšení porcí chce odškrtnutou položku dokoupit', () => {
    const s = createSeed();
    s.shopping.checked = { '0-0': { jablko: 31 } };
    expect(line(s, 0, 0, 'jablko')!.status).toBe('koupeno');
    s.groups[0].count += 10;
    expect(line(s, 0, 0, 'jablko')).toMatchObject({ status: 'dokoupit', bought: 31, amount: 41 });
    expect(line(s, 0, 3, 'jablko')!.status).toBe('koupit');
  });
});

it('ověří data a odmítne poškozená', () => {
  const s = JSON.parse(JSON.stringify(createSeed()));
  expect(validateState(s)).toEqual(createSeed());
  s.recipes[0].items[0].ingredientId = 'neexistuje';
  expect(() => validateState(s)).toThrow('Poškozený recept');
});

it('formátuje česky', () => {
  expect(formatAmount(2500, 'g')).toBe('2,5 kg');
  expect(formatAmount(80, 'ml')).toBe('80 ml');
  expect([1, 3, 5].map((n) => plural(n, 'den', 'dny', 'dní'))).toEqual(['1 den', '3 dny', '5 dní']);
});
