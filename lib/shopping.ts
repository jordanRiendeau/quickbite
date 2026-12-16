import type { ShoppingItem } from '@/types/recipe';

export type ShoppingItemOrigin = {
  recipeId?: number;
  recipeName?: string;
  recipeImage?: string;
  recipeSource?: ShoppingItem['recipeSource'];
};

export function normalizeIngredientName(ingredient: string) {
  return ingredient.trim().toLowerCase();
}

function dedupeKey(name: string, recipeId?: number) {
  return `${recipeId ?? 'manual'}|${normalizeIngredientName(name)}`;
}

let idCounter = 0;

/**
 * Append new items to a shopping list. Duplicates are skipped per recipe (or among manual items),
 * so two recipes that both need "1 onion" each keep their own entry and their own add/remove state.
 */
export function mergeShoppingItems(
  existing: ShoppingItem[],
  names: string[],
  origin: ShoppingItemOrigin = {},
  now: number = Date.now(),
): ShoppingItem[] {
  const seen = new Set(existing.map((item) => dedupeKey(item.name, item.recipeId)));
  const additions: ShoppingItem[] = [];

  names.forEach((raw) => {
    const name = raw.trim();
    const key = dedupeKey(name, origin.recipeId);
    if (!name || seen.has(key)) return;

    seen.add(key);
    idCounter += 1;
    additions.push({
      id: `${now}-${idCounter}-${Math.random().toString(36).slice(2, 8)}`,
      name,
      checked: false,
      createdAt: now,
      ...origin,
    });
  });

  return additions.length > 0 ? [...existing, ...additions] : existing;
}

/** Plain-text version of the list, for sharing or copying into another app. */
export function formatShoppingList(items: ShoppingItem[], title = 'QuickBite shopping list'): string {
  const open = items.filter((item) => !item.checked);
  if (open.length === 0) return `${title}\n(nothing left to buy)`;
  return [title, ...open.map((item) => `- ${item.name}`)].join('\n');
}
