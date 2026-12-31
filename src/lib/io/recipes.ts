import { ensureIngredient } from '../../data/catalog';
import type { AppState, CourseId, Ingredient, Recipe, RecipeItem, Unit } from '../../types';
import { normalize } from '../format';
import { uid } from '../plan';
import type { Paragraph } from './docx';

export interface ParsedItem { name: string; amount: number | null; unit: Unit | null; note: string }

/** Slovo jednotky → jednotka a násobek. Porovnává se bez diakritiky, PL/ČL i malými písmeny. */
const UNIT_WORDS: [RegExp, Unit, number][] = [
  [/^kg$/, 'g', 1000], [/^(g|gramu?)$/, 'g', 1],
  [/^(l|litr\S*)$/, 'ml', 1000], [/^ml$/, 'ml', 1],
  [/^(ks|x|kus\S*|snit\S*)$/, 'ks', 1],
  [/^(karton\S*|baleni|balic\S*|krabic\S*|vanic\S*|sklenic\S*|blok\S*)$/, 'bal', 1],
  [/^kelim\S*$/, 'kelímek', 1], [/^(sac\S*|pytl\S*)$/, 'sáček', 1], [/^(konzerv\S*|plechov\S*)$/, 'konzerva', 1],
  [/^svaz\S*$/, 'svazek', 1], [/^palic\S*$/, 'palice', 1], [/^strouz\S*$/, 'stroužek', 1],
  [/^pl$/, 'PL', 1], [/^(cl|cj|lzic\S*)$/, 'ČL', 1], [/^spet\S*$/, 'špetka', 1],
  [/^hrn\S*$/, 'hrnek', 1], [/^kost\S*$/, 'kostka', 1], [/^mis\S*$/, 'mísa', 1],
];
const unitOf = (word?: string) => UNIT_WORDS.find(([re]) => re.test(normalize(word ?? '').replace('.', '')));

const NUMBER = String.raw`(?:\d+(?:[.,]\s?\d+)?(?:\s*[-–]\s*\d+(?:[.,]\d+)?)?)`;
/** „8 - 10“ bere horní mez, ať se nenakoupí málo. */
const numberOf = (text: string) => Number(text.split(/[-–]/).at(-1)!.replace(/\s/g, '').replace(',', '.'));

/** Rozebere řádek receptu, třeba „Lučina – 1,3 kg“, „50 vajec“ nebo „česnek - půl palice“. */
export function parseItem(line: string): ParsedItem {
  const text = line.replace(/\s+/g, ' ').trim().replace(/^\+\s*/, '');
  const notes: string[] = [];
  const plain = text.replace(/\(([^)]*)\)?/g, (_, inner) => { notes.push(inner.trim()); return ' '; }).replace(/\s+/g, ' ').trim();
  const done = (name: string, amount: number | null, unit: Unit | null, rest = ''): ParsedItem => ({
    name: name.replace(/[\s–:+-]+$/, '').replace(/^(vetsi|větší|menší)\s+/i, '').trim(),
    amount, unit, note: [rest.replace(/^[\s,–-]+/, '').trim(), ...notes].filter(Boolean).join(', '),
  });

  const wordy = plain.match(/^(.*?)\s*[–-]\s*(půl|čtvrt)?\s*(?:malá\s+|větší\s+)?(palice|vanička|sklenička|lžičky)$/i);
  if (wordy) {
    const part = wordy[2]?.toLowerCase();
    return done(wordy[1], part === 'půl' ? 0.5 : part === 'čtvrt' ? 0.25 : 1, unitOf(wordy[3])![1]);
  }

  const match = plain.match(new RegExp(String.raw`^(.*?)(?:^|[\s–+:-])\s*(?:cca\s+)?(${NUMBER})\s*(\p{L}+)?`, 'u'));
  if (!match) {
    const inParens = notes.map((n) => n.match(new RegExp(String.raw`^(${NUMBER})\s*(\p{L}+)`, 'u'))).find((m) => m && unitOf(m[2]));
    if (inParens) {
      const [, unit, factor] = unitOf(inParens[2])!;
      return done(plain, numberOf(inParens[1]) * factor, unit);
    }
    const [name, ...rest] = plain.split(/\s[–-]\s/);
    return done(name, null, null, rest.join(', '));
  }

  const [whole, before, digits, word] = match;
  const known = unitOf(word);
  let amount = numberOf(digits) * (known?.[2] ?? 1);
  let rest = plain.slice(whole.length);
  if (word && !known) rest = `${word}${rest}`;
  const unit: Unit = known?.[1] ?? 'ks';

  // „50 vajec od slepic“: název je až za číslem.
  if (!before.trim()) {
    const [name, ...extra] = rest.split('+');
    return done(name, amount, unit, extra.length ? `+ ${extra.join('+').trim()}` : '');
  }

  // „6 ks + 10x“ se sečte, „50 ks + 4 bzl“ zůstane v poznámce.
  const more = [...rest.matchAll(new RegExp(String.raw`\+\s*(${NUMBER})\s*(\p{L}+)?`, 'gu'))];
  let summed = false;
  for (const m of more) {
    const next = unitOf(m[2]);
    if (next?.[1] === unit || (!m[2] && unit === 'ks')) { amount += numberOf(m[1]) * (next?.[2] ?? 1); summed = true; }
  }
  const [name, ...detail] = before.split(/\s[–-]\s/);
  const original = plain.slice(before.length).replace(/^[\s–:+-]+/, '');
  return done(name, amount, unit, [detail.join(', ').replace(/[\s–-]+$/, ''), rest.trim() || summed ? original : ''].filter(Boolean).join(', '));
}

