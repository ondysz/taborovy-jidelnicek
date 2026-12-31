import { Check, CircleAlert } from 'lucide-react';
import { useState } from 'react';
import { ALL, COURSES } from '../constants';
import { recipeConflicts, uncoveredParties } from '../lib/calc';
import { byName, normalize } from '../lib/format';
import { useStore } from '../store';
import type { CourseId, Day } from '../types';
import { PartySelect } from './DayPartiesDialog';
import { Dialog } from './ui';

export function RecipePicker({ day, course, onPick, onClose }: {
  day: Day; course: CourseId; onPick: (recipeId: string, partyId: string) => void; onClose: () => void;
}) {
  const { state, ctx } = useStore();
  // Když v chodu někomu jídlo chybí, nabídni rovnou jeho.
  const [partyId, setPartyId] = useState(() => uncoveredParties(state, day, course)[0] ?? ALL);
  const [query, setQuery] = useState('');
  const [all, setAll] = useState(false);
  const recipes = state.recipes
    .filter((r) => (all || r.courses.includes(course)) && normalize(r.name).includes(normalize(query)))
    .sort(byName);

  return (
    <Dialog title={`Přidat jídlo: ${COURSES.find((c) => c.id === course)!.name}`} onClose={onClose}>
      {day.parties.length > 0 && <div className="mb-3"><PartySelect day={day} value={partyId} onChange={setPartyId} /></div>}
      <input autoFocus type="search" className="field" placeholder="Hledat recept" aria-label="Hledat recept" value={query} onChange={(e) => setQuery(e.target.value)} />
      <label className="mt-2 flex min-h-10 items-center gap-2 text-sm">
        <input type="checkbox" className="size-4 accent-forest" checked={all} onChange={(e) => setAll(e.target.checked)} />
        Ukázat i recepty pro jiné chody
      </label>
      <ul className="mt-1 divide-y divide-line">
        {recipes.map((r) => {
          const names = [...new Set(recipeConflicts(ctx, r.id, day, partyId).map((c) => c.diner.name))];
          return (
            <li key={r.id}>
              <button type="button" onClick={() => onPick(r.id, partyId)} className="w-full rounded-md px-2 py-2.5 text-left hover:bg-leaf">
                <span className="block font-medium">{r.name}</span>
                {!r.items.length ? (
                  <span className="text-sm text-muted">Bez surovin, alergeny nejde ověřit</span>
                ) : names.length ? (
                  <span className="flex items-center gap-1 text-sm text-muted"><CircleAlert size={14} className="shrink-0 text-warn" aria-hidden />Náhradu potřebuje: {names.join(', ')}</span>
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
