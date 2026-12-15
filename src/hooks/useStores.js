// useStores.js: React hooks for SakAi's small on-phone stores.
import { useEffect, useState, useSyncExternalStore } from 'react';
import * as store from '../lib/storage.js';
import * as activity from '../lib/activity.js';
import * as theme from '../lib/theme.js';

/** Settings and saved trips (storage.js). Re-renders whenever they change. */
export function useStore() {
  return useSyncExternalStore(store.subscribe, store.get);
}

/** Past activity, newest first. */
export function useActivity() {
  const [items, setItems] = useState(activity.list);
  useEffect(() => activity.subscribe(() => setItems(activity.list())), []);
  return items;
}

/** The chosen theme ('auto' | 'light' | 'dark') and whether the app is dark right now. */
export function useTheme() {
  const [, force] = useState(0);
  useEffect(() => theme.subscribe(() => force((n) => n + 1)), []);
  return { theme: theme.getTheme(), dark: theme.isDark() };
}
