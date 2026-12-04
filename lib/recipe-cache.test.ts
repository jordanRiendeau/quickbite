const store: Record<string, string> = {};

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (k: string) => store[k] ?? null),
    setItem: jest.fn(async (k: string, v: string) => {
      store[k] = v;
    }),
  },
}));

import { cacheRecipes, getCachedRecipe } from '@/lib/recipe-cache';
import type { Recipe } from '@/types/recipe';

const recipe = (id: number): Recipe => ({
  id,
  title: `Recipe ${id}`,
  image: '',
  readyInMinutes: 20,
  difficulty: 'Easy',
  ingredients: ['rice'],
  steps: ['Cook.'],
  ingredientMatchScore: 1,
  usedIngredientCount: 1,
  missedIngredientCount: 0,
});

describe('recipe cache', () => {
  test('returns a cached recipe by id', async () => {
    await cacheRecipes([recipe(1), recipe(2)]);
    expect((await getCachedRecipe(2))?.title).toBe('Recipe 2');
  });

  test('returns null for unknown recipes', async () => {
    expect(await getCachedRecipe(999)).toBeNull();
  });
});
