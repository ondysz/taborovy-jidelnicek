import type { AllergenId, AppState, CategoryId, CourseId, Ingredient, PlannedMeal, Recipe, Unit } from '../types';

const ing = (
  id: string, name: string, unit: Unit, category: CategoryId,
  allergens: AllergenId[] = [], substitutes: string[] = [],
): Ingredient => ({ id, name, unit, category, allergens, substitutes, unchecked: false });

const ingredients: Ingredient[] = [
  ing('chleb', 'Chléb', 'g', 'pecivo', ['lepek'], ['chleb-bl']),
  ing('chleb-bl', 'Chléb bezlepkový', 'g', 'pecivo'),
  ing('rohlik', 'Rohlík', 'ks', 'pecivo', ['lepek'], ['rohlik-bl']),
  ing('rohlik-bl', 'Rohlík bezlepkový', 'ks', 'pecivo'),
  ing('maslo', 'Máslo', 'g', 'mlecne', ['laktoza', 'mleko'], ['margarin']),
  ing('margarin', 'Margarín rostlinný', 'g', 'mlecne'),
  ing('mleko', 'Mléko', 'ml', 'mlecne', ['laktoza', 'mleko'], ['mleko-bl', 'napoj-ryze']),
  ing('mleko-bl', 'Mléko bezlaktózové', 'ml', 'mlecne', ['mleko'], ['napoj-ryze']),
  ing('napoj-ryze', 'Rýžový nápoj', 'ml', 'suche'),
  ing('smetana', 'Smetana na vaření', 'ml', 'mlecne', ['laktoza', 'mleko'], ['smetana-bl']),
  ing('smetana-bl', 'Smetana bezlaktózová', 'ml', 'mlecne', ['mleko']),
  ing('syr', 'Sýr eidam', 'g', 'mlecne', ['laktoza', 'mleko'], ['syr-bl', 'sunka']),
  ing('syr-bl', 'Sýr bezlaktózový', 'g', 'mlecne', ['mleko']),
  ing('jogurt', 'Jogurt bílý', 'g', 'mlecne', ['laktoza', 'mleko'], ['jogurt-bl']),
  ing('jogurt-bl', 'Jogurt bezlaktózový', 'g', 'mlecne', ['mleko']),
  ing('vejce', 'Vejce', 'ks', 'mlecne', ['vejce']),
  ing('musli', 'Müsli s ořechy', 'g', 'suche', ['lepek', 'orechy'], ['lupinky']),
  ing('lupinky', 'Kukuřičné lupínky bezlepkové', 'g', 'suche'),
  ing('spagety', 'Špagety', 'g', 'suche', ['lepek'], ['spagety-bl']),
  ing('spagety-bl', 'Špagety bezlepkové', 'g', 'suche'),
  ing('mouka', 'Mouka hladká', 'g', 'suche', ['lepek'], ['mouka-bl']),
  ing('mouka-bl', 'Mouka bezlepková', 'g', 'suche'),
  ing('ryze', 'Rýže', 'g', 'suche'),
  ing('cocka', 'Čočka červená', 'g', 'suche'),
  ing('cukr', 'Cukr', 'g', 'suche'),
  ing('orechovy-krem', 'Lískooříškový krém', 'g', 'suche', ['orechy', 'laktoza', 'mleko', 'soja'], ['marmelada']),
  ing('marmelada', 'Jahodová marmeláda', 'g', 'suche', [], ['med']),
  ing('med', 'Med', 'g', 'suche'),
  ing('hovezi', 'Mleté hovězí maso', 'g', 'maso'),
  ing('kureci', 'Kuřecí prsa', 'g', 'maso'),
  ing('sunka', 'Šunka', 'g', 'maso'),
  ing('burty', 'Buřty', 'ks', 'maso', [], []),
  ing('brambory', 'Brambory', 'g', 'zelenina'),
  ing('cibule', 'Cibule', 'g', 'zelenina'),
  ing('mrkev', 'Mrkev', 'g', 'zelenina'),
  ing('okurka', 'Okurka salátová', 'g', 'zelenina'),
  ing('rajce', 'Rajčata', 'g', 'zelenina'),
  ing('jablko', 'Jablko', 'ks', 'zelenina'),
  ing('banan', 'Banán', 'ks', 'zelenina'),
  ing('protlak', 'Rajčatová passata', 'g', 'ostatni'),
  ing('olej', 'Olej slunečnicový', 'ml', 'ostatni'),
  ing('horcice', 'Hořčice', 'g', 'ostatni', ['horcice']),
  ing('caj', 'Čaj ovocný sáčkový', 'ks', 'ostatni'),
];

