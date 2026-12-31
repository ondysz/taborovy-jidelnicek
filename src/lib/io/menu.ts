import { ALLERGEN_IDS, COURSES, MAX_DAYS } from '../../constants';
import type { AllergenId, AppState, CourseId, Day, Diner, Group, GroupId, Ingredient, Party, Recipe, Restriction } from '../../types';
import { normalize } from '../format';
import { emptyDay, uid } from '../plan';
import { fromSerial, type Cell } from './xlsx';

export interface MenuDay {
  meals: { course: CourseId; name: string; marks: string }[];
  note: string;
  shoppingDay: boolean;
  /** Skupiny, které jsou podle barvy buněk na puťáku. */
  away: string[];
}
export interface ParsedMenu {
  startDate: string;
  days: MenuDay[];
  groups: { name: string; count: number }[];
  diners: { name: string; restrictions: string[] }[];
}

const MARKS = /[🐮🍅🥛]/gu;
const clean = (s: string) => s.replace(/\p{Extended_Pictographic}|\uFE0F/gu, '').replace(/[<=]+/g, ' ').replace(/\s+/g, ' ').trim();
const WEEKDAYS = ['ne', 'po', 'ut', 'st', 'ct', 'pa', 'so'];

/** Datum z čísla i z textu „18. 7.“ nebo „18. 7. 2026“. Rok může chybět. */
function readDate(value: string | number): { day: number; month: number; year: number | null } | null {
  if (typeof value === 'number') {
    if (value < 30000 || value > 80000) return null;
    const [year, month, day] = fromSerial(value).split('-').map(Number);
    return { day, month, year };
  }
  const m = value.trim().match(/^(\d{1,2})\.\s*(\d{1,2})\.?\s*(\d{4})?$/);
  return m ? { day: +m[1], month: +m[2], year: m[3] ? +m[3] : null } : null;
}

const close = (a: string, b: string) =>
  [0, 2, 4].every((i) => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)) <= 16);

