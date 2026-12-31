import { FileUp } from 'lucide-react';
import { useState } from 'react';
import { portionTotals } from '../lib/calc';
import { normalize, plural } from '../lib/format';
import { readDocx } from '../lib/io/docx';
import { applyRecipes, isSmallGroup, parseRecipes, type ParsedRecipe } from '../lib/io/recipes';
import { useStore } from '../store';
import { Button, Dialog, FileButton, NumberField } from './ui';

export function ImportRecipesDialog({ onClose }: { onClose: () => void }) {
  const { state, update } = useStore();
  const [recipes, setRecipes] = useState<ParsedRecipe[] | null>(null);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [portions, setPortions] = useState<number | null>(() => Math.round(portionTotals(state).portions) || null);
  const [small, setSmall] = useState<number | null>(() => Math.round(portionTotals(state).portions / 4) || null);
  const [error, setError] = useState('');
  const known = new Set(state.recipes.map((r) => normalize(r.name)));
  const chosen = recipes?.filter((r) => !skipped.includes(r.name)) ?? [];
  const hasSmall = !!recipes?.some((r) => isSmallGroup(r.name));

  const open = async (file: File) => {
    try {
      setRecipes(parseRecipes(await readDocx(await file.arrayBuffer())));
      setSkipped([]);
      setError('');
    } catch (e) {
      setRecipes(null);
      setError((e as Error).message);
    }
  };
  const save = () => {
    if (!portions || (hasSmall && !small)) return setError('Doplň, na kolik porcí jsou recepty napsané.');
    update((s) => applyRecipes(s, chosen, portions, small ?? portions), {
      toast: `Načteno: ${plural(chosen.length, 'recept', 'recepty', 'receptů')}`,
    });
    onClose();
  };

  return (
    <Dialog
      wide title="Načíst recepty z dokumentu" onClose={onClose}
      footer={recipes && <><Button onClick={onClose}>Zrušit</Button><Button variant="primary" disabled={!chosen.length} onClick={save}>Načíst {plural(chosen.length, 'recept', 'recepty', 'receptů')}</Button></>}
    >
      <p className="text-sm">
        Vyber soubor .docx. V Dokumentech Google ho získáš přes Soubor, Stáhnout, Microsoft Word. Recepty mají být v odrážkách: chod, pod ním recept a pod ním suroviny.
      </p>
      <FileButton className="mt-3" accept=".docx" variant={recipes ? 'secondary' : 'primary'} onFile={open}><FileUp size={16} aria-hidden />{recipes ? 'Vybrat jiný soubor' : 'Vybrat dokument'}</FileButton>
      {error && <p role="alert" className="mt-3 text-sm font-medium text-danger">{error}</p>}
      {recipes && (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label><span className="label">Na kolik porcí jsou recepty</span><NumberField integer value={portions} onChange={setPortions} /></label>
            {hasSmall && <label><span className="label">Recepty „vař. sv.“ jsou na</span><NumberField integer value={small} onChange={setSmall} /></label>}
          </div>
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {recipes.map((r, i) => (
              <li key={i}>
                <label className="flex cursor-pointer items-start gap-3 py-2 text-sm">
                  <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-forest" checked={!skipped.includes(r.name)}
                    onChange={(e) => setSkipped(e.target.checked ? skipped.filter((n) => n !== r.name) : [...skipped, r.name])} />
                  <span>
                    <strong className="font-medium">{r.name}</strong>
                    <span className="text-muted">, {plural(r.items.length, 'surovina', 'suroviny', 'surovin')}{known.has(normalize(r.name)) && ', přepíše stejnojmenný recept'}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </>
      )}
    </Dialog>
  );
}
