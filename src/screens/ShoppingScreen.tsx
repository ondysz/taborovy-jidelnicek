import { CircleAlert, Copy, FileText, Plus, Printer, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button, IconButton, PageHeader } from '../components/ui';
import { CATEGORIES } from '../constants';
import { rangeKey, shoppingList, shoppingTrips, type ShoppingLine } from '../lib/calc';
import { amountsText, copyAndOpen, downloadFile, shoppingDocx, shoppingHtml, shoppingText } from '../lib/export';
import { formatDay, plural } from '../lib/format';
import { dayLabel, uid } from '../lib/plan';
import { useStore } from '../store';
import type { AppState, CategoryId, ExtraItem, Unit } from '../types';

const MESSAGES = {
  text: 'Seznam je zkopírovaný.',
  docs: 'Seznam je zkopírovaný. V novém dokumentu ho vlož (Ctrl+V).',
  chyba: 'Kopírování se nepovedlo. Stáhni seznam jako dokument.',
};

export function ShoppingScreen() {
  const { state, ctx, update } = useStore();
  const { from, to } = state.shopping;
  const [message, setMessage] = useState<keyof typeof MESSAGES | null>(null);
  const [text, setText] = useState('');
  const [category, setCategory] = useState<CategoryId>('ostatni');
  const list = shoppingList(ctx, from, to);
  const lines = list.sections.flatMap((s) => s.lines);
  const extras = state.shopping.extras;
  const total = lines.length + extras.length;
  const done = lines.filter((l) => l.status === 'koupeno').length + extras.filter((e) => e.done).length;
  const trips = shoppingTrips(state);
  const title = `${state.plan.name}: nákup, ${dayLabel(state, from)}${to > from ? ` až ${dayLabel(state, to)}` : ''}`;

  const setShopping = (fn: (s: AppState['shopping']) => Partial<AppState['shopping']>) =>
    update((s) => ({ ...s, shopping: { ...s.shopping, ...fn(s.shopping) } }), { history: false });
  const setRange = (a: number, b: number) => setShopping(() => ({ from: Math.min(a, b), to: Math.max(a, b) }));
  const setExtra = (id: string, fn: (e: ExtraItem) => ExtraItem | null) =>
    setShopping((s) => ({ extras: s.extras.flatMap((e) => (e.id === id ? fn(e) ?? [] : e)) }));

  const toggle = (l: ShoppingLine) =>
    setShopping((s) => {
      const key = rangeKey(from, to);
      const checked = { ...s.checked[key] };
      if (l.status === 'koupeno') delete checked[l.ingredient.id];
      else checked[l.ingredient.id] = Object.fromEntries(l.amounts.map((a) => [a.unit, a.amount])) as Partial<Record<Unit, number>>;
      return { checked: { ...s.checked, [key]: checked } };
    });

  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setShopping((s) => ({ extras: [...s.extras, { id: uid(), text: text.trim(), category, done: false }] }));
    setText('');
  };

  const copy = () => navigator.clipboard.writeText(shoppingText(title, list)).then(() => setMessage('text'), () => setMessage('chyba'));
  const toDocs = () =>
    copyAndOpen(shoppingHtml(title, list), shoppingText(title, list), 'https://docs.new').then(() => setMessage('docs'), () => setMessage('chyba'));

  const dayOptions = state.plan.days.map((d, i) => <option key={d.id} value={i}>{dayLabel(state, i)}</option>);
  const row = 'flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 px-1 py-1.5 hover:bg-leaf print:min-h-0 print:py-0.5';

  return (
    <>
      <PageHeader title="Nákupní seznam">
        <Button onClick={copy} disabled={!total}><Copy size={16} aria-hidden />Kopírovat</Button>
        <Button onClick={toDocs} disabled={!total}><FileText size={16} aria-hidden />Dokumenty Google</Button>
        <Button onClick={() => downloadFile('nakup.docx', shoppingDocx(title, list))} disabled={!total}><FileText size={16} aria-hidden />Stáhnout dokument</Button>
        <Button variant="primary" onClick={() => window.print()} disabled={!total}><Printer size={16} aria-hidden />Tisk</Button>
      </PageHeader>

      {message && (
        <p role="status" className="mb-4 flex flex-wrap items-center gap-3 rounded-md border border-line bg-white px-4 py-2 text-sm print:hidden">
          {MESSAGES[message]}<Button onClick={() => setMessage(null)}>Skrýt</Button>
        </p>
      )}

      {trips.length > 0 && (
        <div role="group" aria-label="Nákupy" className="mb-4 flex flex-wrap gap-2 print:hidden">
          {trips.map((t, i) => {
            const active = t.from === from && t.to === to;
            return (
              <button key={t.from} type="button" aria-pressed={active} onClick={() => setRange(t.from, t.to)}
                className={`min-h-11 rounded-md border px-3 py-1 text-left text-sm leading-tight ${active ? 'border-forest bg-forest text-white' : 'border-line bg-white hover:bg-leaf'}`}>
                <strong className="block font-semibold">{i + 1}. nákup</strong>
                {formatDay(state.plan.startDate, t.from) || `${t.from + 1}. den`}
              </button>
            );
          })}
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-end gap-3 print:hidden">
        <label><span className="label">Od</span><select className="field w-auto" value={from} onChange={(e) => setRange(Number(e.target.value), Math.max(to, Number(e.target.value)))}>{dayOptions}</select></label>
        <label><span className="label">Do</span><select className="field w-auto" value={to} onChange={(e) => setRange(Math.min(from, Number(e.target.value)), Number(e.target.value))}>{dayOptions}</select></label>
        <Button onClick={() => setRange(0, state.plan.days.length - 1)}>Celý tábor</Button>
        <p className="ml-auto self-center text-sm">Koupeno <strong>{done} z {total}</strong></p>
      </div>

      <form onSubmit={add} className="mb-5 flex flex-wrap gap-2 print:hidden">
        <input className="field min-w-48 flex-1" aria-label="Vlastní položka" placeholder="Přidat vlastní položku, třeba houbičky - 2x" value={text} onChange={(e) => setText(e.target.value)} />
        <select className="field w-auto" aria-label="Oddíl vlastní položky" value={category} onChange={(e) => setCategory(e.target.value as CategoryId)}>
          {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <Button type="submit"><Plus size={16} aria-hidden />Přidat</Button>
      </form>

      <h1 className="mb-3 hidden text-xl font-bold print:block">{title}</h1>

      {(list.unresolved > 0 || list.withoutItems.length > 0) && (
        <div className="mb-5 grid gap-1 rounded-md border border-line bg-white px-4 py-3 text-sm">
          {list.unresolved > 0 && (
            <p className="flex items-start gap-2"><CircleAlert size={18} className="shrink-0 text-warn" aria-hidden />
              V těchto dnech zbývá vybrat {plural(list.unresolved, 'náhradu', 'náhrady', 'náhrad')}, v seznamu proto ještě nejsou.</p>
          )}
          {list.withoutItems.length > 0 && <p>Bez receptu, dopiš ručně: {list.withoutItems.join(', ')}.</p>}
        </div>
      )}

      {list.sections.length ? (
        <div className="gap-6 md:columns-2 xl:columns-3 print:columns-2">
          {list.sections.map((s) => (
            <section key={s.category} className="mb-6">
              <h2 className="mb-1 break-after-avoid border-b-2 border-forest pb-1 font-semibold">{s.name}</h2>
              <ul>
                {s.lines.map((l) => (
                  <li key={l.ingredient.id} className="flex break-inside-avoid border-b border-line">
                    <label className={row}>
                      <input type="checkbox" className="size-5 shrink-0 accent-forest" checked={l.status === 'koupeno'} onChange={() => toggle(l)} />
                      <span className={`min-w-0 flex-1 ${l.status === 'koupeno' ? 'text-muted line-through' : ''}`}>
                        {l.ingredient.name}
                        {l.substitute ? <span className="ml-2 text-sm text-ok">náhrada</span>
                          : l.substituteAmounts.length > 0 && <span className="ml-2 text-sm text-ok">z toho náhrada {amountsText(l, l.substituteAmounts)}</span>}
                        {l.status === 'dokoupit' && <span className="block text-sm font-medium text-warn">Dokoupit ještě {amountsText(l, l.missing)}</span>}
                      </span>
                      <span className={`max-w-[55%] text-right ${l.amounts.length ? 'font-medium' : 'text-sm text-muted'}`}>{amountsText(l)}</span>
                    </label>
                  </li>
                ))}
                {s.extras.map((e) => (
                  <li key={e.id} className="flex break-inside-avoid items-center border-b border-line">
                    <label className={row}>
                      <input type="checkbox" className="size-5 shrink-0 accent-forest" checked={e.done} onChange={() => setExtra(e.id, (x) => ({ ...x, done: !x.done }))} />
                      <span className={`min-w-0 flex-1 break-words ${e.done ? 'text-muted line-through' : ''}`}>{e.text}</span>
                    </label>
                    <IconButton label={`Odebrat ${e.text}`} className="print:hidden" onClick={() => setExtra(e.id, () => null)}><X size={16} /></IconButton>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <p className="rounded-lg border border-dashed border-[#a3b8a4] p-8 text-center text-muted">V těchto dnech zatím není nic k nákupu.</p>
      )}
    </>
  );
}
