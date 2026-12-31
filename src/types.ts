/** Datový model. Celý stav aplikace je jeden serializovatelný objekt `AppState`. */

export type CourseId = 'snidane' | 'svacina1' | 'obed' | 'svacina2' | 'vecere';

export type AllergenId =
  | 'lepek' | 'laktoza' | 'mleko' | 'orechy' | 'arasidy' | 'vejce'
  | 'soja' | 'ryby' | 'celer' | 'horcice' | 'sezam';

export type Severity = 'mirna' | 'stredni' | 'zavazna';
export type Unit = 'g' | 'ml' | 'ks';
export type CategoryId = 'zelenina' | 'maso' | 'mlecne' | 'pecivo' | 'suche' | 'ostatni';
export type GroupId = 'standard' | 'dite' | 'vedouci';

export interface Ingredient {
  id: string;
  name: string;
  /** Jednotka je pevná pro surovinu, takže se množství dají vždy sečíst. */
  unit: Unit;
  category: CategoryId;
  allergens: AllergenId[];
  /** Id surovin, které se nabídnou jako první náhrada. */
  substitutes: string[];
}

export interface RecipeItem {
  ingredientId: string;
  /** Množství na jednu standardní porci (koeficient 1). */
  amount: number;
}

export interface Recipe {
  id: string;
  name: string;
  courses: CourseId[];
  items: RecipeItem[];
  note: string;
}

/** Náhrada suroviny pro jednoho strávníka v jednom naplánovaném jídle. */
export interface Substitution {
  dinerId: string;
  ingredientId: string;
  /** null = surovinu vynechat bez náhrady. */
  substituteId: string | null;
  /** Množství náhrady / množství původní suroviny. null = množství ještě chybí. */
  ratio: number | null;
}

/** Část tábora, která jí v daný den zvlášť, třeba výlet. Kdo v žádné není, je „v táboře“. */
export interface Party {
  id: string;
  name: string;
  /** Počty lidí bez omezení, vybrané z `Group.count`. */
  counts: Record<GroupId, number>;
  /** Strávníci s omezením, kteří do skupiny patří. */
  dinerIds: string[];
}

export interface PlannedMeal {
  id: string;
  recipeId: string;
  /** 'vsichni', 'tabor' (kdo nikam neodjel), nebo id skupiny z `Day.parties`. */
  partyId: string;
  substitutions: Substitution[];
}

export interface Day {
  id: string;
  /** Prázdné = celý tábor jí společně. */
  parties: Party[];
  /** Chod může mít víc jídel, třeba polévku a hlavní jídlo. */
  meals: Record<CourseId, PlannedMeal[]>;
}

export interface Restriction {
  id: string;
  /** 'vlastni' se kontroluje proti seznamu `ingredientIds`. */
  allergen: AllergenId | 'vlastni';
  ingredientIds: string[];
  severity: Severity;
  note: string;
}

export interface Diner {
  id: string;
  name: string;
  groupId: GroupId;
  restrictions: Restriction[];
}

/** Skupina porcí bez omezení. Strávníci s omezením se přičítají navíc. */
export interface Group {
  id: GroupId;
  name: string;
  count: number;
  coefficient: number;
}

export interface AppState {
  version: 2;
  plan: { name: string; startDate: string | null; days: Day[] };
  groups: Group[];
  useCoefficients: boolean;
  diners: Diner[];
  ingredients: Ingredient[];
  recipes: Recipe[];
  shopping: {
    /** Rozsah dnů, indexy od 0 včetně. */
    from: number;
    to: number;
    /** Klíč "from-to" → id suroviny → množství v okamžiku odškrtnutí. */
    checked: Record<string, Record<string, number>>;
  };
}
