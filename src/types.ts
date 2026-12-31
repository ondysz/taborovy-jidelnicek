/** Datový model. Celý stav aplikace je jeden serializovatelný objekt `AppState`. */

export type CourseId = 'snidane' | 'svacina1' | 'obed' | 'svacina2' | 'vecere';

export type AllergenId =
  | 'lepek' | 'laktoza' | 'mleko' | 'orechy' | 'arasidy' | 'vejce'
  | 'soja' | 'ryby' | 'celer' | 'horcice' | 'sezam';

export type Severity = 'mirna' | 'stredni' | 'zavazna';
/** Různé jednotky se nepřevádějí, v nákupu se vypíšou vedle sebe: „cibule - 3 kg + 45 ks“. */
export type Unit =
  | 'g' | 'ml' | 'ks' | 'bal' | 'kelímek' | 'sáček' | 'konzerva' | 'svazek' | 'palice' | 'stroužek'
  | 'PL' | 'ČL' | 'špetka' | 'hrnek' | 'kostka' | 'mísa';
export type CategoryId =
  | 'zelenina' | 'pecivo' | 'suche' | 'konzervy' | 'maso' | 'mlecne' | 'bezlepek' | 'koreni' | 'ostatni' | 'drogerie';
export type GroupId = 'standard' | 'dite' | 'vedouci';

export interface Ingredient {
  id: string;
  name: string;
  /** Výchozí jednotka, recept může použít jinou. */
  unit: Unit;
  category: CategoryId;
  allergens: AllergenId[];
  /** Id surovin, které se nabídnou jako první náhrada. */
  substitutes: string[];
  /** Surovina z importu, u které ještě nikdo nepotvrdil alergeny. */
  unchecked: boolean;
}

export interface RecipeItem {
  ingredientId: string;
  /** Množství na `Recipe.portions` porcí. null = podle potřeby. */
  amount: number | null;
  unit: Unit;
  /** Dovětek z receptu, třeba „+ 4 bzl“. */
  note: string;
}

export interface Recipe {
  id: string;
  name: string;
  courses: CourseId[];
  /** Na kolik standardních porcí jsou množství napsaná. */
  portions: number;
  /** Značky z tabulky: 🐮 maso, 🍅 vegetariánské, 🥛 mléko. */
  marks: string;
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
  /** Jednotka náhrady, když je jiná než v receptu. */
  unit?: Unit;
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
  note: string;
  /** V tento den se jede nakupovat. */
  shoppingDay: boolean;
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

/** Ručně přidaná položka nákupu, která není z receptu. */
export interface ExtraItem {
  id: string;
  text: string;
  category: CategoryId;
  done: boolean;
}

export interface AppState {
  version: 3;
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
    /** Klíč "from-to" → id suroviny → množství podle jednotek v okamžiku odškrtnutí. */
    checked: Record<string, Record<string, Partial<Record<Unit, number>>>>;
    extras: ExtraItem[];
  };
}