/** „sůl, pepř“ a „bazalka+oregáno“ jsou dvě suroviny, pokud u nich není množství. */
function parseLine(line: string): ParsedItem[] {
  const parts = line.split(/\s*[,+]\s*/).filter(Boolean);
  const simple = !/[\d()–]|\s-\s/.test(line) && parts.length > 1 && parts.every((p) => p.split(' ').length <= 2);
  return (simple ? parts : [line]).map(parseItem).filter((i) => i.name && !/^voda$/i.test(i.name));
}

export interface ParsedRecipe { name: string; courses: CourseId[]; items: ParsedItem[] }

const SECTIONS: [RegExp, CourseId[]][] = [
  [/^snidan/, ['snidane']],
  [/^dopoledni svac/, ['svacina1']],
  [/^odpoledni svac/, ['svacina2']],
  [/^svac/, ['svacina1', 'svacina2']],
  [/^obed/, ['obed']],
  [/^vecer/, ['vecere']],
];

/** Dokument s odrážkami: chod → recept → suroviny (→ suroviny části receptu). */
export function parseRecipes(paragraphs: Paragraph[]): ParsedRecipe[] {
  const list = paragraphs.filter((p) => p.level !== null) as { text: string; level: number }[];
  const recipes: ParsedRecipe[] = [];
  let courses: CourseId[] = ['obed'];
  for (let i = 0; i < list.length; i++) {
    const { text, level } = list[i];
    if (level === 0) {
      courses = SECTIONS.find(([re]) => re.test(normalize(text)))?.[1] ?? courses;
      continue;
    }
    if (level !== 1) continue;
    let end = i + 1;
    while (end < list.length && list[end].level > 1) end++;
    const body = list.slice(i + 1, end);
    const isHeading = (n: number) => body[n + 1]?.level > body[n].level;
    const itemsOf = (from: number, to: number) =>
      body.slice(from, to).flatMap((p, k) => (isHeading(from + k) || p.text.endsWith(':') ? [] : parseLine(p.text)));
    const heads = body.flatMap((p, n) => (p.level === 2 && isHeading(n) ? [n] : []));
    // „Salátky“ nejsou recept, ale skupina receptů.
    if (heads.length && body.every((p, n) => p.level > 2 || isHeading(n)))
      heads.forEach((h, n) => recipes.push({ name: body[h].text, courses, items: itemsOf(h + 1, heads[n + 1] ?? body.length) }));
    else recipes.push({ name: text, courses, items: itemsOf(0, body.length) });
  }
  if (!recipes.length)
    throw new Error('V dokumentu jsem nenašel recepty. Čekám odrážky ve třech úrovních: chod, recept, suroviny.');
  return recipes;
}

/** Recepty pro vaření v družinkách („vař. sv.“) jsou na menší skupinu. */
export const isSmallGroup = (name: string) => /\bva[rř]\.\s*sv/i.test(name);

/** Přidá recepty do stavu. Recept se stejným názvem se přepíše, v jídelníčku zůstane. */
export function applyRecipes(state: AppState, parsed: ParsedRecipe[], portions: number, smallPortions: number): AppState {
  const ingredients: Ingredient[] = structuredClone(state.ingredients);
  const recipes: Recipe[] = [...state.recipes];
  for (const p of parsed) {
    const items: RecipeItem[] = [];
    for (const i of p.items) {
      const ingredientId = ensureIngredient(ingredients, i.name, i.unit ?? 'ks');
      const unit = i.unit ?? ingredients.find((x) => x.id === ingredientId)!.unit;
      const same = items.find((x) => x.ingredientId === ingredientId && (x.unit === unit || i.amount === null || x.amount === null));
      if (!same) items.push({ ingredientId, amount: i.amount, unit, note: i.note });
      else {
        if (same.amount === null) Object.assign(same, { amount: i.amount, unit });
        else if (i.amount !== null) same.amount += i.amount;
        same.note = [same.note, i.note].filter(Boolean).join(', ');
      }
    }
    const index = recipes.findIndex((r) => normalize(r.name) === normalize(p.name));
    const old = recipes[index];
    const next: Recipe = {
      id: old?.id ?? uid(), name: p.name, courses: old?.courses ?? p.courses, marks: old?.marks ?? '', note: old?.note ?? '',
      portions: isSmallGroup(p.name) ? smallPortions : portions, items,
    };
    if (old) recipes[index] = next;
    else recipes.push(next);
  }
  return { ...state, ingredients, recipes };
}