const recipe = (id: string, name: string, courses: CourseId[], items: Record<string, number>, note = ''): Recipe => ({
  id, name, courses, note, portions: 1, marks: '',
  items: Object.entries(items).map(([ingredientId, amount]) => ({
    ingredientId, amount, unit: ingredients.find((i) => i.id === ingredientId)!.unit, note: '',
  })),
});

const recipes: Recipe[] = [
  recipe('chleb-marmelada', 'Chléb s máslem a marmeládou', ['snidane'], { chleb: 120, maslo: 15, marmelada: 30, caj: 1 }),
  recipe('musli-jogurt', 'Müsli s jogurtem', ['snidane'], { musli: 60, jogurt: 150, banan: 0.5 }),
  recipe('rohlik-krem', 'Rohlík s oříškovým krémem', ['snidane', 'svacina2'], { rohlik: 2, 'orechovy-krem': 35, mleko: 200 }),
  recipe('michana-vejce', 'Míchaná vejce s chlebem', ['snidane', 'vecere'], { vejce: 2.5, chleb: 100, cibule: 15, olej: 5 }),
  recipe('ovoce', 'Jablko', ['svacina1', 'svacina2'], { jablko: 1 }),
  recipe('banan-sv', 'Banán', ['svacina1', 'svacina2'], { banan: 1 }),
  recipe('rohlik-sunka', 'Rohlík se šunkou a sýrem', ['svacina1', 'svacina2', 'vecere'], { rohlik: 1, maslo: 10, sunka: 25, syr: 20, okurka: 30 }),
  recipe('zelenina-dip', 'Mrkev a okurka s jogurtovým dipem', ['svacina1', 'svacina2'], { mrkev: 60, okurka: 60, jogurt: 40 }),
  recipe('cockova', 'Čočková polévka', ['obed', 'vecere'], { cocka: 40, mrkev: 30, cibule: 20, olej: 5 }),
  recipe('bolonske', 'Boloňské špagety', ['obed', 'vecere'], { spagety: 100, hovezi: 90, protlak: 80, cibule: 25, mrkev: 20, syr: 20, olej: 8 }),
  recipe('kure-ryze', 'Kuře na smetaně s rýží', ['obed'], { kureci: 120, smetana: 60, ryze: 80, cibule: 20, mouka: 8, olej: 8 }),
  recipe('brambory-kase', 'Bramborová kaše s kuřetem', ['obed', 'vecere'], { brambory: 280, kureci: 110, mleko: 50, maslo: 12, okurka: 50, olej: 8 }),
  recipe('palacinky', 'Palačinky s marmeládou', ['obed', 'vecere'], { mouka: 70, mleko: 160, vejce: 0.6, marmelada: 40, cukr: 5, olej: 10 }),
  recipe('balicek', 'Balíček na výlet', ['obed', 'svacina1', 'svacina2'], { rohlik: 2, maslo: 15, sunka: 40, syr: 30, banan: 1 }),
  recipe('burty', 'Buřty u ohně', ['vecere'], { burty: 2, chleb: 120, horcice: 20, rajce: 60 }),
];

let n = 0;
const meal = (recipeId: string, substitutions: PlannedMeal['substitutions'] = [], partyId = 'vsichni'): PlannedMeal =>
  ({ id: `jidlo-${++n}`, recipeId, partyId, substitutions });
