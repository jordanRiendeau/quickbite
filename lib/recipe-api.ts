import { errorLogger } from '@/lib/error-logger';
import { splitInstructions } from '@/lib/instructions';
import { computeDifficulty, pickCorrectedQuery } from '@/lib/ranking';
import { cacheRecipes, getCachedRecipe } from '@/lib/recipe-cache';
import { retryWithBackoff } from '@/lib/retry';
import {
  validateMealDBResponse,
  validateSpoonacularRecipe,
  validateSpoonacularResponse,
} from '@/lib/validation';
import type { NutritionFacts, Recipe, RecipeSearchPage, RecipeSource } from '@/types/recipe';

const SPOONACULAR_BASE = 'https://api.spoonacular.com/recipes';
const MEALDB_BASE = 'https://www.themealdb.com/api/json/v1/1';
const PAGE_SIZE = 10;

function paginate(recipes: Recipe[], page: number): RecipeSearchPage {
  const start = page * PAGE_SIZE;
  const end = start + PAGE_SIZE;
  return {
    recipes: recipes.slice(start, end),
    hasMore: end < recipes.length,
  };
}

// Production: set EXPO_PUBLIC_USE_SPOONACULAR_PROXY=true (and EXPO_PUBLIC_API_BASE_URL on native)
// so requests go through /api/spoonacular and the key stays server-side.
// Local dev only: EXPO_PUBLIC_SPOONACULAR_API_KEY still works but is exposed to the client.
function useProxy(): boolean {
  return process.env.EXPO_PUBLIC_USE_SPOONACULAR_PROXY === 'true';
}

function getApiKey(): string | undefined {
  if (useProxy()) {
    return 'proxy';
  }
  return process.env.EXPO_PUBLIC_SPOONACULAR_API_KEY?.trim();
}

