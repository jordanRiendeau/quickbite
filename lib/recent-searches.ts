import AsyncStorage from '@react-native-async-storage/async-storage';

import type { SearchMode } from '@/types/recipe';

export type RecentSearch = { mode: SearchMode; query: string };

const STORAGE_KEY = 'quickbite_recent_searches_v1';
export const MAX_RECENT_SEARCHES = 6;

/** Put a search at the front of the list, dropping an older copy of it and anything past the limit. */
export function addRecentSearch(list: RecentSearch[], entry: RecentSearch): RecentSearch[] {
  const query = entry.query.trim();
  if (!query) return list;

  const key = `${entry.mode}|${query.toLowerCase()}`;
  const rest = list.filter((item) => `${item.mode}|${item.query.toLowerCase()}` !== key);
  return [{ mode: entry.mode, query }, ...rest].slice(0, MAX_RECENT_SEARCHES);
}

export async function loadRecentSearches(): Promise<RecentSearch[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is RecentSearch =>
          item &&
          typeof item.query === 'string' &&
          (item.mode === 'ingredients' || item.mode === 'recipe'),
      )
      .slice(0, MAX_RECENT_SEARCHES);
  } catch {
    return [];
  }
}

export async function saveRecentSearches(list: RecentSearch[]): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Recent searches are a convenience; losing them is fine.
  }
}