const sub = (dinerId: string, ingredientId: string, substituteId: string | null, ratio: number | null = 1) =>
  ({ dinerId, ingredientId, substituteId, ratio });

/** Data pro testy. Část konfliktů je vyřešená, zbytek schválně čeká na náhradu. */
export function createFixture(): AppState {
  n = 0;
  return {
    version: 3,
    plan: {
      name: 'Letní tábor',
      startDate: '2027-07-03',
      days: [
        { id: 'den-1', parties: [], note: '', shoppingDay: false, meals: {
          snidane: [meal('chleb-marmelada', [sub('anicka', 'chleb', 'chleb-bl'), sub('matej', 'maslo', 'margarin'), sub('tomas', 'marmelada', 'med')])],
          svacina1: [meal('ovoce')],
          obed: [meal('cockova'), meal('bolonske', [sub('anicka', 'spagety', 'spagety-bl')])],
          svacina2: [meal('zelenina-dip', [sub('matej', 'jogurt', 'jogurt-bl')])],
          vecere: [meal('burty', [sub('anicka', 'chleb', 'chleb-bl')])],
        } },
        { id: 'den-2', parties: [], note: '', shoppingDay: false, meals: {
          snidane: [meal('rohlik-krem')],
          svacina1: [meal('banan-sv')],
          obed: [meal('kure-ryze', [sub('matej', 'smetana', 'smetana-bl')])],
          svacina2: [meal('rohlik-sunka')],
          vecere: [meal('cockova')],
        } },
        { id: 'den-3', parties: [], note: '', shoppingDay: false, meals: {
          snidane: [meal('musli-jogurt')],
          svacina1: [meal('zelenina-dip')],
          obed: [meal('brambory-kase')],
          svacina2: [meal('ovoce')],
          vecere: [meal('palacinky')],
        } },
        { id: 'den-4', parties: [
          { id: 'vylet', name: 'Výlet', counts: { standard: 0, dite: 12, vedouci: 2 }, dinerIds: ['matej', 'eliska'] },
        ], note: '', shoppingDay: false, meals: {
          snidane: [meal('michana-vejce')],
          svacina1: [meal('ovoce')],
          obed: [
            meal('bolonske', [], 'tabor'),
            meal('balicek', [sub('matej', 'maslo', 'margarin'), sub('matej', 'syr', 'syr-bl')], 'vylet'),
          ],
          svacina2: [],
          vecere: [],
        } },
      ],
    },
    groups: [
      { id: 'standard', name: 'Standardní porce', count: 2, coefficient: 1 },
      { id: 'dite', name: 'Děti', count: 24, coefficient: 0.8 },
      { id: 'vedouci', name: 'Vedoucí', count: 5, coefficient: 1.2 },
    ],
    useCoefficients: true,
    diners: [
      { id: 'anicka', name: 'Anička', groupId: 'dite', restrictions: [
        { id: 'o1', allergen: 'lepek', ingredientIds: [], severity: 'zavazna', note: 'Celiakie, vařit ve zvláštním hrnci' }] },
      { id: 'matej', name: 'Matěj', groupId: 'dite', restrictions: [
        { id: 'o2', allergen: 'laktoza', ingredientIds: [], severity: 'stredni', note: '' }] },
      { id: 'eliska', name: 'Eliška', groupId: 'dite', restrictions: [
        { id: 'o3', allergen: 'orechy', ingredientIds: [], severity: 'zavazna', note: 'Nosí u sebe adrenalinové pero' }] },
      { id: 'tomas', name: 'Tomáš', groupId: 'vedouci', restrictions: [
        { id: 'o4', allergen: 'vlastni', ingredientIds: ['marmelada'], severity: 'mirna', note: 'Jahody, vyrážka' }] },
    ],
    ingredients: structuredClone(ingredients),
    recipes: structuredClone(recipes),
    shopping: { from: 0, to: 3, checked: {}, extras: [] },
  };
}
