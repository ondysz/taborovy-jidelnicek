import { useState } from 'react';
import { dayLabel } from '../lib/plan';
import { useStore } from '../store';
import { Button, Dialog } from './ui';

export function DayNoteDialog({ dayId, onClose }: { dayId: string; onClose: () => void }) {
  const { state, update } = useStore();
  const index = state.plan.days.findIndex((d) => d.id === dayId);
  const day = state.plan.days[index];
  const [note, setNote] = useState(day?.note ?? '');
  const [shoppingDay, setShoppingDay] = useState(day?.shoppingDay ?? false);
  if (!day) return null;
  const save = () => {
    update((s) => ({
      ...s, plan: { ...s.plan, days: s.plan.days.map((d) => (d.id === dayId ? { ...d, note: note.trim(), shoppingDay } : d)) },
    }));
    onClose();
  };
  return (
    <Dialog title={dayLabel(state, index)} onClose={onClose}
      footer={<><Button onClick={onClose}>Zrušit</Button><Button variant="primary" onClick={save}>Uložit</Button></>}>
      <label><span className="label">Poznámka ke dni</span>
        <textarea autoFocus rows={6} className="field" value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <label className="mt-3 flex min-h-10 items-center gap-2 text-sm">
        <input type="checkbox" className="size-4 accent-forest" checked={shoppingDay} onChange={(e) => setShoppingDay(e.target.checked)} />
        V tento den se jede na nákup
      </label>
    </Dialog>
  );
}
