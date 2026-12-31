import { registerSW } from 'virtual:pwa-register';

let ready = false;
const listeners = new Set<() => void>();

export const applyUpdate = registerSW({
  onNeedRefresh() {
    ready = true;
    listeners.forEach((l) => l());
  },
});

export const updateReady = () => ready;
export const subscribeUpdate = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
