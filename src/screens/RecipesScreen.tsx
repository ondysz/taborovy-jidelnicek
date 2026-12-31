import { FileUp, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ImportRecipesDialog } from '../components/ImportRecipesDialog';
import { Button, Dialog, IconButton, NumberField, PageHeader } from '../components/ui';
import { ALLERGEN_IDS, ALLERGENS, CATEGORIES, COURSES, UNIT_IDS, UNITS } from '../constants';
import { portionTotals, type Ctx } from '../lib/calc';
import { byName, formatAmount, formatNumber, normalize } from '../lib/format';
import { allMeals, uid } from '../lib/plan';
import { useStore } from '../store';
import type { AllergenId, AppState, CategoryId, Ingredient, Recipe, RecipeItem, Unit } from '../types';

const recipeAllergens = (ctx: Ctx, r: Recipe) =>
  ALLERGEN_IDS.filter((a) => r.items.some((i) => ctx.ingredients.get(i.ingredientId)?.allergens.includes(a)));

const upsert = <T extends { id: string }>(list: T[], item: T) =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];

const ingredientUsed = (s: AppState, id: string) =>
  s.recipes.some((r) => r.items.some((i) => i.ingredientId === id)) ||
  allMeals(s).some((l) => l.meal.substitutions.some((x) => x.substituteId === id)) ||
  s.diners.some((d) => d.restrictions.some((r) => r.ingredientIds.includes(id)));

const newIngredient = (): Ingredient => ({ id: uid(), name: '', unit: 'g', category: 'suche', allergens: [], substitutes: [], unchecked: false });

export function RecipesScreen() {
  const { state, ctx } = useStore();
  const [view, setView] = useState<'recipes' | 'ingredients'>('recipes');
  const [importing, setImporting] = useState(false);
  const [query, setQuery] = useState('');
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [ingredient, setIngredient] = useState<Ingredient | null>(null);
  const match = (x: { name: string }) => normalize(x.name).includes(normalize(query));
  const recipes = state.recipes.filter(match).sort(byName);
  const ingredients = state.ingredients.filter(match).sort(byName);
  const row = 'w-full px-4 py-3 text-left hover:bg-leaf';

  return (
    <>
      <PageHeader title={view === 'recipes' ? 'Recepty' : 'Suroviny'}>
        <div role="group" aria-label="Zobrazení" className="flex rounded-md border border-[#86998a] bg-white p-0.5">
          {([['recipes', 'Recepty'], ['ingredients', 'Suroviny']] as const).map(([id, name]) => (
            <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)} className={`min-h-9 rounded px-3 text-sm font-medium ${view === id ? 'bg-forest text-white' : 'hover:bg-leaf'}`}>{name}</button>
          ))}
        </div>
        <input type="search" className="field w-44" placeholder="Hledat" aria-label="Hledat" value={query} onChange={(e) => setQuery(e.target.value)} />
        {view === 'recipes' && <Button onClick={() => setImporting(true)}><FileUp size={16} aria-hidden />Načíst dokument</Button>}
        <Button variant="primary" onClick={() => (view === 'recipes' ? setRecipe({ id: uid(), name: '', courses: ['obed'], portions: Math.round(portionTotals(state).portions) || 1, marks: '', items: [], note: '' }) : setIngredient(newIngredient()))}>
          <Plus size={17} aria-hidden />{view === 'recipes' ? 'Nový recept' : 'Nová surovina'}
        </Button>
      </PageHeader>

      <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-white">
        {view === 'recipes'
          ? recipes.map((r) => (
              <li key={r.id}>
                <button type="button" className={row} onClick={() => setRecipe(r)}>
                  <span className="flex flex-wrap items-baseline justify-between gap-x-4">
                    <strong className="font-semibold">{r.name} {r.marks}</strong>
                    <span className="text-sm text-muted">{COURSES.filter((c) => r.courses.includes(c.id)).map((c) => c.name).join(', ')}</span>
                  </span>
                  <span className="mt-0.5 block text-sm text-muted">
                    {r.items.length ? `Na ${formatNumber(r.portions, 1)} porcí: ` : 'Zatím bez surovin'}
                    {r.items.map((i) => `${ctx.ingredients.get(i.ingredientId)!.name}${i.amount === null ? '' : ` ${formatAmount(i.amount, i.unit)}`}`).join(', ')}
                  </span>
                  {recipeAllergens(ctx, r).length > 0 && <span className="mt-0.5 block text-sm text-forest">Obsahuje: {recipeAllergens(ctx, r).map((a) => ALLERGENS[a].toLowerCase()).join(', ')}</span>}
                </button>
              </li>
            ))
          : ingredients.map((i) => (
              <li key={i.id}>
                <button type="button" className={`${row} flex flex-wrap items-baseline gap-x-4`} onClick={() => setIngredient(i)}>
                  <strong className="font-semibold">{i.name}</strong>
                  <span className="text-sm text-muted">{CATEGORIES.find((c) => c.id === i.category)!.name}</span>
                  {i.allergens.length > 0 && <span className="text-sm text-forest">{i.allergens.map((a) => ALLERGENS[a].toLowerCase()).join(', ')}</span>}
                  {i.unchecked && <span className="text-sm text-muted">zkontrolovat složení</span>}
                </button>
              </li>
            ))}
        {!(view === 'recipes' ? recipes : ingredients).length && <li className="p-8 text-center text-muted">Nic neodpovídá hledání.</li>}
      </ul>

      {importing && <ImportRecipesDialog onClose={() => setImporting(false)} />}
      {recipe && <RecipeDialog key={recipe.id} initial={recipe} onClose={() => setRecipe(null)} />}
      {ingredient && <IngredientDialog key={ingredient.id} initial={ingredient} onClose={() => setIngredient(null)} />}
    </>
  );
}

