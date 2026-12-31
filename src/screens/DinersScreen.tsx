import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button, Dialog, IconButton, NumberField, PageHeader, SeverityTag } from '../components/ui';
import { ALLERGEN_IDS, ALLERGENS, SEVERITIES, SEVERITY_IDS } from '../constants';
import { coefficient, portionTotals } from '../lib/calc';
import { byName, formatNumber, plural } from '../lib/format';
import { uid } from '../lib/plan';
import { useStore } from '../store';
import type { Diner, Group, GroupId, Restriction, Severity } from '../types';

const newRestriction = (): Restriction => ({ id: uid(), allergen: 'lepek', ingredientIds: [], severity: 'stredni', note: '' });

export function DinersScreen() {
  const { state, ctx, update } = useStore();
  const [editing, setEditing] = useState<Diner | null>(null);
  const totals = portionTotals(state);
  const setGroup = (id: GroupId, patch: Partial<Group>) =>
    update((s) => ({ ...s, groups: s.groups.map((g) => (g.id === id ? { ...g, ...patch } : g)) }));

  return (
    <>
      <PageHeader title="Strávníci" />
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <section className="rounded-lg border border-line bg-white p-5">
          <h2 className="text-lg font-semibold">Porce bez omezení</h2>
          <p className="mt-1 text-sm text-muted">Lidi s alergií sem nepočítej, přičtou se sami ze seznamu.</p>
          <table className="mt-4 w-full text-sm">
            <thead className="text-left text-muted">
              <tr><th className="pb-2 font-medium">Skupina</th><th className="pb-2 font-medium">Počet</th>{state.useCoefficients && <th className="pb-2 font-medium">Koeficient</th>}</tr>
            </thead>
            <tbody>
              {state.groups.map((g) => (
                <tr key={g.id}>
                  <td className="py-1 pr-2 font-medium">{g.name}</td>
                  <td className="py-1 pr-2"><NumberField integer max={9999} className="max-w-24" aria-label={`Počet: ${g.name}`} value={g.count} onChange={(n) => setGroup(g.id, { count: n ?? 0 })} /></td>
                  {state.useCoefficients && (
                    <td className="py-1">
                      {g.id === 'standard' ? <span className="px-3">1</span> : (
                        <NumberField max={10} className="max-w-24" aria-label={`Koeficient: ${g.name}`} value={g.coefficient} onChange={(n) => { if (n) setGroup(g.id, { coefficient: n }); }} />
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          <label className="mt-3 flex min-h-10 items-center gap-2 text-sm font-medium">
            <input type="checkbox" className="size-4 accent-forest" checked={state.useCoefficients} onChange={(e) => update((s) => ({ ...s, useCoefficients: e.target.checked }))} />
            Počítat s koeficienty dětí a vedoucích
          </label>
          <p className="mt-3 border-t border-line pt-3">
            Celkem <strong>{plural(totals.people, 'strávník', 'strávníci', 'strávníků')}</strong>, přepočteno <strong>{formatNumber(totals.portions, 1)}</strong> standardní porce
          </p>
        </section>

        <section>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Intolerance a alergie</h2>
            <Button variant="primary" onClick={() => setEditing({ id: uid(), name: '', groupId: 'dite', restrictions: [newRestriction()] })}>
              <Plus size={17} aria-hidden />Přidat strávníka
            </Button>
          </div>
          {state.diners.length ? (
            <ul className="divide-y divide-line rounded-lg border border-line bg-white">
              {state.diners.map((d) => (
                <li key={d.id} className="flex items-start gap-2 p-4">
                  <div className="min-w-0 flex-1">
                    <p><strong>{d.name}</strong> <span className="text-sm text-muted">{state.groups.find((g) => g.id === d.groupId)!.name}, koef. {formatNumber(coefficient(state, d.groupId))}</span></p>
                    <ul className="mt-1.5 grid gap-1.5 text-sm">
                      {d.restrictions.map((r) => (
                        <li key={r.id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <SeverityTag severity={r.severity} />
                          <span className="font-medium">
                            {r.allergen === 'vlastni' ? r.ingredientIds.map((i) => ctx.ingredients.get(i)?.name).filter(Boolean).join(', ') || 'Vlastní, hlídat ručně' : ALLERGENS[r.allergen]}
                          </span>
                          {r.note && <span className="text-muted">{r.note}</span>}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <IconButton label={`Upravit: ${d.name}`} onClick={() => setEditing(d)}><Pencil size={17} /></IconButton>
                  <IconButton label={`Smazat: ${d.name}`} onClick={() => update((s) => ({ ...s, diners: s.diners.filter((x) => x.id !== d.id) }), { toast: `${d.name}: smazáno` })}><Trash2 size={17} /></IconButton>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-lg border border-dashed border-[#a3b8a4] p-8 text-center text-muted">Zatím nikdo. Přidej strávníka a jídelníček ho začne hlídat.</p>
          )}
        </section>
      </div>
      {editing && <DinerDialog key={editing.id} initial={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function DinerDialog({ initial, onClose }: { initial: Diner; onClose: () => void }) {
  const { state, ctx, update } = useStore();
  const [d, setD] = useState(initial);
  const [error, setError] = useState('');
  const setR = (id: string, patch: Partial<Restriction>) =>
    setD({ ...d, restrictions: d.restrictions.map((r) => (r.id === id ? { ...r, ...patch } : r)) });

  const save = () => {
    if (!d.name.trim()) return setError('Vyplň jméno.');
    if (!d.restrictions.length) return setError('Přidej aspoň jedno omezení. Lidi bez omezení započítej do porcí.');
    if (d.restrictions.some((r) => r.allergen === 'vlastni' && !r.ingredientIds.length && !r.note.trim()))
      return setError('U vlastního omezení vyber suroviny nebo napiš poznámku.');
    const next = { ...d, name: d.name.trim() };
    update((s) => ({
      ...s,
      diners: s.diners.some((x) => x.id === d.id) ? s.diners.map((x) => (x.id === d.id ? next : x)) : [...s.diners, next],
    }));
    onClose();
  };

  return (
    <Dialog
      title={initial.name ? `Upravit: ${initial.name}` : 'Nový strávník'} onClose={onClose}
      footer={<>{error && <p role="alert" className="mr-auto self-center text-sm font-medium text-danger">{error}</p>}<Button onClick={onClose}>Zrušit</Button><Button variant="primary" onClick={save}>Uložit</Button></>}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label><span className="label">Jméno</span><input autoFocus className="field" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} /></label>
        <label><span className="label">Velikost porce</span>
          <select className="field" value={d.groupId} onChange={(e) => setD({ ...d, groupId: e.target.value as GroupId })}>
            {state.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </label>
      </div>
      <h3 className="mt-5 font-semibold">Omezení</h3>
      <ul className="divide-y divide-line">
        {d.restrictions.map((r) => (
          <li key={r.id} className="grid gap-3 py-4 sm:grid-cols-2">
            <label><span className="label">Co nesmí</span>
              <select className="field" value={r.allergen} onChange={(e) => setR(r.id, { allergen: e.target.value as Restriction['allergen'], ingredientIds: [] })}>
                {ALLERGEN_IDS.map((a) => <option key={a} value={a}>{ALLERGENS[a]}</option>)}
                <option value="vlastni">Vlastní omezení</option>
              </select>
            </label>
            <label><span className="label">Závažnost</span>
              <select className="field" value={r.severity} onChange={(e) => setR(r.id, { severity: e.target.value as Severity })}>
                {SEVERITY_IDS.map((s) => <option key={s} value={s}>{SEVERITIES[s]}</option>)}
              </select>
            </label>
            {r.allergen === 'vlastni' && (
              <div className="sm:col-span-2">
                <label><span className="label">Hlídané suroviny</span>
                  <select className="field" value="" onChange={(e) => setR(r.id, { ingredientIds: [...r.ingredientIds, e.target.value] })}>
                    <option value="">Přidat surovinu</option>
                    {state.ingredients.filter((i) => !r.ingredientIds.includes(i.id)).sort(byName).map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                  </select>
                </label>
                <div className="mt-2 flex flex-wrap gap-2">
                  {r.ingredientIds.map((i) => (
                    <Button key={i} className="bg-leaf" aria-label={`Odebrat ${ctx.ingredients.get(i)?.name}`} onClick={() => setR(r.id, { ingredientIds: r.ingredientIds.filter((x) => x !== i) })}>
                      {ctx.ingredients.get(i)?.name}<span aria-hidden>×</span>
                    </Button>
                  ))}
                </div>
                {!r.ingredientIds.length && <p className="text-sm text-warn">Bez vybraných surovin aplikace na omezení neupozorní.</p>}
              </div>
            )}
            <div className="flex items-end gap-2 sm:col-span-2">
              <label className="flex-1"><span className="label">Poznámka</span><input className="field" value={r.note} onChange={(e) => setR(r.id, { note: e.target.value })} /></label>
              <IconButton label="Odebrat omezení" onClick={() => setD({ ...d, restrictions: d.restrictions.filter((x) => x.id !== r.id) })}><Trash2 size={17} /></IconButton>
            </div>
          </li>
        ))}
      </ul>
      <Button onClick={() => setD({ ...d, restrictions: [...d.restrictions, newRestriction()] })}><Plus size={16} aria-hidden />Další omezení</Button>
    </Dialog>
  );
}
