import { describe, expect, it } from 'vitest';
import { createFixture } from './fixture';
import type { AppState } from '../types';
import { audience, makeCtx, mealConflicts, mealNeeds, portionTotals, shoppingList, uncoveredParties } from './calc';
import { formatAmount, plural } from './format';
import { allMeals, duplicateDay, findMeal, moveDay, moveMeal, removeDay, setDayCount, setParties, swapMeals, updateMeal } from './plan';
import { validateState } from './validate';

const need = (s: AppState, mealId: string, ing: string) =>
  mealNeeds(makeCtx(s), findMeal(s, mealId)!.meal, findMeal(s, mealId)!.day).find((n) => n.ingredient.id === ing)?.amount ?? 0;
const mealOf = (s: AppState, day: number, recipeId: string) =>
  allMeals(s).find((l) => l.dayIndex === day && l.meal.recipeId === recipeId)!.meal;
const line = (s: AppState, from: number, to: number, ing: string) =>
  shoppingList(makeCtx(s), from, to).sections.flatMap((x) => x.lines).find((l) => l.ingredient.id === ing);

describe('porce a suroviny', () => {
  it('počítá skupiny, strávníky navíc a koeficienty', () => {
    const s = createFixture();
    // 2×1 + 24×0,8 + 5×1,2 = 27,2; strávníci 3×0,8 + 1,2 = 3,6
    expect(portionTotals(s).people).toBe(35);
    expect(portionTotals(s).portions).toBeCloseTo(30.8);
    expect(portionTotals({ ...s, useCoefficients: false }).portions).toBe(35);
  });

  it('náhrada se odečte od původní suroviny a přičte k nové', () => {
    const s = createFixture();
    const id = mealOf(s, 0, 'bolonske').id;
    expect(need(s, id, 'spagety')).toBeCloseTo(100 * 30);
    expect(need(s, id, 'spagety-bl')).toBeCloseTo(100 * 0.8);
  });

  it('vynechaná surovina se nekupuje, poměr náhrady se započte', () => {
    const s = createFixture();
    const id = mealOf(s, 0, 'bolonske').id;
    const set = (substituteId: string | null, ratio: number | null) =>
      updateMeal(s, id, (m) => ({ ...m, substitutions: [{ dinerId: 'matej', ingredientId: 'syr', substituteId, ratio }] }));
    expect(need(set(null, null), id, 'syr')).toBeCloseTo(20 * 30);
    expect(need(set('syr-bl', 1.5), id, 'syr-bl')).toBeCloseTo(20 * 1.5 * 0.8);
  });

  it('náhrada po odebrání strávníka nebo alergie neovlivní výpočet', () => {
    const s = createFixture();
    const id = mealOf(s, 0, 'bolonske').id;
    const healed = { ...s, diners: s.diners.map((d) => (d.id === 'anicka' ? { ...d, restrictions: [] } : d)) };
    expect(need(healed, id, 'spagety-bl')).toBe(0);
    expect(need(healed, id, 'spagety')).toBeCloseTo(100 * 30.8);
  });
});

describe('varování', () => {
  it('najde alergeny i vlastní omezení', () => {
    const s = createFixture();
    const c = mealConflicts(makeCtx(s), mealOf(s, 2, 'palacinky'), s.plan.days[2]);
    expect(c.map((x) => `${x.diner.id}:${x.ingredient.id}`).sort()).toEqual(['anicka:mouka', 'matej:mleko', 'tomas:marmelada']);
    expect(c.every((x) => !x.resolved)).toBe(true);
  });

  it('náhrada s alergenem ani náhrada bez množství konflikt nevyřeší', () => {
    const s = createFixture();
    const m = mealOf(s, 2, 'palacinky');
    const status = (substituteId: string, ratio: number | null) =>
      mealConflicts(makeCtx(s), { ...m, substitutions: [{ dinerId: 'matej', ingredientId: 'mleko', substituteId, ratio }] }, s.plan.days[2])
        .find((x) => x.diner.id === 'matej')!.status;
    expect(status('jogurt', 1)).toBe('nahrada-nevhodna');
    expect(status('mleko-bl', null)).toBe('chybi-mnozstvi');
    expect(status('mleko-bl', 1)).toBe('nahrazeno');
  });
});