export function parseMenu(cells: Cell[]): ParsedMenu {
  const text = (c: Cell) => String(c.value).trim();
  const key = (c: Cell) => normalize(text(c));
  const first = cells.find((c) => key(c).startsWith('snidan'));
  if (!first) throw new Error('V tabulce chybí záhlaví se sloupcem „Snídaně“.');
  const header = cells.filter((c) => c.row === first.row && c.value !== '').sort((a, b) => a.col - b.col);

  const columns: { course: CourseId; from: number; to: number }[] = [];
  let shoppingCol = -1;
  header.forEach((c, i) => {
    const k = key(c);
    const course: CourseId | null = k.startsWith('snidan') ? 'snidane'
      : k.startsWith('obed') ? 'obed'
      : k.startsWith('vecer') ? 'vecere'
      : /svac/.test(k) ? (columns.some((x) => x.course === 'svacina1') || k.startsWith('odpo') ? 'svacina2' : 'svacina1')
      : null;
    if (k.startsWith('nakup')) shoppingCol = c.col;
    if (course) columns.push({ course, from: c.col, to: (header[i + 1]?.col ?? c.col + 1) - 1 });
  });
  const mealsEnd = Math.max(...columns.map((c) => c.to));

  const body = cells.filter((c) => c.row > first.row);
  const sideCells = body.filter(
    (c) => c.col > mealsEnd && /na put|fuc$|^intoleranc|^celkem$/.test(key(c)),
  );
  const side = Math.min(Infinity, ...sideCells.map((c) => c.col));

  const starts = body
    .filter((c) => c.col < first.col)
    .flatMap((c) => { const date = readDate(c.value); return date ? [{ row: c.row, date }] : []; })
    .sort((a, b) => a.row - b.row);
  if (!starts.length) throw new Error('V tabulce chybí sloupec s datem před snídaní.');

  // Rok v tabulkách bývá přepsaný jen někde, správný pozná podle dne v týdnu.
  const years = [...new Set(starts.flatMap((s) => (s.date.year ? [s.date.year] : [])))];
  const now = new Date().getFullYear();
  const iso = (d: { day: number; month: number }, year: number) => new Date(Date.UTC(year, d.month - 1, d.day));
  const fits = (year: number) =>
    starts.filter((s) =>
      body.some((c) => c.row === s.row && c.col < first.col && key(c) === WEEKDAYS[iso(s.date, year).getUTCDay()]),
    ).length;
  const year = (years.length ? years : [now, now + 1, now - 1]).reduce((a, b) => (fits(b) > fits(a) ? b : a));
  const base = iso(starts[0].date, year).getTime();
  const offsets = starts.map((s) => Math.round((iso(s.date, year).getTime() - base) / 86_400_000));
  const ordered = offsets.every((o, i) => i === 0 || o > offsets[i - 1]);
  const index = (i: number) => (ordered ? offsets[i] : i);
  if (index(starts.length - 1) >= MAX_DAYS) throw new Error(`Tabulka má víc než ${MAX_DAYS} dní.`);

  const legend = sideCells.flatMap((c) => (/na put/.test(key(c)) && c.fill ? [{ fill: c.fill, name: text(c).replace(/\s+na\s+.*$/i, '') }] : []));
  const allAway = sideCells.find((c) => /fuc$/.test(key(c)))?.fill;

  const days: MenuDay[] = Array.from({ length: index(starts.length - 1) + 1 }, () => ({ meals: [], note: '', shoppingDay: false, away: [] }));
  starts.forEach((start, i) => {
    const day = days[index(i)];
    const end = starts[i + 1]?.row ?? start.row + Math.max(3, (starts[i]?.row ?? 0) - (starts[i - 1]?.row ?? 0));
    const rows = body.filter((c) => c.row >= start.row && c.row < end).sort((a, b) => a.row - b.row || a.col - b.col);
    const everyoneOut = new Set<string>();
    for (const c of rows) {
      const slot = columns.find((x) => c.col >= x.from && c.col <= x.to);
      if (slot) {
        for (const line of text(c).split('\n')) {
          const name = clean(line);
          if (name) day.meals.push({ course: slot.course, name, marks: [...new Set(line.match(MARKS) ?? [])].join('') });
        }
        if (c.fill) {
          const group = legend.find((l) => close(l.fill, c.fill!));
          if (group && !day.away.includes(group.name)) day.away.push(group.name);
          if (allAway && close(allAway, c.fill)) everyoneOut.add(COURSES.find((x) => x.id === slot.course)!.name.toLowerCase());
        }
      } else if (c.col === shoppingCol) {
        if (c.fill || c.value !== '') day.shoppingDay = true;
      } else if (c.col > mealsEnd && c.col < side && c.value !== '' && !/^[x-]$/i.test(text(c))) {
        const title = header.find((h) => h.col === c.col);
        const label = title && !/^poznam/.test(key(title)) ? `${text(title)}: ` : '';
        day.note += `${day.note ? '\n' : ''}${label}${text(c)}`;
      }
    }
    if (everyoneOut.size) day.note = `Všichni pryč: ${[...everyoneOut].join(', ')}${day.note ? `\n${day.note}` : ''}`;
  });

  const at = (row: number, col: number) => body.find((c) => c.row === row && c.col === col && c.value !== '');
  const groups: ParsedMenu['groups'] = [];
  const total = sideCells.find((c) => key(c) === 'celkem');
  for (let r = (total?.row ?? 0) - 1; total && r > first.row; r--) {
    const name = at(r, total.col);
    const count = at(r, total.col + 1);
    if (!name || typeof count?.value !== 'number') break;
    groups.unshift({ name: text(name), count: count.value });
  }
  const diners: ParsedMenu['diners'] = [];
  const title = sideCells.find((c) => /^intoleranc/.test(key(c)));
  for (let r = (title?.row ?? 0) + 1, gap = 0; title && gap < 3; r++) {
    const name = at(r, title.col);
    if (!name) { gap++; continue; }
    gap = 0;
    const restrictions = body.filter((c) => c.row === r && c.col > title.col && c.value !== '').sort((a, b) => a.col - b.col).map(text);
    if (restrictions.length) diners.push({ name: text(name), restrictions });
  }
  return { startDate: new Date(base).toISOString().slice(0, 10), days, groups, diners };
}

/** Obecná slova mají při hledání receptu malou váhu, „pomazánka“ sama nic neříká. */
const GENERIC = /^(pomaz|polev|salat|omack|kase|ryze|chleb|housk|rohli|ovoce|jogur|zelen|domac|jarni|cibul|piskot?|brambo?|tvaro|italsk?|omaso|opece)/;
const words = (name: string) => normalize(name).split(/[^a-z0-9]+/);
const tokens = (name: string) =>
  [...new Set(normalize(name).replace(/gnocchi/g, 'noky').replace(/\([^)]*\)/g, ' ').split(/[^a-z0-9]+/).filter((t) => t.length > 2).map((t) => t.slice(0, 5)))];
