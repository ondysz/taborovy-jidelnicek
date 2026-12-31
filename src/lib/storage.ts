import type { AppState } from '../types';
import { validateState } from './validate';

const DB = 'taborovy-jidelnicek';
const STORE = 'stav';
const KEY = 'aktualni';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

let connection: Promise<IDBDatabase> | null = null;
const db = () => (connection ??= open());

/** Vrací null, když ještě nic uloženo není. Poškozená data vyhodí chybu. */
export async function loadState(): Promise<AppState | null> {
  const database = await db();
  const raw = await new Promise<unknown>((resolve, reject) => {
    const req = database.transaction(STORE).objectStore(STORE).get(KEY);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return raw === undefined ? null : validateState(raw);
}

export async function saveState(state: AppState): Promise<void> {
  const database = await db();
  await new Promise<void>((resolve, reject) => {
    const tx = database.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(state, KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