function parseIngredients(input: string): string[] {
  return input
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function estimateReadyInMinutes(ingredientCount: number, stepCount: number): number {
  const safeIngredients = Math.max(ingredientCount, 1);
  const safeSteps = Math.max(stepCount, 1);
  const estimate = 8 + safeIngredients * 2 + safeSteps * 6;

  return Math.min(Math.max(estimate, 15), 90);
}

function estimateNutrition(ingredientCount: number, stepCount: number): NutritionFacts {
  const safeIngredients = Math.max(ingredientCount, 1);
  const safeSteps = Math.max(stepCount, 1);

  const calories = Math.round(220 + safeIngredients * 45 + safeSteps * 12);
  const proteinGrams = Math.round(10 + safeIngredients * 1.8);
  const fatGrams = Math.round(8 + safeIngredients * 1.2);
  const carbsGrams = Math.round(18 + safeIngredients * 3.2);

  return {
    calories,
    proteinGrams,
    fatGrams,
    carbsGrams,
    isEstimated: true,
  };
}

function getNutrientValue(nutrients: any[], targetName: string): number | null {
  const nutrient = nutrients.find(
    (item) => typeof item?.name === 'string' && item.name.toLowerCase() === targetName.toLowerCase(),
  );

  if (!nutrient || typeof nutrient.amount !== 'number') {
    return null;
  }

  return Math.round(nutrient.amount);
}

function mapSpoonacularNutrition(payload: any): NutritionFacts | undefined {
  const nutrients = Array.isArray(payload?.nutrition?.nutrients) ? payload.nutrition.nutrients : [];

  if (nutrients.length === 0) {
    return undefined;
  }

  const calories = getNutrientValue(nutrients, 'Calories');
  const proteinGrams = getNutrientValue(nutrients, 'Protein');
  const fatGrams = getNutrientValue(nutrients, 'Fat');
  const carbsGrams = getNutrientValue(nutrients, 'Carbohydrates');

  if (calories === null || proteinGrams === null || fatGrams === null || carbsGrams === null) {
    return undefined;
  }

  return {
    calories,
    proteinGrams,
    fatGrams,
    carbsGrams,
  };
}

/**
 * Map Spoonacular API response to Recipe format
 */
function mapSpoonacularRecipe(payload: any): Recipe {
  const ingredients = Array.isArray(payload.extendedIngredients)
    ? payload.extendedIngredients.map((item: any) => item.original || item.name).filter(Boolean)
    : [];

  const steps =
    payload.analyzedInstructions?.[0]?.steps?.map((item: any) => item.step).filter(Boolean) ?? [];

  const usedCount = payload.usedIngredientCount ?? ingredients.length;
  const missedCount = payload.missedIngredientCount ?? 0;
  const denominator = Math.max(usedCount + missedCount, 1);

  return {
    id: payload.id,
    title: payload.title,
    image: payload.image,
    readyInMinutes: payload.readyInMinutes ?? 0,
    difficulty: computeDifficulty(payload.readyInMinutes ?? 0),
    cuisine: Array.isArray(payload.cuisines) && payload.cuisines.length > 0 ? payload.cuisines[0] : undefined,
    nutrition: mapSpoonacularNutrition(payload),
    ingredients,
    steps,
    sourceUrl: payload.sourceUrl,
    ingredientMatchScore: usedCount / denominator,
    usedIngredientCount: usedCount,
    missedIngredientCount: missedCount,
    source: 'spoonacular',
  };
}

/**
 * Map TheMealDB meal to Recipe format
 * TheMealDB uses idMeal as ID, strMeal as title, strMealThumb as image
 */
function mapMealToRecipe(meal: any): Recipe {
  // Extract ingredients and measurements from meal object
  const ingredients: string[] = [];
  for (let i = 1; i <= 20; i++) {
    const ingredient = meal[`strIngredient${i}`];
    const measure = meal[`strMeasure${i}`];
    if (ingredient && ingredient.trim()) {
      ingredients.push(measure ? `${measure} ${ingredient}` : ingredient);
    }
  }

  const steps = splitInstructions(meal.strInstructions);

  const readyInMinutes = estimateReadyInMinutes(ingredients.length, steps.length);

  return {
    id: parseInt(meal.idMeal, 10),
    title: meal.strMeal,
    image: meal.strMealThumb,
    readyInMinutes,
    difficulty: computeDifficulty(readyInMinutes),
    cuisine: typeof meal.strArea === 'string' && meal.strArea.trim() ? meal.strArea.trim() : undefined,
    nutrition: estimateNutrition(ingredients.length, steps.length),
    ingredients,
    steps,
    sourceUrl: meal.strSource || undefined,
    ingredientMatchScore: 1,
    usedIngredientCount: ingredients.length,
    missedIngredientCount: 0,
    source: 'mealdb',
  };
}

type Validator = (data: unknown) => unknown;
type SearchParams = Record<string, string | number | boolean>;

async function fetchSpoonacularJson(path: string, searchParams: SearchParams, validate?: Validator) {
  const key = getApiKey();

  if (!key) {
    throw new Error('MISSING_API_KEY');
  }

  const params = new URLSearchParams();
  Object.entries(searchParams).forEach(([k, v]) => {
    params.set(k, String(v));
  });

  let url: string;
  if (useProxy()) {
    params.set('path', path);
    const base = (process.env.EXPO_PUBLIC_API_BASE_URL ?? '').replace(/\/$/, '');
    url = `${base}/api/spoonacular?${params.toString()}`;
  } else {
    params.set('apiKey', key);
    url = `${SPOONACULAR_BASE}${path}?${params.toString()}`;
  }

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`SPOONACULAR_${response.status}`);
  }

  const data = await response.json();

  // Each endpoint has its own shape, so validation is per call. Invalid data is logged and still
  // returned; the mappers handle missing fields gracefully.
  if (validate) {
    try {
      validate(data);
    } catch (validationError) {
      errorLogger.captureValidationError('spoonacular', validationError as Error, data);
    }
  }

  return data;
}

