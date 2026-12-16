import type { Href } from 'expo-router';

import type { RecipeSource } from '@/types/recipe';

/**
 * Link to a recipe's detail screen. TheMealDB recipes carry their source so the detail screen
 * looks the id up in the right API even when a Spoonacular key is configured.
 */
export function recipeHref(id: number, source?: RecipeSource): Href {
  return (source === 'mealdb' ? `/recipe/${id}?source=mealdb` : `/recipe/${id}`) as Href;
}
