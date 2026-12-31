import { ALL, ALLERGEN_IDS, CATEGORIES, COURSES, MAX_DAYS, SEVERITY_IDS, UNIT_IDS } from '../constants';
import type { AppState } from '../types';

function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}
const isObj = (v: unknown): v is Record<string, any> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

/** Verze 1 neznala rozdělení dne na skupiny: všechna jídla byla pro všechny. */
function toV2(raw: Record<string, any>): Record<string, any> {
  if (raw.version !== 1 || !Array.isArray(raw.plan?.days)) return raw;
  const days = raw.plan.days.map((day: any) => ({
    ...day,
    parties: [],
    meals: Object.fromEntries(
      Object.entries(day?.meals ?? {}).map(([course, meals]) => [
        course,
        Array.isArray(meals) ? meals.map((m) => ({ ...m, partyId: ALL })) : meals,
      ]),
    ),
  }));
  return { ...raw, version: 2, plan: { ...raw.plan, days } };
}

/** Verze 3: recept má počet porcí, položka vlastní jednotku, den poznámku a nákup. */
function toV3(raw: Record<string, any>): Record<string, any> {
  if (raw.version !== 2 || !['ingredients', 'recipes'].every((k) => Array.isArray(raw[k]))) return raw;
  const units = new Map(raw.ingredients.map((i: any) => [i?.id, i?.unit]));
  const checked = Object.fromEntries(
    Object.entries(raw.shopping?.checked ?? {}).map(([range, items]) => [
      range,
      Object.fromEntries(Object.entries(items as Record<string, number>).map(([id, n]) => [id, { [units.get(id) as string]: n }])),
    ]),
  );
  return {
    ...raw,
    version: 3,
    ingredients: raw.ingredients.map((i: any) => ({ ...i, unchecked: false })),
    recipes: raw.recipes.map((r: any) => ({
      ...r, portions: 1, marks: '',
      items: Array.isArray(r?.items) ? r.items.map((it: any) => ({ ...it, unit: units.get(it?.ingredientId), note: '' })) : r?.items,
    })),
    plan: {
      ...raw.plan,
      days: raw.plan?.days?.map((d: any) => ({
        ...d, note: '', shoppingDay: false,
        // Dřív bylo množství náhrady v její vlastní jednotce.
        meals: isObj(d?.meals) ? Object.fromEntries(Object.entries(d.meals).map(([course, meals]) => [course,
          Array.isArray(meals) ? meals.map((m: any) => ({
            ...m,
            substitutions: Array.isArray(m?.substitutions) ? m.substitutions.map((x: any) =>
              x?.substituteId && units.get(x.substituteId) !== units.get(x.ingredientId)
                ? { ...x, unit: units.get(x.substituteId) } : x) : m?.substitutions,
          })) : meals])) : d?.meals,
      })),
    },
    shopping: { ...raw.shopping, checked, extras: [] },
  };
}