async function fetchWithRetry(path: string, searchParams: SearchParams, validate?: Validator) {
  return retryWithBackoff(() => fetchSpoonacularJson(path, searchParams, validate), {
    maxAttempts: 3,
    baseDelay: 500,
    maxDelay: 5000,
    onRetry: (attempt: number, error: Error) => {
      console.warn(`[Spoonacular Retry] Attempt ${attempt} failed:`, error.message);
    },
  });
}

/**
 * Fetch the list of meals containing one ingredient (TheMealDB filter endpoint).
 */
async function fetchMealDBIdsByIngredient(ingredient: string): Promise<{ id: string; title: string; image: string }[]> {
  const response = await fetch(
    `${MEALDB_BASE}/filter.php?i=${encodeURIComponent(ingredient.trim().replace(/\s+/g, '_'))}`,
  );
  if (!response.ok) throw new Error(`MEALDB_${response.status}`);

  const data = await response.json();

  try {
    validateMealDBResponse(data);
  } catch (validationError) {
    errorLogger.captureValidationError('mealdb', validationError as Error, data);
  }

  const meals = Array.isArray(data.meals) ? data.meals : [];
  return meals.map((meal: any) => ({ id: meal.idMeal, title: meal.strMeal, image: meal.strMealThumb }));
}

/**
 * Search TheMealDB by ingredients (free fallback).
 * The free API only filters by one ingredient at a time, so we query each ingredient,
 * then rank meals by how many of the requested ingredients they contain. Details are only
 * fetched for the page being shown, not for every match.
 */
async function searchMealDBByIngredient(ingredients: string[], page: number): Promise<RecipeSearchPage> {
  try {
    const lists = await Promise.all(ingredients.map(fetchMealDBIdsByIngredient));

    const counts = new Map<string, { count: number; title: string; image: string }>();
    lists.forEach((list) => {
      list.forEach((meal) => {
        const entry = counts.get(meal.id);
        if (entry) {
          entry.count += 1;
        } else {
          counts.set(meal.id, { count: 1, title: meal.title, image: meal.image });
        }
      });
    });

    const total = ingredients.length;
    const ranked = Array.from(counts.entries()).sort((a, b) => b[1].count - a[1].count);

    const start = page * PAGE_SIZE;
    const slice = ranked.slice(start, start + PAGE_SIZE);

    const recipes = await Promise.all(
      slice.map(async ([id, info]) => {
        const matchScore = info.count / total;
        const details = await fetchMealDBById(parseInt(id, 10));

        if (details) {
          return {
            ...details,
            ingredientMatchScore: matchScore,
            usedIngredientCount: info.count,
            missedIngredientCount: Math.max(details.ingredients.length - info.count, 0),
          };
        }

        return {
          id: parseInt(id, 10),
          title: info.title,
          image: info.image,
          readyInMinutes: 30,
          difficulty: 'Medium',
          cuisine: undefined,
          nutrition: estimateNutrition(1, 1),
          ingredients: [],
          steps: [],
          ingredientMatchScore: matchScore,
          usedIngredientCount: info.count,
          missedIngredientCount: 0,
          source: 'mealdb',
        } as Recipe;
      }),
    );

    return { recipes, hasMore: start + PAGE_SIZE < ranked.length };
  } catch (error) {
    errorLogger.captureAPIError('mealdb', error as Error, 1);
    // Surface the failure so the UI can show an error state instead of "no results".
    throw error;
  }
}

/**
 * Search TheMealDB by recipe name (free fallback)
 */
async function searchMealDBByName(query: string, page: number): Promise<RecipeSearchPage> {
  try {
    const response = await fetch(`${MEALDB_BASE}/search.php?s=${encodeURIComponent(query)}`);
    if (!response.ok) throw new Error(`MEALDB_${response.status}`);

    const data = await response.json();

    // Validate response structure
    try {
      validateMealDBResponse(data);
    } catch (validationError) {
      errorLogger.captureValidationError('mealdb', validationError as Error, data);
      // Continue anyway
    }

    const meals = Array.isArray(data.meals) ? data.meals : [];

    const recipes = meals.map(mapMealToRecipe);
    return paginate(recipes, page);
  } catch (error) {
    errorLogger.captureAPIError('mealdb', error as Error, 1);
    // Surface the failure so the UI can show an error state instead of "no results".
    throw error;
  }
}

