import { describe, expect, it } from 'vitest';
import { createSeed } from '../../data/seed';
import { fillSuggested, makeCtx, shoppingList, shoppingTrips, unresolvedInDay } from '../calc';
import { menuHtml, menuXlsx, shoppingDocx, shoppingText } from '../export';
import { createFixture } from '../fixture';
import { validateState } from '../validate';
import { readDocx } from './docx';
import { applyMenu, matchRecipe, parseMenu, suggestRecipes } from './menu';
import { applyRecipes, parseItem, parseRecipes } from './recipes';
import { readXlsx, toSerial, type Cell } from './xlsx';

describe('řádek receptu', () => {
  it.each([
    ['Lučina – 1,3 kg', 'Lučina', 1300, 'g'],
    ['Mléko – 8 - 10 kartonů', 'Mléko', 10, 'bal'],
    ['50 vajec od šťastných slepic', 'vajec od šťastných slepic', 50, 'ks'],
    ['Okurky – 6 ks + 10x', 'Okurky', 16, 'ks'],
    ['Česnek – půl palice', 'Česnek', 0.5, 'palice'],
    ['Krájená Rajčata v plechovce – 7,5  kg', 'Krájená Rajčata v plechovce', 7500, 'g'],
    ['těstoviny-1,2 kg', 'těstoviny', 1200, 'g'],
    ['cukr krupice - cca 10 PL', 'cukr krupice', 10, 'PL'],
    ['Med', 'Med', null, null],
  ])('%s', (line, name, amount, unit) => {
    expect(parseItem(line)).toMatchObject({ name, amount, unit });
  });
  it('odchylky nechá v poznámce', () => {
    expect(parseItem('Tortilly - 50 ks + 4 bzl')).toMatchObject({ amount: 50, unit: 'ks', note: '50 ks + 4 bzl' });
  });
});

it('recepty z odrážek: skupina receptů, části receptu a přepsání stejnojmenného', () => {
  const p = (level: number, text: string) => ({ level, text });
  const parsed = parseRecipes([
    p(0, 'Večeře'), p(1, 'Zelňačka'), p(2, 'zelí'), p(3, 'cibule - 3 ks'), p(3, 'sůl, pepř'), p(2, 'cibule - 1 kg'),
    p(1, 'Salátky'), p(2, 'Caprese'), p(3, 'Rajčata – 3 kg'), p(2, 'Okurkový'), p(3, '25 ks okurek'),
  ]);
  expect(parsed.map((r) => [r.name, r.items.length])).toEqual([['Zelňačka', 4], ['Caprese', 1], ['Okurkový', 1]]);
  const once = applyRecipes(createFixture(), parsed, 50, 10);
  const twice = applyRecipes(once, parsed, 60, 10);
  expect(twice.recipes).toHaveLength(once.recipes.length);
  expect(twice.recipes.find((r) => r.name === 'Zelňačka')).toMatchObject({ portions: 60, courses: ['vecere'] });
  expect(() => validateState(twice)).not.toThrow();
});

it('jídelníček: opraví rok podle dne v týdnu, pozná puťák, nákup, počty a intolerance', () => {
  const c = (row: number, col: number, value: string | number, fill?: string): Cell => ({ row, col, value, fill });
  const menu = parseMenu([
    c(0, 2, 'Snídaně'), c(0, 4, 'Svačina'), c(0, 6, 'Oběd'), c(0, 8, 'Svačina No. 2'), c(0, 10, 'Večeře'), c(0, 12, 'Nákup'), c(0, 13, 'Host'),
    c(1, 0, toSerial('2026-07-18')), c(1, 1, 'so'), c(1, 2, 'čaj'), c(2, 2, 'buchty'), c(1, 6, 'guláš🐮', 'B4A7D6'), c(1, 12, '', '6AA84F'), c(1, 13, 'toast'),
    c(4, 0, toSerial('2025-07-19')), c(4, 1, 'ne'), c(4, 10, 'rizoto 🍅'),
    c(1, 16, 'skautky na puťáku', 'B4A7D6'), c(3, 16, 'světlušky'), c(3, 17, 25), c(4, 16, 'celkem'), c(4, 17, 25),
    c(6, 16, 'Intolerance'), c(7, 16, 'Host'), c(7, 17, 'laktóza'),
  ]);
  expect(menu.startDate).toBe('2026-07-18');
  expect(menu.days).toHaveLength(2);
  expect(menu.days[0]).toMatchObject({ shoppingDay: true, away: ['skautky'], note: 'Host: toast' });
  expect(menu.days[0].meals).toEqual([
    { course: 'snidane', name: 'čaj', marks: '' }, { course: 'obed', name: 'guláš', marks: '🐮' }, { course: 'snidane', name: 'buchty', marks: '' },
  ]);
  const s = applyMenu(createFixture(), menu, suggestRecipes(menu, createFixture().recipes), true);
  expect(() => validateState(s)).not.toThrow();
  expect(s.groups.find((g) => g.id === 'dite')).toMatchObject({ name: 'Světlušky', count: 24 });
  expect(s.diners[0].restrictions[0].allergen).toBe('laktoza');
});

