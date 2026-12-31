import { BookOpen, CalendarDays, Download, ShoppingCart, Undo2, Upload, Users, X } from 'lucide-react';
import { useRef, useState, useSyncExternalStore } from 'react';
import { Button, IconButton } from './components/ui';
import { downloadFile } from './lib/export';
import { validateState } from './lib/validate';
import { applyUpdate, subscribeUpdate, updateReady } from './pwa';
import { DinersScreen } from './screens/DinersScreen';
import { PlanScreen } from './screens/PlanScreen';
import { RecipesScreen } from './screens/RecipesScreen';
import { ShoppingScreen } from './screens/ShoppingScreen';
import { useStore } from './store';

const TABS = [
  { id: 'plan', name: 'Jídelníček', icon: CalendarDays, screen: PlanScreen },
  { id: 'diners', name: 'Strávníci', icon: Users, screen: DinersScreen },
  { id: 'recipes', name: 'Recepty', icon: BookOpen, screen: RecipesScreen },
  { id: 'shopping', name: 'Nákup', icon: ShoppingCart, screen: ShoppingScreen },
] as const;

export default function App() {
  const { state, update, undo, canUndo, toast, dismissToast, storageError } = useStore();
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('plan');
  const [importError, setImportError] = useState<string | null>(null);
  const hasUpdate = useSyncExternalStore(subscribeUpdate, updateReady);
  const fileInput = useRef<HTMLInputElement>(null);
  const Screen = TABS.find((t) => t.id === tab)!.screen;

  const importFile = async (file: File) => {
    try {
      const next = validateState(JSON.parse(await file.text()));
      update(() => next, { toast: 'Záloha načtena' });
      setImportError(null);
    } catch (e) {
      setImportError(e instanceof SyntaxError ? 'Soubor není platná záloha.' : (e as Error).message);
    }
  };

  return (
    <div className="min-h-dvh pb-20 md:pb-8 print:pb-0">
      <header className="treeline bg-forest text-white print:hidden">
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-3 py-2.5 sm:px-6 md:pb-7">
          <input
            aria-label="Název tábora"
            className="min-w-0 flex-1 rounded-md bg-transparent px-2 py-1.5 text-lg font-bold hover:bg-white/10 md:max-w-60 md:flex-none"
            value={state.plan.name}
            onChange={(e) => update((s) => ({ ...s, plan: { ...s.plan, name: e.target.value } }))}
          />
          <nav
            aria-label="Hlavní"
            className="fixed inset-x-0 bottom-0 z-20 flex border-t border-line bg-white pb-[env(safe-area-inset-bottom)] text-ink md:static md:flex-1 md:gap-1 md:border-0 md:bg-transparent md:p-0 md:text-white"
          >
            {TABS.map(({ id, name, icon: Icon }) => (
              <button
                key={id} type="button" aria-current={tab === id ? 'page' : undefined}
                onClick={() => { setTab(id); window.scrollTo(0, 0); }}
                className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-xs font-medium md:min-h-10 md:flex-none md:flex-row md:gap-2 md:rounded-md md:px-3 md:text-sm ${
                  tab === id ? 'bg-leaf text-forest md:bg-white' : 'hover:bg-leaf md:hover:bg-white/10'
                }`}
              >
                <Icon size={18} aria-hidden />{name}
              </button>
            ))}
          </nav>
          <IconButton label="Vrátit poslední změnu" disabled={!canUndo} onClick={undo} className="text-white hover:bg-white/10 hover:text-white"><Undo2 size={19} /></IconButton>
          <IconButton
            label="Stáhnout zálohu" className="text-white hover:bg-white/10 hover:text-white"
            onClick={() => downloadFile('jidelnicek-zaloha.json', JSON.stringify(state, null, 2), 'application/json')}
          ><Download size={19} /></IconButton>
          <IconButton label="Načíst zálohu" onClick={() => fileInput.current?.click()} className="text-white hover:bg-white/10 hover:text-white"><Upload size={19} /></IconButton>
          <input
            ref={fileInput} type="file" accept="application/json,.json" hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void importFile(file);
            }}
          />
        </div>
      </header>

      {hasUpdate && (
        <div role="status" className="bg-leaf print:hidden">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm font-medium sm:px-6">
            Je připravená nová verze aplikace. Data zůstanou.
            <Button variant="primary" onClick={() => void applyUpdate(true)}>Aktualizovat</Button>
          </div>
        </div>
      )}

      {(storageError || importError) && (
        <div role="alert" className="bg-danger-soft px-4 py-3 text-sm font-medium text-danger print:hidden">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            <span>{importError ? `Zálohu nejde načíst: ${importError}` : storageError}</span>
            {importError && <IconButton label="Zavřít hlášení" onClick={() => setImportError(null)}><X size={18} /></IconButton>}
          </div>
        </div>
      )}

      <main className="mx-auto max-w-7xl px-3 py-5 sm:px-6 print:max-w-none print:p-0"><Screen /></main>

      <div role="status" className="fixed inset-x-0 bottom-20 z-30 flex justify-center px-3 md:bottom-6 print:hidden">
        {toast && (
          <div className="flex items-center gap-2 rounded-lg bg-ink py-1.5 pr-1.5 pl-4 text-sm text-white shadow-lg">
            {toast}
            <Button className="border-transparent bg-white/15 text-white hover:bg-white/25" onClick={undo}>Vrátit zpět</Button>
            <IconButton label="Skrýt zprávu" className="text-white hover:bg-white/15 hover:text-white" onClick={dismissToast}><X size={16} /></IconButton>
          </div>
        )}
      </div>
    </div>
  );
}