const weight = (t: string) => (GENERIC.test(t) ? 0.3 : 1);
const total = (list: string[]) => list.reduce((sum, t) => sum + weight(t), 0);

/** Najde recept k názvu jídla z tabulky. Když si není jistý, vrátí null. */
export function matchRecipe(recipes: Recipe[], name: string): Recipe | null {
  const exact = recipes.find((r) => normalize(r.name) === normalize(name));
  if (exact) return exact;
  const wanted = tokens(name);
  const scored = recipes.map((recipe) => {
    const own = tokens(recipe.name);
    const shared = own.filter((t) => wanted.includes(t));
    const kinds = (list: string[]) => list.filter((t) => /^(pomaz|polev|salat|omack|kase)/.test(t));
    const foreign = wanted.some((t) => weight(t) === 1 && !own.includes(t));
    const clash = kinds(own).length && (kinds(wanted).length || foreign) && !kinds(own).some((t) => wanted.includes(t));
    const score = shared.some((t) => weight(t) === 1)
      ? total(shared) / Math.min(total(own), total(wanted)) - (clash ? 0.5 : 0) : 0;
    // „sýrový“ a „sýrovka“ sdílí jen začátek, celé stejné slovo je jistější.
    const sameWord = words(recipe.name).some((w) => w.length > 2 && weight(w.slice(0, 5)) === 1 && words(name).includes(w));
    return { recipe, score: score && sameWord ? score + 0.1 : score };
  }).sort((a, b) => b.score - a.score);
  if (!scored.length || scored[0].score < 0.55 || scored[0].score === scored[1]?.score) return null;
  return scored[0].recipe;
}

export interface MealChoice {
  /** Název z tabulky, slouží i jako klíč. */
  name: string;
  marks: string;
  courses: CourseId[];
  /** Jeden i víc receptů („hot dogy + míša dort“). null = založit recept bez surovin. */
  parts: { name: string; recipeId: string | null }[];
}

export function suggestRecipes(menu: ParsedMenu, recipes: Recipe[]): MealChoice[] {
  const choices = new Map<string, MealChoice>();
  for (const m of menu.days.flatMap((d) => d.meals)) {
    const key = normalize(m.name);
    const known = choices.get(key);
    if (known) {
      if (!known.courses.includes(m.course)) known.courses.push(m.course);
      continue;
    }
    const split = m.name.split(/\s*\+\s*/).map((name) => ({ name, recipeId: matchRecipe(recipes, name)?.id ?? null }));
    // Obecná příloha („+ chleba“) vlastní jídlo není.
    const parts = split.filter((p, i) =>
      p.recipeId ? split.findIndex((x) => x.recipeId === p.recipeId) === i : tokens(p.name).some((t) => weight(t) === 1));
    choices.set(key, {
      name: m.name, marks: m.marks, courses: [m.course],
      parts: split.some((p) => p.recipeId) ? parts : [{ name: m.name, recipeId: matchRecipe(recipes, m.name)?.id ?? null }],
    });
  }
  return [...choices.values()];
}

const ALLERGEN_WORDS: [RegExp, AllergenId][] = [
  [/^soj/, 'soja'], [/^lakt/, 'laktoza'], [/^(lepek|celiak)/, 'lepek'], [/^(mlecna bilk|mleko$)/, 'mleko'], [/^orech/, 'orechy'],
  [/^arasid/, 'arasidy'], [/^vejc/, 'vejce'], [/^ryb/, 'ryby'], [/^celer/, 'celer'], [/^horcic/, 'horcice'], [/^sezam/, 'sezam'],
];

