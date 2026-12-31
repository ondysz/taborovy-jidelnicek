import { useState } from 'react';
import { MAX_DAYS } from '../constants';
import { daysBetween, isoDate, plural } from '../lib/format';
import { setDayCount } from '../lib/plan';
import { useStore } from '../store';
import { Button } from './ui';

const addDays = (iso: string, n: number) => {
  const [y, m, d] = iso.split('-').map(Number);
  return isoDate(new Date(y, m - 1, d + n));
};
/** Při psaní roku pole hlásí i „0002“. */
const complete = (iso: string) => Number(iso.slice(0, 4)) >= 2000;

export function DateRange() {
  const { state, update } = useStore();
  const { startDate, days } = state.plan;
  const [draft, setDraft] = useState<string | null>(null);
  const end = startDate ? addDays(startDate, days.length - 1) : '';
  const count = startDate && draft && complete(draft) ? daysBetween(startDate, draft) + 1 : null;
  const tooLong = count !== null && count > MAX_DAYS;
  const removed = count !== null && count >= 1 ? days.slice(count).filter((d) => Object.values(d.meals).some((m) => m.length)).length : 0;

  const setCount = (n: number) => {
    update((s) => setDayCount(s, n), { toast: `Jídelníček má ${plural(n, 'den', 'dny', 'dní')}` });
    setDraft(null);
  };
  const setEnd = (value: string) => {
    setDraft(value);
    if (!startDate || !complete(value)) return;
    const n = daysBetween(startDate, value) + 1;
    // Dny s jídly se nemažou samy, datum může být teprve rozepsané.
    const losesMeals = days.slice(Math.max(n, 0)).some((d) => Object.values(d.meals).some((m) => m.length));
    if (n >= 1 && n <= MAX_DAYS && n !== days.length && !losesMeals) setCount(n);
  };

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
      <label className="flex items-center gap-2">Od
        <input type="date" className="field w-auto" value={startDate ?? ''}
          onChange={(e) => {
            const value = e.target.value;
            if (!value || complete(value)) { setDraft(null); update((s) => ({ ...s, plan: { ...s.plan, startDate: value || null } })); }
          }} />
      </label>
      <label className="flex items-center gap-2">do
        <input type="date" className="field w-auto disabled:bg-mist" disabled={!startDate} value={draft ?? end} min={startDate ?? undefined}
          onChange={(e) => setEnd(e.target.value)} onBlur={() => { if (!removed && !tooLong) setDraft(null); }} />
      </label>
      <span className="font-normal text-muted">{plural(days.length, 'den', 'dny', 'dní')}</span>
      {removed > 0 && (
        <span className="flex items-center gap-2">
          <Button variant="primary" onClick={() => setCount(count!)}>Zkrátit, zmizí {plural(removed, 'den', 'dny', 'dní')} s jídly</Button>
          <Button onClick={() => setDraft(null)}>Nechat</Button>
        </span>
      )}
      {tooLong && <span role="alert" className="text-warn">Nejvíc {MAX_DAYS} dní.</span>}
    </div>
  );
}
