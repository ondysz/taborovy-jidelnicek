import { Copy, FileSpreadsheet, Printer, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { Button, PageHeader } from '../components/ui';
import { rangeKey, shoppingList, type ShoppingLine } from '../lib/calc';
import { downloadFile, remaining, shoppingCsv, shoppingText } from '../lib/export';
import { formatAmount, plural } from '../lib/format';
import { dayLabel } from '../lib/plan';
import { useStore } from '../store';

export function ShoppingScreen() {
  const { state, ctx, update } = useStore();
  const { from, to } = state.shopping;
  const [copied, setCopied] = useState<'ok' | 'chyba' | null>(null);
  const list = shoppingList(ctx, from, to);
  const lines = list.sections.flatMap((s) => s.lines);
  const done = lines.filter((l) => l.status === 'koupeno').length;
  const title = `${state.plan.name}: nákup, ${dayLabel(state, from)}${to > from ? ` až ${dayLabel(state, to)}` : ''}`;

  const setRange = (a: number, b: number) =>
    update((s) => ({ ...s, shopping: { ...s.shopping, from: Math.min(a, b), to: Math.max(a, b) } }), { history: false });

  const toggle = (l: ShoppingLine) =>
    update((s) => {
      const key = rangeKey(from, to);
      const checked = { ...s.shopping.checked[key] };
      if (l.status === 'koupeno') delete checked[l.ingredient.id];
      else checked[l.ingredient.id] = l.amount;
      return { ...s, shopping: { ...s.shopping, checked: { ...s.shopping.checked, [key]: checked } } };
    }, { history: false });

  const copy = () =>
    navigator.clipboard.writeText(shoppingText(title, list)).then(() => setCopied('ok'), () => setCopied('chyba'))
      .then(() => setTimeout(() => setCopied(null), 2500));

  const dayOptions = state.plan.days.map((d, i) => <option key={d.id} value={i}>{dayLabel(state, i)}</option>);

  return (
    <>
      <PageHeader title="Nákupní seznam">
        <Button onClick={copy} disabled={!lines.length}><Copy size={16} aria-hidden /><span aria-live="polite">{copied === 'ok' ? 'Zkopírováno' : copied === 'chyba' ? 'Kopírování selhalo' : 'Kopírovat text'}</span></Button>
        <Button onClick={() => downloadFile('nakupni-seznam.csv', shoppingCsv(list), 'text/csv')} disabled={!lines.length}><FileSpreadsheet size={16} aria-hidden />Stáhnout CSV</Button>
        <Button variant="primary" onClick={() => window.print()} disabled={!lines.length}><Printer size={16} aria-hidden />Tisk</Button>
      </PageHeader>

      <div className="mb-5 flex flex-wrap items-end gap-3 print:hidden">
        <label><span className="label">Od</span><select className="field w-auto" value={from} onChange={(e) => setRange(Number(e.target.value), Math.max(to, Number(e.target.value)))}>{dayOptions}</select></label>
        <label><span className="label">Do</span><select className="field w-auto" value={to} onChange={(e) => setRange(Math.min(from, Number(e.target.value)), Number(e.target.value))}>{dayOptions}</select></label>
        <Button onClick={() => setRange(0, state.plan.days.length - 1)}>Celý tábor</Button>
        <p className="ml-auto self-center text-sm">Koupeno <strong>{done} z {lines.length}</strong></p>
      </div>

      <h1 className="mb-3 hidden text-xl font-bold print:block">{title}</h1>

      {list.unresolved > 0 && (
        <p className="mb-5 flex items-start gap-2 rounded-md bg-danger-soft px-4 py-3 text-sm font-medium text-danger">
          <TriangleAlert size={18} className="shrink-0" aria-hidden />
          V tomto rozsahu {list.unresolved === 1 ? 'zbývá' : 'je'} {plural(list.unresolved, 'nevyřešené varování', 'nevyřešená varování', 'nevyřešených varování')}. Náhrady pro ně v seznamu chybí.
        </p>
      )}

      {lines.length ? (
        <div className="gap-6 md:columns-2 xl:columns-3 print:columns-2">
          {list.sections.map((s) => (
            <section key={s.category} className="mb-6 break-inside-avoid">
              <h2 className="mb-1 border-b-2 border-forest pb-1 font-semibold">{s.name}</h2>
              <ul>
                {s.lines.map((l) => (
                  <li key={l.ingredient.id} className="border-b border-line">
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 px-1 py-1.5 hover:bg-leaf print:min-h-0">
                      <input type="checkbox" className="size-5 shrink-0 accent-forest" checked={l.status === 'koupeno'} onChange={() => toggle(l)} />
                      <span className={`min-w-0 flex-1 ${l.status === 'koupeno' ? 'text-muted line-through' : ''}`}>
                        {l.ingredient.name}
                        {l.substituteAmount > 0 && (
                          <span className="ml-2 text-sm text-ok">
                            {l.substituteAmount >= l.amount - 1 ? 'náhrada' : `z toho náhrada ${formatAmount(l.substituteAmount, l.ingredient.unit)}`}
                          </span>
                        )}
                        {l.status === 'dokoupit' && <span className="block text-sm font-medium text-warn">Dokoupit ještě {formatAmount(remaining(l), l.ingredient.unit)}</span>}
                      </span>
                      <span className="font-medium whitespace-nowrap">{formatAmount(l.amount, l.ingredient.unit)}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <p className="rounded-lg border border-dashed border-[#a3b8a4] p-8 text-center text-muted">V těchto dnech zatím není žádné jídlo.</p>
      )}
    </>
  );
}
