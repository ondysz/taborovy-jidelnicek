import { FileUp } from 'lucide-react';
import { useState } from 'react';
import { createSeed } from '../data/seed';
import { byName, formatDay, plural } from '../lib/format';
import { applyMenu, parseMenu, suggestRecipes, type MealChoice, type ParsedMenu } from '../lib/io/menu';
import { readXlsx } from '../lib/io/xlsx';
import { useStore } from '../store';
import { Button, Dialog, FileButton } from './ui';

export function ImportMenuDialog({ onClose }: { onClose: () => void }) {
  const { state, update } = useStore();
  const [menu, setMenu] = useState<ParsedMenu | null>(null);
  const [choices, setChoices] = useState<MealChoice[]>([]);
  const [people, setPeople] = useState(true);
  const [error, setError] = useState('');

  const open = async (file: File) => {
    try {
      const parsed = parseMenu(await readXlsx(await file.arrayBuffer()));
      setMenu(parsed);
      setChoices(suggestRecipes(parsed, state.recipes));
      setError('');
    } catch (e) {
      setMenu(null);
      setError((e as Error).message);
    }
  };
  const hasPeople = !!menu && (menu.groups.length > 0 || menu.diners.length > 0);
  const save = () => {
    update((s) => applyMenu(s, menu!, choices, people && hasPeople), { toast: 'Jídelníček načten z tabulky' });
    onClose();
  };
  const setPart = (choice: MealChoice, index: number, recipeId: string | null) =>
    setChoices((list) => list.map((c) =>
      c === choice ? { ...c, parts: c.parts.map((p, i) => (i === index ? { ...p, recipeId } : p)) } : c));

  const rows = (list: MealChoice[]) => (
    <ul className="divide-y divide-line border-y border-line">
      {list.map((c) => (
        <li key={c.name} className="grid items-center gap-x-3 gap-y-1 py-2 text-sm sm:grid-cols-2">
          <span className="font-medium">{c.name} {c.marks}</span>
          <span className="grid gap-1">
            {c.parts.map((p, i) => (
              <select key={i} className="field" aria-label={`Recept pro: ${p.name}`} value={p.recipeId ?? ''} onChange={(e) => setPart(c, i, e.target.value || null)}>
                <option value="">Založit bez surovin: {p.name}</option>
                {[...state.recipes].sort(byName).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
  const matched = choices.filter((c) => c.parts.every((p) => p.recipeId));
  const open_ = choices.filter((c) => !matched.includes(c));

  return (
    <Dialog
      wide title="Načíst jídelníček z tabulky" onClose={onClose}
      footer={menu && <><Button onClick={onClose}>Zrušit</Button><Button variant="primary" onClick={save}>Nahradit jídelníček</Button></>}
    >
      <p className="text-sm">
        Vyber soubor .xlsx. V Tabulkách Google ho získáš přes Soubor, Stáhnout, Microsoft Excel. Tabulka potřebuje sloupec s datem a záhlaví Snídaně, Svačina, Oběd, Večeře.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <FileButton accept=".xlsx" variant={menu ? 'secondary' : 'primary'} onFile={open}><FileUp size={16} aria-hidden />{menu ? 'Vybrat jiný soubor' : 'Vybrat tabulku'}</FileButton>
        {!menu && (
          <Button onClick={() => { update(createSeed, { toast: 'Načten tábor 2026' }); onClose(); }}>Načíst tábor 2026</Button>
        )}
      </div>
      {!menu && <p className="mt-2 text-sm text-muted">Tábor 2026 nahradí všechno v aplikaci, včetně receptů a strávníků.</p>}
      {error && <p role="alert" className="mt-3 text-sm font-medium text-danger">{error}</p>}
      {menu && (
        <>
          <p className="mt-4 font-semibold">
            {formatDay(menu.startDate, 0)} až {formatDay(menu.startDate, menu.days.length - 1)}, {plural(menu.days.length, 'den', 'dny', 'dní')}
          </p>
          {hasPeople && (
            <label className="mt-1 flex min-h-10 items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-forest" checked={people} onChange={(e) => setPeople(e.target.checked)} />
              Převzít i počty lidí a intolerance ({plural(menu.diners.length, 'člověk', 'lidé', 'lidí')}). Nahradí dosavadní strávníky.
            </label>
          )}
          {open_.length > 0 && (
            <>
              <h3 className="mt-4 mb-2 font-semibold">Bez receptu ({open_.length})</h3>
              <p className="mb-2 text-sm text-muted">Vyber recept, nebo nech založit prázdný. Bez surovin se jídlo nedostane do nákupu a nehlídají se u něj alergeny.</p>
              {rows(open_)}
            </>
          )}
          {matched.length > 0 && (
            <details className="mt-4">
              <summary className="min-h-10 py-2 font-semibold">Spárované s recepty ({matched.length}), zkontrolovat</summary>
              {rows(matched)}
            </details>
          )}
        </>
      )}
    </Dialog>
  );
}
