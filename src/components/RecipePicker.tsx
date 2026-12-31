import { Check, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { COURSES } from '../constants';
import { recipeConflicts } from '../lib/calc';
import { byName, normalize } from '../lib/format';
import { useStore } from '../store';
import type { CourseId } from '../types';
import { Dialog } from './ui';

export function RecipePicker({ course, onPick, onClose }: {
  course: CourseId; onPick: (recipeId: string) => void; onClose: () => void;
}) {
  const { state, ctx } = useStore();
  const [query, setQuery] = useState('');
  const [all, setAll] = useState(false);
  const recipes = state.recipes
    .filter((r) => (all || r.courses.includes(course)) && normalize(r.name).includes(normalize(query)))
    .sort(byName);

  return (
    <Dialog title={`Přidat jídlo: ${COURSES.find((c) => c.id === course)!.name}`} onClose={onClose}>
      <input autoFocus type="search" className="field" placeholder="Hledat recept" aria-label="Hledat recept" value={query} onChange={(e) => setQuery(e.target.value)} />
      <label className="mt-2 flex min-h-10 items-center gap-2 text-sm">
        <input type="checkbox" className="size-4 accent-navy" checked={all} onChange={(e) => setAll(e.target.checked)} />
        Ukázat i recepty pro jiné chody
      </label>
      <ul className="mt-1 divide-y divide-line">
        {recipes.map((r) => {
          const names = [...new Set(recipeConflicts(ctx, r.id).map((c) => c.diner.name))];
          return (
            <li key={r.id}>
              <button type="button" onClick={() => onPick(r.id)} className="w-full rounded-md px-2 py-2.5 text-left hover:bg-sky">
                <span className="block font-medium">{r.name}</span>
                {names.length ? (
                  <span className="flex items-center gap-1 text-sm text-danger"><TriangleAlert size={14} aria-hidden />Náhradu potřebuje: {names.join(', ')}</span>
                ) : (
                  <span className="flex items-center gap-1 text-sm text-ok"><Check size={14} aria-hidden />Bez známého konfliktu</span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      {!recipes.length && <p className="py-6 text-center text-muted">Nic neodpovídá. Zkus jiný název nebo ukaž i jiné chody.</p>}
    </Dialog>
  );
}