/** Kontrola načtených a importovaných dat. Neúplný soubor odmítneme celý. */
export function validateState(input: unknown): AppState {
  check(isObj(input), 'Soubor neobsahuje data jídelníčku.');
  const raw = toV3(toV2(input));
  check(raw.version === 3, 'Neznámá verze dat.');
  for (const key of ['groups', 'diners', 'ingredients', 'recipes'])
    check(Array.isArray(raw[key]), `V datech chybí část „${key}“.`);
  check(typeof raw.useCoefficients === 'boolean', 'Chybí nastavení koeficientů.');

  const courseIds = COURSES.map((c) => c.id as string);
  const ingredientIds = new Set<string>();
  for (const i of raw.ingredients) {
    check(
      isObj(i) && isStr(i.id) && isStr(i.name) && UNIT_IDS.includes(i.unit) && typeof i.unchecked === 'boolean' &&
        CATEGORIES.some((c) => c.id === i.category) && Array.isArray(i.substitutes) &&
        Array.isArray(i.allergens) && i.allergens.every((a: any) => ALLERGEN_IDS.includes(a)),
      'Poškozená surovina v datech.',
    );
    ingredientIds.add(i.id);
  }
  const recipeIds = new Set<string>();
  for (const r of raw.recipes) {
    check(
      isObj(r) && isStr(r.id) && isStr(r.name) && isStr(r.note) && isStr(r.marks) &&
        isNum(r.portions) && r.portions > 0 && Array.isArray(r.courses) && r.courses.every((c: any) => courseIds.includes(c)) &&
        Array.isArray(r.items) &&
        r.items.every((it: any) => isObj(it) && ingredientIds.has(it.ingredientId) && isStr(it.note) &&
          UNIT_IDS.includes(it.unit) && (it.amount === null || isNum(it.amount))),
      'Poškozený recept v datech.',
    );
    recipeIds.add(r.id);
  }
  const groupIds = ['standard', 'dite', 'vedouci'];
  check(
    raw.groups.length === 3 &&
      raw.groups.every(
        (g: any, i: number) => isObj(g) && g.id === groupIds[i] && isStr(g.name) && isNum(g.count) && isNum(g.coefficient),
      ),
    'Poškozené skupiny porcí v datech.',
  );
  for (const d of raw.diners)
    check(
      isObj(d) && isStr(d.id) && isStr(d.name) && groupIds.includes(d.groupId) && Array.isArray(d.restrictions) &&
        d.restrictions.every(
          (r: any) =>
            isObj(r) && isStr(r.id) && isStr(r.note) && SEVERITY_IDS.includes(r.severity) &&
            (r.allergen === 'vlastni' || ALLERGEN_IDS.includes(r.allergen)) && Array.isArray(r.ingredientIds),
        ),
      'Poškozený strávník v datech.',
    );
  check(isObj(raw.plan) && isStr(raw.plan.name) && Array.isArray(raw.plan.days), 'Chybí jídelníček.');
  check(
    raw.plan.startDate === null || (isStr(raw.plan.startDate) && /^\d{4}-\d{2}-\d{2}$/.test(raw.plan.startDate)),
    'Neplatné datum začátku.',
  );
  check(raw.plan.days.length >= 1 && raw.plan.days.length <= MAX_DAYS, `Jídelníček musí mít 1 až ${MAX_DAYS} dní.`);
  for (const day of raw.plan.days)
    check(
      isObj(day) && isStr(day.id) && isObj(day.meals) && Array.isArray(day.parties) &&
        isStr(day.note) && typeof day.shoppingDay === 'boolean' &&
        day.parties.every(
          (p: any) =>
            isObj(p) && isStr(p.id) && isStr(p.name) && isObj(p.counts) &&
            groupIds.every((g) => isNum(p.counts[g])) && Array.isArray(p.dinerIds),
        ) &&
        courseIds.every(
          (c) =>
            Array.isArray(day.meals[c]) &&
            day.meals[c].every(
              (m: any) =>
                isObj(m) && isStr(m.id) && isStr(m.partyId) && recipeIds.has(m.recipeId) && Array.isArray(m.substitutions) &&
                m.substitutions.every(
                  (s: any) =>
                    isObj(s) && isStr(s.dinerId) && isStr(s.ingredientId) &&
                    (s.substituteId === null || ingredientIds.has(s.substituteId)) &&
                    (s.ratio === null || isNum(s.ratio)),
                ),
            ),
        ),
      'Poškozený den v jídelníčku.',
    );
  const { shopping } = raw;
  const last = raw.plan.days.length - 1;
  check(
    isObj(shopping) && isNum(shopping.from) && isNum(shopping.to) && shopping.from <= shopping.to &&
      shopping.to <= last && isObj(shopping.checked) && Object.values(shopping.checked).every((c) => isObj(c) && Object.values(c).every(isObj)) &&
      Array.isArray(shopping.extras) &&
      shopping.extras.every((e: any) => isObj(e) && isStr(e.id) && isStr(e.text) && CATEGORIES.some((c) => c.id === e.category)),
    'Poškozený nákupní seznam v datech.',
  );
  return raw as unknown as AppState;
}
