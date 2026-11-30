import { useSyncExternalStore } from 'react';
import { sound } from './sound';

/** Whether sound is on, kept up to date. */
export function useSoundOn(): boolean {
  return useSyncExternalStore(
    sound.subscribe,
    () => sound.on,
    () => false,
  );
}