describe('přehazování', () => {
  it('přesune a prohodí jídla i s náhradami', () => {
    const s = createFixture();
    const a = mealOf(s, 0, 'bolonske');
    const b = mealOf(s, 1, 'cockova');
    const moved = moveMeal(s, a.id, 'den-3', 'vecere');
    expect(moved.plan.days[2].meals.vecere.at(-1)).toEqual(a);
    expect(allMeals(moved)).toHaveLength(allMeals(s).length);
    const swapped = swapMeals(s, a.id, b.id);
    expect(swapped.plan.days[1].meals.vecere).toEqual([a]);
    expect(swapped.plan.days[0].meals.obed[1]).toEqual(b);
  });

  it('duplikuje den s novými id a drží limit dní', () => {
    const s = duplicateDay(createFixture(), 'den-1');
    expect(s.plan.days).toHaveLength(5);
    expect(s.plan.days[1].meals.obed.map((m) => m.recipeId)).toEqual(['cockova', 'bolonske']);
    const ids = allMeals(s).map((l) => l.meal.id);
    expect(new Set(ids).size).toBe(ids.length);
    const full = setDayCount(s, 99);
    expect(full.plan.days).toHaveLength(31);
    expect(duplicateDay(full, 'den-1')).toBe(full);
  });

  it('přesune celý den a ořízne nákupní rozsah po smazání', () => {
    const s = createFixture();
    expect(moveDay(s, 'den-1', 2).plan.days.map((d) => d.id)).toEqual(['den-2', 'den-3', 'den-1', 'den-4']);
    expect(moveDay(s, 'den-4', 0).plan.days[0].id).toBe('den-4');
    expect(removeDay(s, 'den-4').shopping.to).toBe(2);
  });
});

describe('nákup', () => {
  it('sečte rozsah dnů a kusy zaokrouhlí až nakonec', () => {
    const s = createFixture();
    // Jablka: dny 1, 3 a 4 po 30,8 ks = 92,4
    expect(line(s, 0, 3, 'jablko')!.amounts[0].amount).toBe(93);
    expect(line(s, 0, 0, 'jablko')!.amounts[0].amount).toBe(31);
  });

  it('po navýšení porcí chce odškrtnutou položku dokoupit', () => {
    const s = createFixture();
    s.shopping.checked = { '0-0': { jablko: { ks: 31 } } };
    expect(line(s, 0, 0, 'jablko')!.status).toBe('koupeno');
    s.groups[0].count += 10;
    expect(line(s, 0, 0, 'jablko')).toMatchObject({ status: 'dokoupit', missing: [{ unit: 'ks', amount: 10 }], amounts: [{ unit: 'ks', amount: 41 }] });
    expect(line(s, 0, 3, 'jablko')!.status).toBe('koupit');
  });
});

it('ověří data a odmítne poškozená', () => {
  const s = JSON.parse(JSON.stringify(createFixture()));
  expect(validateState(s)).toEqual(createFixture());
  s.recipes[0].items[0].ingredientId = 'neexistuje';
  expect(() => validateState(s)).toThrow('Poškozený recept');
});

it('formátuje česky', () => {
  expect(formatAmount(2500, 'g')).toBe('2,5 kg');
  expect(formatAmount(80, 'ml')).toBe('80 ml');
  expect([1, 3, 5].map((n) => plural(n, 'den', 'dny', 'dní'))).toEqual(['1 den', '3 dny', '5 dní']);
});