/**
 * Fetch full meal details from TheMealDB
 */
async function fetchMealDBById(id: number): Promise<Recipe | null> {
  try {
    const response = await fetch(`${MEALDB_BASE}/lookup.php?i=${id}`);
    if (!response.ok) throw new Error(`MEALDB_${response.status}`);

    const data = await response.json();

    // Validate response structure
    try {
      validateMealDBResponse(data);
    } catch (validationError) {
      errorLogger.captureValidationError('mealdb', validationError as Error, data);
      // Continue anyway
    }

    const meals = Array.isArray(data.meals) ? data.meals : [];

    if (meals.length === 0) return null;
    return mapMealToRecipe(meals[0]);
  } catch (error) {
    errorLogger.captureAPIError('mealdb', error as Error, 1);
    return null;
  }
}

async function searchByIngredientsUncached(
  rawIngredients: string,
  page: number,
): Promise<RecipeSearchPage> {
  const key = getApiKey();

  // No API key: use TheMealDB (100% free, no rate limits)
  if (!key) {
    const ingredients = parseIngredients(rawIngredients);
    if (ingredients.length === 0) {
      return { recipes: [], hasMore: false };
    }

    return searchMealDBByIngredient(ingredients, page);
  }

  const ingredients = parseIngredients(rawIngredients);

  if (ingredients.length === 0) {
    return { recipes: [], hasMore: false };
  }

  try {
    const searchResponse = await fetchWithRetry('/complexSearch', {
      includeIngredients: ingredients.join(','),
      number: PAGE_SIZE,
      offset: page * PAGE_SIZE,
      ignorePantry: true,
      addRecipeInformation: true,
      addRecipeNutrition: true,
      fillIngredients: true,
      sort: 'max-used-ingredients',
      sortDirection: 'desc',
    }, validateSpoonacularResponse);

    const rows = Array.isArray(searchResponse.results) ? searchResponse.results : [];
    const totalResults =
      typeof searchResponse.totalResults === 'number' ? searchResponse.totalResults : undefined;

    if (rows.length === 0) {
      return { recipes: [], hasMore: false };
    }

    const recipes = rows
      .map((item: any) => {
        if (!item) {
          return null;
        }

        return mapSpoonacularRecipe({
          ...item,
          usedIngredientCount: item.usedIngredientCount,
          missedIngredientCount: item.missedIngredientCount,
        });
      })
      .filter(Boolean) as Recipe[];

    // complexSearch already applies offset/number, so do not paginate again.
    return {
      recipes,
      hasMore:
        typeof totalResults === 'number'
          ? page * PAGE_SIZE + recipes.length < totalResults
          : rows.length === PAGE_SIZE,
    };
  } catch (error) {
    errorLogger.captureAPIError('spoonacular', error as Error, 3);
    console.warn('[Spoonacular] Ingredient search failed, falling back to TheMealDB:', error);
    // Fallback to TheMealDB
    return searchMealDBByIngredient(ingredients, page);
  }
}

