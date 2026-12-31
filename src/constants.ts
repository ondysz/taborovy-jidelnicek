import type { AllergenId, CategoryId, CourseId, Severity, Unit } from './types';

export const MAX_DAYS = 31;

/** Pevné hodnoty `PlannedMeal.partyId`. */
export const ALL = 'vsichni';
export const REST = 'tabor';

export const COURSES: { id: CourseId; name: string }[] = [
  { id: 'snidane', name: 'Snídaně' },
  { id: 'svacina1', name: 'Dopolední svačina' },
  { id: 'obed', name: 'Oběd' },
  { id: 'svacina2', name: 'Odpolední svačina' },
  { id: 'vecere', name: 'Večeře' },
];

export const ALLERGENS: Record<AllergenId, string> = {
  lepek: 'Lepek',
  laktoza: 'Laktóza',
  mleko: 'Mléčná bílkovina',
  orechy: 'Ořechy',
  arasidy: 'Arašídy',
  vejce: 'Vejce',
  soja: 'Sója',
  ryby: 'Ryby',
  celer: 'Celer',
  horcice: 'Hořčice',
  sezam: 'Sezam',
};
export const ALLERGEN_IDS = Object.keys(ALLERGENS) as AllergenId[];

export const SEVERITIES: Record<Severity, string> = {
  mirna: 'Mírná',
  stredni: 'Střední',
  zavazna: 'Závažná',
};
export const SEVERITY_IDS: Severity[] = ['mirna', 'stredni', 'zavazna'];

export const CATEGORIES: { id: CategoryId; name: string }[] = [
  { id: 'zelenina', name: 'Ovoce a zelenina' },
  { id: 'pecivo', name: 'Pečivo' },
  { id: 'suche', name: 'Suché věci' },
  { id: 'konzervy', name: 'Konzervy a sklinky' },
  { id: 'maso', name: 'Maso a uzeniny' },
  { id: 'mlecne', name: 'Chlaďák' },
  { id: 'bezlepek', name: 'Bezlepek' },
  { id: 'koreni', name: 'Koření' },
  { id: 'ostatni', name: 'Zbytek' },
  { id: 'drogerie', name: 'Drogerka' },
];

/** Jednotka → tvary pro 1, 2 a 5. */
export const UNITS: Record<Unit, [string, string, string]> = {
  g: ['g', 'g', 'g'],
  ml: ['ml', 'ml', 'ml'],
  ks: ['ks', 'ks', 'ks'],
  bal: ['balení', 'balení', 'balení'],
  kelímek: ['kelímek', 'kelímky', 'kelímků'],
  sáček: ['sáček', 'sáčky', 'sáčků'],
  konzerva: ['konzerva', 'konzervy', 'konzerv'],
  svazek: ['svazek', 'svazky', 'svazků'],
  palice: ['palice', 'palice', 'palic'],
  stroužek: ['stroužek', 'stroužky', 'stroužků'],
  PL: ['PL', 'PL', 'PL'],
  ČL: ['ČL', 'ČL', 'ČL'],
  špetka: ['špetka', 'špetky', 'špetek'],
  hrnek: ['hrnek', 'hrnky', 'hrnků'],
  kostka: ['kostka', 'kostky', 'kostek'],
  mísa: ['mísa', 'mísy', 'mís'],
};
export const UNIT_IDS = Object.keys(UNITS) as Unit[];