describe('výchozí data', () => {
  const seed = createSeed();
  it('páruje názvy z tabulky s recepty', () => {
    const match = (name: string) => matchRecipe(seed.recipes.filter((r) => r.items.length), name)?.name;
    expect(match('noky s rajčaty')).toBe('Gnocchi s rajčatovou omáčkou');
    expect(match('sýrový uzel')).not.toBe('Sýrová pomazánka');
    expect(match('míša dort')).toBe('Míša řezy');
    expect(match('tvarohová pomazánka s jarní cibulkou')).toBeUndefined();
  });
  it('tábor 18. 7. až 1. 8. 2026 pro 52 lidí, 7 nákupů, bez jmen', () => {
    expect(seed.plan).toMatchObject({ startDate: '2026-07-18' });
    expect(seed.plan.days).toHaveLength(15);
    expect(shoppingTrips(seed)).toHaveLength(7);
    expect(seed.groups.reduce((n, g) => n + g.count, 0) + seed.diners.length).toBe(52);
    expect(seed.diners.every((d) => /^Strávník \d+$/.test(d.name))).toBe(true);
  });
  it('vyvezená tabulka se načte zpět se stejnými jídly', async () => {
    const menu = parseMenu(await readXlsx(await menuXlsx(seed).arrayBuffer()));
    const back = applyMenu(seed, menu, suggestRecipes(menu, seed.recipes), true);
    const names = (s: typeof seed) =>
      s.plan.days.map((d) => Object.values(d.meals).map((ms) => ms.map((m) => s.recipes.find((r) => r.id === m.recipeId)!.name)));
    expect(names(back)).toEqual(names(seed));
    expect(back.plan.startDate).toBe(seed.plan.startDate);
    expect(back.plan.days.map((d) => d.shoppingDay)).toEqual(seed.plan.days.map((d) => d.shoppingDay));
    expect(back.recipes).toHaveLength(seed.recipes.length);
    expect(back.groups.map((g) => g.count)).toEqual(seed.groups.map((g) => g.count));
    expect(back.diners.map((d) => d.restrictions.map((r) => r.allergen))).toEqual(seed.diners.map((d) => d.restrictions.map((r) => r.allergen)));
    expect(menuHtml(seed)).toContain('Butter chicken');
  });
  it('nákup jde vyvézt jako dokument', async () => {
    const list = shoppingList(makeCtx(seed), 0, 1);
    const text = shoppingText('Nákup', list);
    expect(text).toContain('[ ] Celé kuře - 5 ks');
    expect((await readDocx(await shoppingDocx('Nákup', list).arrayBuffer())).map((p) => p.text)).toContain('☐ Celé kuře - 5 ks');
  });
});

it('doporučené náhrady nikdy nevyberou nevhodnou surovinu', () => {
  const s = fillSuggested(createFixture());
  const count = (x: typeof s) => x.plan.days.reduce((n, d) => n + unresolvedInDay(makeCtx(x), d).length, 0);
  expect(count(s)).toBeLessThan(count(createFixture()));
  expect(fillSuggested(s)).toEqual(s);
});