/** Známý alergen, nebo vlastní omezení s odhadnutými surovinami. Závažnost v tabulce není. */
export function toRestriction(text: string, ingredients: Ingredient[]): Restriction {
  const key = normalize(text).trim();
  const allergen = ALLERGEN_WORDS.find(([re]) => re.test(key))?.[1];
  const base = { id: uid(), severity: 'stredni' as const };
  if (allergen && ALLERGEN_IDS.includes(allergen)) return { ...base, allergen, ingredientIds: [], note: '' };
  const stem = key.split(/[^a-z]/)[0].slice(0, 5);
  const hit = (i: Ingredient) => {
    const name = normalize(i.name);
    if (key === 'pecivo') return i.category === 'pecivo' || i.id === 'pecivo-bezlepkove';
    if (/cukr/.test(key)) return name.startsWith('cukr');
    if (/^ovoce/.test(key)) return /^(ovoce|mrazene ovoce|jablko|hruska|hrozn|meloun|pomeranc|avokado)/.test(name);
    return stem.length > 3 && !/\s/.test(key) && name.startsWith(stem);
  };
  return { ...base, allergen: 'vlastni', ingredientIds: ingredients.filter(hit).map((i) => i.id), note: text };
}

const groupIdOf = (name: string): GroupId => {
  const key = normalize(name);
  return /svetl|det|vlc/.test(key) ? 'dite' : /vedouc/.test(key) ? 'vedouci' : 'standard';
};

/** Strávníky z tabulky přičte aplikace zvlášť, proto se z počtu své skupiny odečtou. */
export function toPeople(menu: ParsedMenu, state: AppState): { groups: Group[]; diners: Diner[] } {
  const diners = menu.diners.map((d): Diner => {
    const known = state.diners.find((x) => normalize(x.name) === normalize(d.name));
    return {
      id: known?.id ?? uid(), name: d.name, groupId: known?.groupId ?? 'dite',
      restrictions: d.restrictions.map((r) => toRestriction(r, state.ingredients)),
    };
  });
  const groups = state.groups.map((g) => {
    const rows = menu.groups.filter((x) => groupIdOf(x.name) === g.id);
    const count = rows.reduce((sum, x) => sum + x.count, 0) - diners.filter((d) => d.groupId === g.id).length;
    const name = rows[0]?.name ?? g.name;
    return { ...g, name: name.charAt(0).toUpperCase() + name.slice(1), count: Math.max(0, count) };
  });
  return { groups: menu.groups.length ? groups : state.groups, diners };
}

export function applyMenu(state: AppState, menu: ParsedMenu, choices: MealChoice[], withPeople: boolean): AppState {
  const recipes = [...state.recipes];
  const byName = new Map<string, string[]>();
  for (const c of choices) {
    const marks = c.parts.length === 1 ? c.marks : '';
    byName.set(normalize(c.name), c.parts.map((p) => {
      const i = recipes.findIndex((r) => (p.recipeId ? r.id === p.recipeId : normalize(r.name) === normalize(p.name)));
      if (i < 0) {
        const name = p.name.charAt(0).toUpperCase() + p.name.slice(1);
        recipes.push({ id: uid(), name, courses: c.courses, portions: 1, marks, items: [], note: '' });
        return recipes.at(-1)!.id;
      }
      if (marks) recipes[i] = { ...recipes[i], marks };
      return recipes[i].id;
    }));
  }
  const people = withPeople && (menu.groups.length || menu.diners.length)
    ? toPeople(menu, state) : { groups: state.groups, diners: state.diners };

  const partyIds = new Map<string, string>();
  const party = (name: string): Party => {
    const groupId = groupIdOf(name);
    if (!partyIds.has(name)) partyIds.set(name, uid());
    const count = people.groups.find((g) => g.id === groupId)!.count;
    return {
      id: partyIds.get(name)!, name: `${name.charAt(0).toUpperCase()}${name.slice(1)} na puťáku`,
      counts: { standard: 0, dite: 0, vedouci: 0, [groupId]: count },
      dinerIds: people.diners.filter((d) => d.groupId === groupId).map((d) => d.id),
    };
  };
  const days = menu.days.map((d): Day => {
    const day = emptyDay();
    for (const m of d.meals)
      for (const recipeId of byName.get(normalize(m.name)) ?? [])
        day.meals[m.course].push({ id: uid(), recipeId, partyId: 'vsichni', substitutions: [] });
    return { ...day, note: d.note, shoppingDay: d.shoppingDay, parties: d.away.map(party) };
  });
  return {
    ...state, ...people, recipes,
    plan: { ...state.plan, startDate: menu.startDate, days },
    shopping: { ...state.shopping, from: 0, to: days.length - 1, checked: {} },
  };
}