describe('skupiny v jednom dni', () => {
  it('rozdělí porce, alergiky i suroviny', () => {
    const s = createFixture();
    const day = s.plan.days[3];
    const trip = audience(s, day, 'vylet');
    const camp = audience(s, day, 'tabor');
    expect([trip.people, camp.people]).toEqual([16, 19]);
    // Výlet: 12×0,8 + 2×1,2 + 2×0,8 = 13,6
    expect(trip.portions).toBeCloseTo(13.6);
    expect(trip.portions + camp.portions).toBeCloseTo(portionTotals(s).portions);
    expect(need(s, mealOf(s, 3, 'balicek').id, 'sunka')).toBeCloseTo(40 * 13.6);
    // Matěj je na výletě, špagety v táboře ho neohrozí
    expect(mealConflicts(makeCtx(s), mealOf(s, 3, 'bolonske'), day).map((c) => c.diner.id)).toEqual(['anicka']);
  });

  it('pozná skupinu bez jídla', () => {
    const s = createFixture();
    expect(uncoveredParties(s, s.plan.days[3], 'obed')).toEqual([]);
    const gone = updateMeal(s, mealOf(s, 3, 'balicek').id, (m) => ({ ...m, partyId: 'tabor' }));
    expect(uncoveredParties(gone, gone.plan.days[3], 'obed')).toEqual(['vylet']);
    expect(uncoveredParties(s, s.plan.days[3], 'vecere')).toEqual([]);
  });

  it('při přesunu jinam a zrušení skupiny nenechá jídlo bez strávníků', () => {
    const s = createFixture();
    const id = mealOf(s, 3, 'balicek').id;
    expect(findMeal(moveMeal(s, id, 'den-1', 'obed'), id)!.meal.partyId).toBe('vsichni');
    expect(findMeal(duplicateDay(s, 'den-4'), id)!.meal.partyId).toBe('vylet');
    expect(duplicateDay(s, 'den-4').plan.days[4].meals.obed[1].partyId).toBe('vylet');
    expect(findMeal(setParties(s, 'den-4', []), id)!.meal.partyId).toBe('vsichni');
    const other = { id: 'jina', name: 'Jiná', counts: { standard: 0, dite: 1, vedouci: 0 }, dinerIds: [] };
    expect(findMeal(setParties(s, 'den-4', [other]), id)!.meal.partyId).toBe('tabor');
  });

  it('převede data z verze bez skupin', () => {
    const old = JSON.parse(JSON.stringify(createFixture()));
    old.version = 1;
    old.shopping = { from: 0, to: 3, checked: { '0-3': { jablko: 93 } } };
    for (const i of old.ingredients) delete i.unchecked;
    for (const r of old.recipes) {
      delete r.portions; delete r.marks;
      for (const i of r.items) { delete i.unit; delete i.note; }
    }
    for (const d of old.plan.days) {
      delete d.parties; delete d.note; delete d.shoppingDay;
      for (const m of Object.values(d.meals).flat() as any[]) delete m.partyId;
    }
    const s = validateState(old);
    expect(s.version).toBe(3);
    expect(s.recipes).toEqual(createFixture().recipes);
    expect(line(s, 0, 3, 'jablko')!.status).toBe('koupeno');
    expect(allMeals(s).every((l) => l.meal.partyId === 'vsichni' && l.day.parties.length === 0)).toBe(true);
  });
});

it('sčítá recepty na celý tábor, různé jednotky a suroviny podle potřeby', () => {
  const s = createFixture();
  s.useCoefficients = false;
  const cockova = s.recipes.find((r) => r.id === 'cockova')!;
  cockova.portions = 35;
  cockova.items = [
    { ingredientId: 'cibule', amount: 5, unit: 'ks', note: '' },
    { ingredientId: 'cibule', amount: 1000, unit: 'g', note: '' },
    { ingredientId: 'olej', amount: null, unit: 'ml', note: '' },
  ];
  const day = s.plan.days[1];
  day.meals = { snidane: [], svacina1: [], obed: [], svacina2: [], vecere: [mealOf(s, 1, 'cockova')] };
  expect(line(s, 1, 1, 'cibule')!.amounts).toEqual([{ unit: 'ks', amount: 5 }, { unit: 'g', amount: 1000 }]);
  expect(line(s, 1, 1, 'olej')).toMatchObject({ amounts: [], asNeeded: true, status: 'koupit' });
});