function RecipeDialog({ initial, onClose }: { initial: Recipe; onClose: () => void }) {
  const { state, ctx, update } = useStore();
  const [r, setR] = useState(initial);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState<Ingredient | null>(null);
  const exists = ctx.recipes.has(initial.id);
  const uses = allMeals(state).filter((l) => l.meal.recipeId === initial.id).length;
  const addItem = (ingredientId: string) => setR((x) => ({ ...x, items: [...x.items, { ingredientId, amount: null, unit: state.ingredients.find((i) => i.id === ingredientId)?.unit ?? 'g', note: '' }] }));
  const setItem = (index: number, patch: Partial<RecipeItem>) =>
    setR((x) => ({ ...x, items: x.items.map((it, n) => (n === index ? { ...it, ...patch } : it)) }));

  const save = () => {
    if (!r.name.trim()) return setError('Vyplň název.');
    if (!r.courses.length) return setError('Vyber aspoň jeden chod.');
    if (!(r.portions > 0)) return setError('Doplň, na kolik porcí recept je.');
    if (r.items.some((i) => i.amount === 0)) return setError('Množství nemůže být nula. Prázdné pole znamená podle potřeby.');
    update((s) => ({ ...s, recipes: upsert(s.recipes, { ...r, name: r.name.trim() }) }));
    onClose();
  };

  return (
    <>
      <Dialog
        title={exists ? 'Upravit recept' : 'Nový recept'} onClose={onClose}
        footer={
          <>
            {exists && (
              <Button variant="danger" className="mr-auto" disabled={uses > 0}
                onClick={() => { update((s) => ({ ...s, recipes: s.recipes.filter((x) => x.id !== r.id) }), { toast: 'Recept smazán' }); onClose(); }}
              ><Trash2 size={16} aria-hidden />{uses ? `V jídelníčku ${uses}×, nejde smazat` : 'Smazat'}</Button>
            )}
            {error && <p role="alert" className="self-center text-sm font-medium text-danger">{error}</p>}
            <Button onClick={onClose}>Zrušit</Button><Button variant="primary" onClick={save}>Uložit</Button>
          </>
        }
      >
        <label><span className="label">Název</span><input autoFocus className="field" value={r.name} onChange={(e) => setR({ ...r, name: e.target.value })} /></label>
        <fieldset className="mt-4"><legend className="label">Hodí se na</legend>
          <div className="flex flex-wrap gap-x-4">
            {COURSES.map((c) => (
              <label key={c.id} className="flex min-h-9 items-center gap-2 text-sm">
                <input type="checkbox" className="size-4 accent-forest" checked={r.courses.includes(c.id)}
                  onChange={(e) => setR({ ...r, courses: e.target.checked ? [...r.courses, c.id] : r.courses.filter((x) => x !== c.id) })} />{c.name}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="mt-4 flex items-center gap-2 font-semibold">Suroviny na
          <NumberField className="max-w-20" aria-label="Počet standardních porcí" value={r.portions || null} onChange={(n) => setR({ ...r, portions: n ?? 0 })} />standardních porcí
        </label>
        <p className="mt-1 text-sm text-muted">Prázdné množství znamená podle potřeby.</p>
        <ul className="mt-2 grid gap-2">
          {r.items.map((item, index) => {
            const name = ctx.ingredients.get(item.ingredientId)?.name;
            return (
              <li key={index} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="min-w-32 flex-1">{name}{item.note && <span className="block text-muted">{item.note}</span>}</span>
                <NumberField className="max-w-22" aria-label={`Množství: ${name}`} value={item.amount} onChange={(amount) => setItem(index, { amount })} />
                <select className="field w-28" aria-label={`Jednotka: ${name}`} value={item.unit} onChange={(e) => setItem(index, { unit: e.target.value as Unit })}>
                  {UNIT_IDS.map((u) => <option key={u} value={u}>{UNITS[u][0]}</option>)}
                </select>
                <IconButton label={`Odebrat ${name}`} onClick={() => setR({ ...r, items: r.items.filter((_, n) => n !== index) })}><Trash2 size={16} /></IconButton>
              </li>
            );
          })}
        </ul>
        <div className="mt-2 flex flex-wrap gap-2">
          <select aria-label="Přidat surovinu" className="field w-auto flex-1" value="" onChange={(e) => addItem(e.target.value)}>
            <option value="">Přidat surovinu</option>
            {state.ingredients.filter((i) => !r.items.some((x) => x.ingredientId === i.id)).sort(byName).map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
          </select>
          <Button onClick={() => setCreating(newIngredient())}><Plus size={16} aria-hidden />Nová surovina</Button>
        </div>
        <label className="mt-4 block"><span className="label">Poznámka nebo postup</span><textarea rows={3} className="field" value={r.note} onChange={(e) => setR({ ...r, note: e.target.value })} /></label>
      </Dialog>
      {creating && <IngredientDialog initial={creating} onClose={() => setCreating(null)} onSaved={addItem} />}
    </>
  );
}

function IngredientDialog({ initial, onClose, onSaved }: { initial: Ingredient; onClose: () => void; onSaved?: (id: string) => void }) {
  const { state, ctx, update } = useStore();
  const [i, setI] = useState(initial);
  const [error, setError] = useState('');
  const exists = ctx.ingredients.has(initial.id);
  const used = exists && ingredientUsed(state, initial.id);
  const toggle = <T,>(list: T[], value: T, on: boolean) => (on ? [...list, value] : list.filter((x) => x !== value));

  const save = () => {
    const name = i.name.trim();
    if (!name) return setError('Vyplň název.');
    if (state.ingredients.some((x) => x.id !== i.id && normalize(x.name) === normalize(name))) return setError('Surovina s tímto názvem už existuje.');
    update((s) => ({ ...s, ingredients: upsert(s.ingredients, { ...i, name }) }));
    onSaved?.(i.id);
    onClose();
  };

  return (
    <Dialog
      title={exists ? 'Upravit surovinu' : 'Nová surovina'} onClose={onClose}
      footer={
        <>
          {exists && (
            <Button variant="danger" className="mr-auto" disabled={used}
              onClick={() => {
                update((s) => ({ ...s, ingredients: s.ingredients.filter((x) => x.id !== i.id).map((x) => ({ ...x, substitutes: x.substitutes.filter((y) => y !== i.id) })) }), { toast: 'Surovina smazána' });
                onClose();
              }}
            ><Trash2 size={16} aria-hidden />{used ? 'Používá se, nejde smazat' : 'Smazat'}</Button>
          )}
          {error && <p role="alert" className="self-center text-sm font-medium text-danger">{error}</p>}
          <Button onClick={onClose}>Zrušit</Button><Button variant="primary" onClick={save}>Uložit</Button>
        </>
      }
    >
      <label><span className="label">Název</span><input autoFocus className="field" value={i.name} onChange={(e) => setI({ ...i, name: e.target.value })} /></label>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label><span className="label">Kategorie nákupu</span>
          <select className="field" value={i.category} onChange={(e) => setI({ ...i, category: e.target.value as CategoryId })}>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        </label>
        <label><span className="label">Obvyklá jednotka</span>
          <select className="field" value={i.unit} onChange={(e) => setI({ ...i, unit: e.target.value as Unit })}>
            {UNIT_IDS.map((u) => <option key={u} value={u}>{UNITS[u][0]}</option>)}
          </select>
        </label>
      </div>
      <fieldset className="mt-4"><legend className="label">Obsahuje alergeny</legend>
        <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-3">
          {ALLERGEN_IDS.map((a: AllergenId) => (
            <label key={a} className="flex min-h-9 items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-forest" checked={i.allergens.includes(a)} onChange={(e) => setI({ ...i, allergens: toggle(i.allergens, a, e.target.checked) })} />{ALLERGENS[a]}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="mt-2 flex min-h-9 items-center gap-2 text-sm">
        <input type="checkbox" className="size-4 accent-forest" checked={!i.unchecked} onChange={(e) => setI({ ...i, unchecked: !e.target.checked })} />
        Alergeny jsem ověřil(a) podle obalu
      </label>
      <label className="mt-4 block"><span className="label">Doporučené náhrady</span>
        <select className="field" value="" onChange={(e) => setI({ ...i, substitutes: [...i.substitutes, e.target.value] })}>
          <option value="">Přidat náhradu</option>
          {state.ingredients.filter((x) => x.id !== i.id && !i.substitutes.includes(x.id)).sort(byName).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      </label>
      <div className="mt-2 flex flex-wrap gap-2">
        {i.substitutes.map((id) => (
          <Button key={id} className="bg-leaf" aria-label={`Odebrat ${ctx.ingredients.get(id)?.name}`} onClick={() => setI({ ...i, substitutes: i.substitutes.filter((x) => x !== id) })}>
            {ctx.ingredients.get(id)?.name}<span aria-hidden>×</span>
          </Button>
        ))}
      </div>
    </Dialog>
  );
}
