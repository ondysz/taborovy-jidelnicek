import { Backpack, Plus, Tent, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ALL, ALLERGENS, REST } from '../constants';
import { audience, overAssigned, partyName } from '../lib/calc';
import { formatNumber, plural } from '../lib/format';
import { dayLabel, setParties, uid } from '../lib/plan';
import { useStore } from '../store';
import type { Day, GroupId, Party } from '../types';
import { Button, Dialog, IconButton, NumberField } from './ui';

/** Štítek skupiny u jídla. Pro společná jídla se nekreslí. */
export function PartyTag({ day, partyId }: { day: Day; partyId: string }) {
  const { state } = useStore();
  if (partyId === ALL) return null;
  const Icon = partyId === REST ? Tent : Backpack;
  return (
    <span className={`my-0.5 inline-flex max-w-full items-center gap-1 rounded px-1.5 py-0.5 text-xs font-semibold ${partyId === REST ? 'bg-white text-forest ring-1 ring-forest/40 ring-inset' : 'bg-forest text-white print:bg-white print:text-ink print:ring-1'}`}>
      <Icon size={12} className="shrink-0" aria-hidden />
      <span className="truncate">{partyName(day, partyId)}</span>
      <span className="font-normal">{audience(state, day, partyId).people}</span>
    </span>
  );
}

export function PartySelect({ day, value, onChange }: { day: Day; value: string; onChange: (partyId: string) => void }) {
  const { state } = useStore();
  return (
    <label className="block">
      <span className="label">Pro koho</span>
      <select className="field" value={value} onChange={(e) => onChange(e.target.value)}>
        {[ALL, REST, ...day.parties.map((p) => p.id)].map((id) => (
          <option key={id} value={id}>{partyName(day, id)} ({audience(state, day, id).people})</option>
        ))}
      </select>
    </label>
  );
}

