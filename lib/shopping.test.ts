import { formatShoppingList, mergeShoppingItems } from '@/lib/shopping';
import type { ShoppingItem } from '@/types/recipe';

const item = (name: string, recipeId?: number, checked = false): ShoppingItem => ({
  id: `${recipeId}-${name}`,
  name,
  checked,
  createdAt: 0,
  recipeId,
});

describe('mergeShoppingItems', () => {
  test('keeps the same ingredient for two different recipes', () => {
    const merged = mergeShoppingItems([item('1 onion', 1)], ['1 onion', '2 eggs'], { recipeId: 2 });
    expect(merged.map((i) => [i.recipeId, i.name])).toEqual([
      [1, '1 onion'],
      [2, '1 onion'],
      [2, '2 eggs'],
    ]);
  });

  test('skips duplicates within the same recipe, case-insensitively, and within one batch', () => {
    const merged = mergeShoppingItems([item('Milk')], ['milk ', 'bread', 'Bread']);
    expect(merged.map((i) => i.name)).toEqual(['Milk', 'bread']);
  });

  test('returns the same array when nothing is added', () => {
    const existing = [item('milk')];
    expect(mergeShoppingItems(existing, ['  ', 'MILK'])).toBe(existing);
  });

  test('gives every new item a unique id', () => {
    const merged = mergeShoppingItems([], ['a', 'b', 'c'], {}, 123);
    expect(new Set(merged.map((i) => i.id)).size).toBe(3);
  });
});

describe('formatShoppingList', () => {
  test('lists only unchecked items', () => {
    expect(formatShoppingList([item('milk'), item('eggs', undefined, true), item('bread')])).toBe(
      'QuickBite shopping list\n- milk\n- bread',
    );
  });

  test('says when everything is bought', () => {
    expect(formatShoppingList([item('milk', undefined, true)])).toContain('nothing left to buy');
  });
});
