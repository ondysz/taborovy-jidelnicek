import { Check, Trash2, CircleAlert } from 'lucide-react';
import { useState } from 'react';
import { ALLERGENS, COURSES, UNITS } from '../constants';
import { audience, matchingRestrictions, mealConflicts, mealNeeds, type Conflict } from '../lib/calc';
import { byName, formatAmount, formatNumber } from '../lib/format';
import { allMeals, dayLabel, findMeal, moveMeal, removeMeal, swapMeals, updateMeal } from '../lib/plan';
import { useStore } from '../store';
import type { CourseId, RecipeItem, Substitution } from '../types';
import { PartySelect } from './DayPartiesDialog';
import { Button, Dialog, NumberField, SeverityTag } from './ui';

export function MealDialog({ mealId, onClose }: { mealId: string; onClose: () => void }) {
  const { state, ctx, update } = useStore();
  const location = findMeal(state, mealId);
  const recipe = location && ctx.recipes.get(location.meal.recipeId);
  if (!location || !recipe) return null;
  const { meal, day } = location;
  const conflicts = mealConflicts(ctx, meal, day);
  const needs = mealNeeds(ctx, meal, day).sort((a, b) => byName(a.ingredient, b.ingredient));
  const unchecked = needs.filter((n) => n.ingredient.unchecked).map((n) => n.ingredient.name);
  const course = COURSES.find((c) => c.id === location.course)!;
  const others = allMeals(state).filter((l) => l.meal.recipeId === recipe.id && l.meal.id !== mealId);

  const setSubstitution = (c: Conflict, next: Omit<Substitution, 'dinerId' | 'ingredientId'> | null) =>
    update((s) =>
      updateMeal(s, mealId, (m) => {
        const rest = m.substitutions.filter((x) => x.dinerId !== c.diner.id || x.ingredientId !== c.ingredient.id);
        return {
          ...m,
          substitutions: next ? [...rest, { dinerId: c.diner.id, ingredientId: c.ingredient.id, ...next }] : rest,
        };
      }),
    );

  const copyToOthers = () =>
    update(
      (s) =>
        others.reduce(
          (acc, o) => updateMeal(acc, o.meal.id, (m) => ({ ...m, substitutions: meal.substitutions.map((x) => ({ ...x })) })),
          s,
        ),
      { toast: 'Náhrady použity i u dalších výskytů jídla' },
    );

  return (
    <Dialog
      wide title={recipe.name} onClose={onClose}
      footer={
        <>
          <Button
            variant="danger" className="mr-auto"
            onClick={() => { update((s) => removeMeal(s, mealId), { toast: 'Jídlo odebráno' }); onClose(); }}
          ><Trash2 size={16} aria-hidden />Odebrat z jídelníčku</Button>
          <Button variant="primary" onClick={onClose}>Hotovo</Button>
        </>
      }
    >
      <p className="text-sm text-muted">{dayLabel(state, location.dayIndex)}, {course.name}</p>
      {day.parties.length > 0 && (
        <div className="mt-3 max-w-xs">
          <PartySelect day={day} value={meal.partyId} onChange={(partyId) => update((s) => updateMeal(s, mealId, (m) => ({ ...m, partyId })))} />
        </div>
      )}
      {recipe.note && <p className="mt-2 text-sm">{recipe.note}</p>}

      <section className="mt-5">
        <h3 className="font-semibold">Intolerance a náhrady</h3>
        {!recipe.items.length ? (
          <p className="mt-1 text-sm text-muted">Recept nemá suroviny, takže u něj alergeny nejde ověřit. Doplníš je v záložce Recepty.</p>
        ) : conflicts.length ? (
          <>
            <ul className="mt-2 divide-y divide-line border-y border-line">
              {conflicts.map((c) => (
                <ConflictRow
                  key={`${c.diner.id}:${c.ingredient.id}`} conflict={c}
                  item={recipe.items.find((i) => i.ingredientId === c.ingredient.id)!} portions={recipe.portions}
                  onChange={(next) => setSubstitution(c, next)}
                />
              ))}
            </ul>
            {others.length > 0 && meal.substitutions.length > 0 && (
              <Button className="mt-3" onClick={copyToOthers}>Použít stejné náhrady všude, kde se jídlo opakuje ({others.length}×)</Button>
            )}
          </>
        ) : (
          <p className="mt-1 flex items-center gap-1.5 text-sm text-ok"><Check size={16} aria-hidden />Podle zadaných alergenů jídlo nikomu nevadí.</p>
        )}
      </section>

      {unchecked.length > 0 && (
        <p className="mt-3 text-sm text-muted">Složení se liší podle výrobce, zkontroluj obal: {unchecked.join(', ')}.</p>
      )}

      <section className="mt-6">
        <h3 className="font-semibold">Suroviny na {formatNumber(audience(state, day, meal.partyId).portions, 1)} porcí</h3>
        <table className="mt-2 w-full text-sm">
          <thead className="text-left text-muted">
            <tr><th className="py-1 font-medium">Surovina</th><th className="py-1 text-right font-medium">V receptu na {formatNumber(recipe.portions, 1)}</th><th className="py-1 text-right font-medium">Celkem</th></tr>
          </thead>
          <tbody className="divide-y divide-line border-t border-line">
            {needs.map((n) => {
              const item = recipe.items.find((i) => i.ingredientId === n.ingredient.id && i.unit === n.unit);
              return (
                <tr key={`${n.ingredient.id}|${n.unit}`}>
                  <td className="py-1.5">{n.ingredient.name}{(n.substitute || n.substituteAmount > 0) && <span className="ml-2 text-ok">náhrada</span>}{item?.note && <span className="block text-muted">{item.note}</span>}</td>
                  <td className="py-1.5 text-right text-muted">{item && item.amount !== null ? formatAmount(item.amount, item.unit) : ''}</td>
                  <td className="py-1.5 text-right font-medium">{n.amount > 0 ? formatAmount(n.amount, n.unit) : 'podle potřeby'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <MoveSection key={`${location.dayId}:${location.course}`} mealId={mealId} dayId={location.dayId} course={location.course} />
    </Dialog>
  );
}

const PROBLEM: Partial<Record<Conflict['status'], string>> = {
  'nahrada-nevhodna': 'Vybraná náhrada strávníkovi také nevyhovuje, vyber jinou.',
  'chybi-mnozstvi': 'Doplň množství náhrady, bez něj se nezapočte do nákupu.',
};

function ConflictRow({ conflict: c, item, portions, onChange }: {
  conflict: Conflict; item: RecipeItem; portions: number;
  onChange: (next: Omit<Substitution, 'dinerId' | 'ingredientId'> | null) => void;
}) {
  const { state, ctx } = useStore();
  const { diner, ingredient, substitution } = c;
  const safe = state.ingredients.filter((i) => i.id !== ingredient.id && !matchingRestrictions(i, diner).length);
  const suggested = safe.filter((i) => ingredient.substitutes.includes(i.id));
  const rest = safe.filter((i) => !suggested.includes(i)).sort(byName);
  const replacement = substitution?.substituteId ? ctx.ingredients.get(substitution.substituteId) : undefined;
  const replacementListed = !replacement || safe.includes(replacement);
  const baseAmount = (item.amount ?? 0) / portions;
  const unit = substitution?.unit ?? item.unit;
  const id = `${diner.id}-${ingredient.id}`;

  const select = (value: string) => {
    if (value === '') return onChange(null);
    if (value === 'vynechat') return onChange({ substituteId: null, ratio: null });
    onChange({ substituteId: value, ratio: 1 });
  };

  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        {c.resolved ? <Check size={17} className="text-ok" aria-label="Vyřešeno" /> : <CircleAlert size={17} className="text-warn" aria-label="Chybí náhrada" />}
        <strong>{diner.name}</strong>
        <SeverityTag severity={c.severity} />
        <span>
          {ingredient.name} ({c.restrictions.map((r) => (r.allergen === 'vlastni' ? r.note || 'vlastní omezení' : ALLERGENS[r.allergen].toLowerCase())).join(', ')})
        </span>
      </div>
      {c.restrictions.filter((r) => r.note && r.allergen !== 'vlastni').map((r) => <p key={r.id} className="mt-1 text-sm text-muted">{r.note}</p>)}
      {c.severity === 'zavazna' && <p className="mt-1 text-sm font-medium text-warn">Připravit odděleně a zkontrolovat složení na obalu.</p>}
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <div className="min-w-48 flex-1">
          <label htmlFor={`sub-${id}`} className="label">Náhrada</label>
          <select
            id={`sub-${id}`} className="field"
            value={substitution ? substitution.substituteId ?? 'vynechat' : ''} onChange={(e) => select(e.target.value)}
          >
            <option value="">Vyber náhradu</option>
            <option value="vynechat">Vynechat bez náhrady</option>
            {!replacementListed && <option value={replacement.id}>{replacement.name} (nevhodné)</option>}
            {suggested.length > 0 && <optgroup label="Doporučené">{suggested.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</optgroup>}
            <optgroup label="Ostatní bez konfliktu">{rest.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</optgroup>
          </select>
        </div>
        {replacement && item.amount !== null && (
          <div className="w-36">
            <label htmlFor={`amount-${id}`} className="label">Na porci ({UNITS[unit][0]})</label>
            <NumberField
              id={`amount-${id}`} value={substitution!.ratio === null ? null : substitution!.ratio * baseAmount}
              onChange={(n) => onChange({ substituteId: replacement.id, unit: substitution!.unit, ratio: n && baseAmount > 0 ? n / baseAmount : null })}
            />
          </div>
        )}
      </div>
      {PROBLEM[c.status] && <p className="mt-1.5 text-sm font-medium text-warn">{PROBLEM[c.status]}</p>}
    </li>
  );
}

/** Alternativa k přetahování pro telefon a klávesnici. */
function MoveSection({ mealId, dayId, course }: { mealId: string; dayId: string; course: CourseId }) {
  const { state, ctx, update } = useStore();
  const [target, setTarget] = useState({ dayId, course });
  const same = target.dayId === dayId && target.course === course;
  const targetMeals = state.plan.days.find((d) => d.id === target.dayId)?.meals[target.course] ?? [];
  return (
    <section className="mt-6">
      <h3 className="font-semibold">Přesunout jinam</h3>
      <div className="mt-2 flex flex-wrap gap-2">
        <select aria-label="Cílový den" className="field w-auto flex-1" value={target.dayId} onChange={(e) => setTarget({ ...target, dayId: e.target.value })}>
          {state.plan.days.map((d, i) => <option key={d.id} value={d.id}>{dayLabel(state, i)}</option>)}
        </select>
        <select aria-label="Cílový chod" className="field w-auto flex-1" value={target.course} onChange={(e) => setTarget({ ...target, course: e.target.value as CourseId })}>
          {COURSES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <Button disabled={same} onClick={() => update((s) => moveMeal(s, mealId, target.dayId, target.course), { toast: 'Jídlo přesunuto' })}>Přesunout</Button>
        {!same && targetMeals.map((m) => (
          <Button key={m.id} onClick={() => update((s) => swapMeals(s, mealId, m.id), { toast: 'Jídla prohozena' })}>
            Prohodit s: {ctx.recipes.get(m.recipeId)?.name}
          </Button>
        ))}
      </div>
    </section>
  );
}