export function DayPartiesDialog({ dayId, onClose }: { dayId: string; onClose: () => void }) {
  const { state, update } = useStore();
  const index = state.plan.days.findIndex((d) => d.id === dayId);
  const day = state.plan.days[index];
  const newParty = (): Party => ({ id: uid(), name: 'Výlet', counts: { standard: 0, dite: 0, vedouci: 0 }, dinerIds: [] });
  const [parties, setDraft] = useState<Party[]>(() => (day.parties.length ? day.parties : [newParty()]));
  const [error, setError] = useState('');
  const draft = { parties };
  const over = overAssigned(state, draft);
  const others = state.plan.days.map((d, i) => ({ d, i })).filter(({ d }) => d.id !== dayId && d.parties.length > 0);

  const patch = (id: string, next: Partial<Party>) => setDraft(parties.map((p) => (p.id === id ? { ...p, ...next } : p)));
  const free = (p: Party, g: GroupId) =>
    Math.max(0, state.groups.find((x) => x.id === g)!.count - parties.reduce((sum, x) => sum + (x.id === p.id ? 0 : x.counts[g]), 0));
  const half = (p: Party) =>
    patch(p.id, {
      counts: Object.fromEntries(
        state.groups.map((g) => [g.id, Math.min(Math.round(g.count / 2), free(p, g.id))]),
      ) as Party['counts'],
    });
  const assignDiner = (dinerId: string, partyId: string) =>
    setDraft(parties.map((p) => {
      const rest = p.dinerIds.filter((d) => d !== dinerId);
      return { ...p, dinerIds: p.id === partyId ? [...rest, dinerId] : rest };
    }));

  const save = () => {
    const named = parties.map((p) => ({ ...p, name: p.name.trim() }));
    if (named.some((p) => !p.name)) return setError('Pojmenuj každou skupinu.');
    if (over.length) return setError('Ve skupinách je víc lidí, než kolik jich v táboře je.');
    if (named.some((p) => audience(state, { parties: named }, p.id).people === 0)) return setError('Každá skupina musí mít aspoň jednoho člověka.');
    update((s) => setParties(s, dayId, named), { toast: named.length ? 'Den rozdělen na skupiny' : 'Den je zase společný' });
    onClose();
  };

  return (
    <Dialog
      wide title={`Skupiny: ${dayLabel(state, index)}`} onClose={onClose}
      footer={
        <>
          {error && <p role="alert" className="mr-auto self-center text-sm font-medium text-danger">{error}</p>}
          <Button onClick={onClose}>Zrušit</Button>
          <Button variant="primary" onClick={save}>Uložit</Button>
        </>
      }
    >
      <p className="text-sm text-muted">
        Když část tábora odjede, zadej kdo. U každého jídla pak vybereš, jestli je pro všechny, pro výlet, nebo pro ty v táboře.
      </p>
      {others.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {others.map(({ d, i }) => (
            <Button key={d.id} onClick={() => setDraft(structuredClone(d.parties))}>Převzít rozdělení z {i + 1}. dne</Button>
          ))}
        </div>
      )}

      {parties.map((p, n) => (
        <section key={p.id} aria-label={p.name || `Skupina ${n + 1}`} className="mt-4 rounded-lg border border-line bg-mist p-4">
          <div className="flex items-end gap-2">
            <label className="flex-1"><span className="label">Název skupiny</span><input className="field" value={p.name} onChange={(e) => patch(p.id, { name: e.target.value })} /></label>
            <Button onClick={() => half(p)}>Polovina tábora</Button>
            <IconButton label={`Zrušit skupinu ${p.name}`} onClick={() => setDraft(parties.filter((x) => x.id !== p.id))}><Trash2 size={17} /></IconButton>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-3">
            {state.groups.map((g) => (
              <label key={g.id}>
                <span className="label">{g.name}</span>
                <NumberField integer max={9999} value={p.counts[g.id]} onChange={(v) => patch(p.id, { counts: { ...p.counts, [g.id]: v ?? 0 } })} />
                <span className={`mt-1 block text-sm ${p.counts[g.id] > free(p, g.id) ? 'font-medium text-danger' : 'text-muted'}`}>nejvýš {free(p, g.id)}</span>
              </label>
            ))}
          </div>
        </section>
      ))}
      <Button className="mt-3" onClick={() => setDraft([...parties, { ...newParty(), name: parties.length ? '' : 'Výlet' }])}>
        <Plus size={16} aria-hidden />{parties.length ? 'Další skupina' : 'Přidat skupinu'}
      </Button>

      {parties.length > 0 && state.diners.length > 0 && (
        <section className="mt-6">
          <h3 className="font-semibold">Kde budou strávníci s omezením</h3>
          <ul className="mt-2 divide-y divide-line border-y border-line">
            {state.diners.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
                <span className="min-w-40 flex-1"><strong>{d.name}</strong> <span className="text-muted">{d.restrictions.map((r) => (r.allergen === 'vlastni' ? r.note || 'vlastní' : ALLERGENS[r.allergen].toLowerCase())).join(', ')}</span></span>
                <select
                  aria-label={`Kde bude ${d.name}`} className="field w-44"
                  value={parties.find((p) => p.dinerIds.includes(d.id))?.id ?? REST} onChange={(e) => assignDiner(d.id, e.target.value)}
                >
                  <option value={REST}>V táboře</option>
                  {parties.map((p, i) => <option key={p.id} value={p.id}>{p.name || `Skupina ${i + 1}`}</option>)}
                </select>
              </li>
            ))}
          </ul>
        </section>
      )}

      <dl className="mt-5 flex flex-wrap gap-x-6 gap-y-1 text-sm">
        {(parties.length ? [REST, ...parties.map((p) => p.id)] : [ALL]).map((id) => {
          const a = audience(state, draft, id);
          return (
            <div key={id} className="flex gap-1.5">
              <dt className="font-semibold">{partyName(draft, id) || 'Bez názvu'}:</dt>
              <dd>{plural(a.people, 'člověk', 'lidé', 'lidí')}, {formatNumber(a.portions, 1)} porce</dd>
            </div>
          );
        })}
      </dl>
    </Dialog>
  );
}
