import type { AllergenId, CategoryId, CourseId, Severity } from './types';

export const MAX_DAYS = 14;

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
  { id: 'zelenina', name: 'Zelenina a ovoce' },
  { id: 'maso', name: 'Maso a uzeniny' },
  { id: 'mlecne', name: 'Mléčné výrobky a vejce' },
  { id: 'pecivo', name: 'Pečivo' },
  { id: 'suche', name: 'Suché potraviny' },
  { id: 'ostatni', name: 'Ostatní' },
];
