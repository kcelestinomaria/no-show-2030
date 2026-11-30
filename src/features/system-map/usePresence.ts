import { useEffect, useState } from 'react';

export interface Presence<T> {
  item: T;
  /** True while the item plays its exit animation, after it has left the list. */
  leaving: boolean;
}

/**
 * Keeps items that have just left `items` on screen for `ms`, so they can animate out.
 * With `ms` set to 0 (reduced motion), items leave at once. Pass a memoised `items`.
 */
export function usePresence<T>(
  items: readonly T[],
  key: (item: T) => string,
  ms: number,
): Presence<T>[] {
  const [prev, setPrev] = useState(items);
  const [leaving, setLeaving] = useState<T[]>([]);

  // Derive the leaving items while rendering, the React-recommended way to respond
  // to a prop change without an extra effect pass.
  if (prev !== items) {
    const now = new Set(items.map(key));
    const gone = ms > 0 ? prev.filter((p) => !now.has(key(p))) : [];
    setPrev(items);
    setLeaving((l) => [
      ...l.filter((x) => !now.has(key(x)) && !gone.some((g) => key(g) === key(x))),
      ...gone,
    ]);
  }

  useEffect(() => {
    if (leaving.length === 0) return;
    const timer = setTimeout(() => setLeaving([]), ms);
    return () => clearTimeout(timer);
  }, [leaving, ms]);

  const now = new Set(items.map(key));
  return [
    ...items.map((item) => ({ item, leaving: false })),
    ...leaving.filter((x) => !now.has(key(x))).map((item) => ({ item, leaving: true })),
  ];
}