async function searchByRecipeQueryUncached(rawQuery: string, page: number): Promise<RecipeSearchPage> {
  const key = getApiKey();

  // No API key: use TheMealDB (100% free, no rate limits)
  if (!key) {
    const query = rawQuery.trim();
    if (!query) {
      return { recipes: [], hasMore: false };
    }

    return searchMealDBByName(query, page);
  }

  const query = rawQuery.trim();
  if (!query) {
    return { recipes: [], hasMore: false };
  }

  try {
    const suggestionsResponse = await fetchWithRetry('/autocomplete', {
      query,
      number: 5,
    });

    const suggestions = (Array.isArray(suggestionsResponse) ? suggestionsResponse : [])
      .map((row: any) => row.title)
      .filter(Boolean);

    const correctedQuery = pickCorrectedQuery(query, suggestions);
    const finalQuery = correctedQuery ?? query;

    const searchResponse = await fetchWithRetry('/complexSearch', {
      query: finalQuery,
      number: PAGE_SIZE,
      offset: page * PAGE_SIZE,
      addRecipeInformation: true,
      addRecipeNutrition: true,
      fillIngredients: true,
      sortDirection: 'desc',
    }, validateSpoonacularResponse);

    const rows = Array.isArray(searchResponse.results) ? searchResponse.results : [];
    const totalResults =
      typeof searchResponse.totalResults === 'number' ? searchResponse.totalResults : undefined;
    const recipes = rows.map(mapSpoonacularRecipe);

    // complexSearch already applies offset/number, so do not paginate again.
    return {
      recipes,
      hasMore:
        typeof totalResults === 'number'
          ? page * PAGE_SIZE + recipes.length < totalResults
          : rows.length === PAGE_SIZE,
      correctedQuery,
    };
  } catch (error) {
    errorLogger.captureAPIError('spoonacular', error as Error, 3);
    console.warn('[Spoonacular] Recipe search failed, falling back to TheMealDB:', error);
    // Fallback to TheMealDB
    return searchMealDBByName(query, page);
  }
}

async function fetchRecipeByIdUncached(id: number, source?: RecipeSource): Promise<Recipe | null> {
  const key = getApiKey();

  // No API key, or the recipe is known to come from TheMealDB (for example a search that fell back
  // to it): ids are not shared between the two APIs, so asking Spoonacular would open the wrong dish.
  if (!key || source === 'mealdb') {
    return fetchMealDBById(id);
  }

  try {
    const payload = await fetchWithRetry(
      `/${id}/information`,
      { includeNutrition: true },
      validateSpoonacularRecipe,
    );
    return mapSpoonacularRecipe(payload);
  } catch (error) {
    errorLogger.captureAPIError('spoonacular', error as Error, 3);
    console.warn('[Spoonacular] Recipe fetch failed, falling back to TheMealDB:', error);
    // Fallback to TheMealDB
    return fetchMealDBById(id);
  }
}

export async function searchByIngredients(rawIngredients: string, page: number): Promise<RecipeSearchPage> {
  const result = await searchByIngredientsUncached(rawIngredients, page);
  void cacheRecipes(result.recipes);
  return result;
}

export async function searchByRecipeQuery(rawQuery: string, page: number): Promise<RecipeSearchPage> {
  const result = await searchByRecipeQueryUncached(rawQuery, page);
  void cacheRecipes(result.recipes);
  return result;
}

/**
 * Fetch a recipe; falls back to the offline cache when the network fails.
 * Pass the recipe's source when known so the id is looked up in the right API.
 */
export async function fetchRecipeById(id: number, source?: RecipeSource): Promise<Recipe | null> {
  if (!Number.isFinite(id)) return null;

  let recipe: Recipe | null = null;
  try {
    recipe = await fetchRecipeByIdUncached(id, source);
  } catch {
    recipe = null;
  }

  if (recipe) {
    void cacheRecipes([recipe]);
    return recipe;
  }

  return getCachedRecipe(id);
}

/** A random recipe for "Surprise me". Uses TheMealDB, which is free and needs no key. */
export async function fetchRandomRecipe(): Promise<Recipe | null> {
  try {
    const response = await fetch(`${MEALDB_BASE}/random.php`);
    if (!response.ok) throw new Error(`MEALDB_${response.status}`);
    const data = await response.json();
    const meal = Array.isArray(data?.meals) ? data.meals[0] : null;
    if (!meal) return null;

    const recipe = mapMealToRecipe(meal);
    void cacheRecipes([recipe]);
    return recipe;
  } catch (error) {
    errorLogger.captureAPIError('mealdb', error as Error, 1);
    return null;
  }
}

export const __testables = {
  mapSpoonacularRecipe,
  mapMealToRecipe,
};
