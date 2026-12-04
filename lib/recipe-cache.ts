import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Recipe } from '@/types/recipe';

const CACHE_KEY = 'quickbite_recipe_cache_v1';
const MAX_CACHED = 100;

type CacheMap = Record<string, { recipe: Recipe; cachedAt: number }>;

async function readCache(): Promise<CacheMap> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

/** Remember full recipes so they still open when the network is unavailable. */
export async function cacheRecipes(recipes: Recipe[]): Promise<void> {
  if (recipes.length === 0) return;

  try {
    const cache = await readCache();
    const now = Date.now();
    recipes.forEach((recipe) => {
      if (recipe.steps.length > 0 || recipe.ingredients.length > 0) {
        cache[String(recipe.id)] = { recipe, cachedAt: now };
      }
    });

    const entries = Object.entries(cache)
      .sort((a, b) => b[1].cachedAt - a[1].cachedAt)
      .slice(0, MAX_CACHED);

    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Caching is best-effort.
  }
}

export async function getCachedRecipe(id: number): Promise<Recipe | null> {
  const cache = await readCache();
  return cache[String(id)]?.recipe ?? null;
}
