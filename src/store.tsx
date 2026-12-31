import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createSeed } from './data/seed';
import { makeCtx, type Ctx } from './lib/calc';
import { loadState, saveState } from './lib/storage';
import type { AppState } from './types';

const HISTORY = 50;

interface UpdateOptions {
  /** Zpráva s tlačítkem Vrátit zpět. */
  toast?: string;
  /** false = změna se nedá vrátit (odškrtávání nákupu). */
  history?: boolean;
}

interface Store {
  state: AppState;
  ctx: Ctx;
  update: (fn: (s: AppState) => AppState, options?: UpdateOptions) => void;
  undo: () => void;
  canUndo: boolean;
  toast: string | null;
  dismissToast: () => void;
  storageError: string | null;
}

const StoreContext = createContext<Store | null>(null);

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error('Chybí StoreProvider');
  return store;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [timeline, setTimeline] = useState<{ present: AppState; past: AppState[] } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [storageError, setStorageError] = useState<string | null>(null);
  /** Dokud uložená data neumíme přečíst, nesmíme je přepsat ukázkovými. */
  const canSave = useRef(true);

  useEffect(() => {
    let active = true;
    loadState()
      .catch((e: Error) => {
        canSave.current = false;
        setStorageError(`Uložená data se nepodařilo načíst (${e.message}). Vidíš ukázková data a změny se neukládají.`);
        return null;
      })
      .then((saved) => active && setTimeline({ present: saved ?? createSeed(), past: [] }));
    navigator.storage?.persist?.().catch(() => {});
    return () => { active = false; };
  }, []);

  const present = timeline?.present;
  useEffect(() => {
    if (!present || !canSave.current) return;
    saveState(present).then(
      () => setStorageError(null),
      () => setStorageError('Změny se nedaří uložit do zařízení. Stáhni si zálohu, než aplikaci zavřeš.'),
    );
  }, [present]);

  const update = useCallback<Store['update']>((fn, { toast: message, history = true } = {}) => {
    setTimeline((t) => {
      if (!t) return t;
      const next = fn(t.present);
      if (next === t.present) return t;
      return { present: next, past: history ? [...t.past, t.present].slice(-HISTORY) : t.past };
    });
    if (history) setToast(message ?? null);
  }, []);

  const undo = useCallback(() => {
    setTimeline((t) => {
      const previous = t?.past.at(-1);
      if (!t || !previous) return t;
      // Odškrtnutý nákup zůstává, vrací se jen plán, recepty a strávníci.
      const shopping = { ...previous.shopping, checked: t.present.shopping.checked, extras: t.present.shopping.extras };
      return { present: { ...previous, shopping }, past: t.past.slice(0, -1) };
    });
    setToast(null);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 8000);
    return () => clearTimeout(id);
  }, [toast, present]);

  const ctx = useMemo(() => (present ? makeCtx(present) : null), [present]);
  if (!timeline || !ctx) return <p className="p-8 text-muted">Načítám jídelníček…</p>;

  return (
    <StoreContext.Provider
      value={{
        state: timeline.present, ctx, update, undo, canUndo: timeline.past.length > 0,
        toast, dismissToast: () => setToast(null), storageError,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}
