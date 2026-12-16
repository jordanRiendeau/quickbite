import FontAwesome from '@expo/vector-icons/FontAwesome';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    Pressable,
    SafeAreaView,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';

import { useToast } from '@/components/toast';
import { palette, radius, shadow, spacing } from '@/constants/theme';
import { useQuickBite } from '@/context/quickbite-context';
import { fetchRecipeById } from '@/lib/recipe-api';
import { normalizeIngredientName } from '@/lib/shopping';
import type { Recipe } from '@/types/recipe';

export default function RecipeDetailScreen() {
  const params = useLocalSearchParams<{ id?: string; source?: string }>();
  const {
    addItemsToShoppingList,
    hasRecipeIngredients,
    isRecipeSaved,
    removeShoppingItem,
    removeRecipeIngredients,
    shoppingItems,
    toggleSavedRecipe,
  } = useQuickBite();
  const { showToast } = useToast();
  const id = Number(params.id);
  const source = params.source === 'mealdb' ? 'mealdb' : undefined;

  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [loading, setLoading] = useState(true);
  // Cook mode: steps the cook has tapped as done. Reset whenever a different recipe opens.
  const [doneSteps, setDoneSteps] = useState<Set<number>>(() => new Set());

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setDoneSteps(new Set());

    async function loadRecipe() {
      const response = await fetchRecipeById(id, source);
      if (mounted) {
        setRecipe(response);
        setLoading(false);
      }
    }

    loadRecipe();

    return () => {
      mounted = false;
    };
  }, [id, source]);

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <ActivityIndicator color={palette.tomato} />
        </View>
      </SafeAreaView>
    );
  }

  if (!recipe) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <Text style={styles.notFoundTitle}>Recipe not found</Text>
          <Text style={styles.notFoundText}>It may have been removed, or you may be offline.</Text>
          <Pressable style={styles.primaryButton} onPress={() => router.back()}>
            <Text style={styles.primaryButtonText}>Go Back</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const saved = isRecipeSaved(recipe.id);
  // If every ingredient for this recipe exists in the list, switch to remove-all mode.
  const ingredientsAdded = hasRecipeIngredients(recipe.id, recipe.ingredients);

  const getIngredientShoppingItem = (ingredient: string) => {
    const normalizedIngredient = normalizeIngredientName(ingredient);

    return shoppingItems.find(
      (item) => item.recipeId === recipe.id && normalizeIngredientName(item.name) === normalizedIngredient,
    );
  };

  const toggleStep = (index: number) => {
    setDoneSteps((current) => {
      const next = new Set(current);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  };

  const nutrition = recipe.nutrition;

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <View>
          <Image source={{ uri: recipe.image }} style={styles.image} />
          <Pressable
            style={[styles.roundButton, { left: spacing.md }]}
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Back">
            <FontAwesome name="chevron-left" size={16} color={palette.cocoa} />
          </Pressable>
          <Pressable
            style={[styles.roundButton, { right: spacing.md }]}
            onPress={() => {
              toggleSavedRecipe(recipe);
              showToast(saved ? 'Removed from saved recipes' : 'Saved to your recipes');
            }}
            accessibilityRole="button"
            accessibilityLabel={saved ? 'Unsave recipe' : 'Save recipe'}>
            <FontAwesome
              name={saved ? 'heart' : 'heart-o'}
              size={18}
              color={saved ? palette.tomato : palette.cocoa}
            />
          </Pressable>
        </View>

        <View style={styles.sheet}>
          <Text style={styles.title}>{recipe.title}</Text>

          <View style={styles.chips}>
            <View style={styles.chip}>
              <FontAwesome name="clock-o" size={13} color={palette.cocoa} />
              <Text style={styles.chipText}>{recipe.readyInMinutes} min</Text>
            </View>
            <View style={styles.chip}>
              <Text style={styles.chipText}>{recipe.difficulty}</Text>
            </View>
            {recipe.cuisine ? (
              <View style={styles.chip}>
                <Text style={styles.chipText}>{recipe.cuisine}</Text>
              </View>
            ) : null}
          </View>

          <Pressable
            style={[styles.primaryButton, ingredientsAdded && styles.removeAllButton]}
            onPress={() => {
              if (ingredientsAdded) {
                removeRecipeIngredients(recipe.id, recipe.ingredients);
                showToast('Removed ingredients from your list');
                return;
              }

              // Add the whole ingredient set so the shopping list can be populated quickly.
              addItemsToShoppingList(recipe.ingredients, recipe);
              showToast(`Added ${recipe.ingredients.length} ingredients to your list`);
            }}>
            <FontAwesome
              name={ingredientsAdded ? 'minus-circle' : 'shopping-basket'}
              size={16}
              color={ingredientsAdded ? palette.tomatoDark : '#fff'}
            />
            <Text style={[styles.primaryButtonText, ingredientsAdded && { color: palette.tomatoDark }]}>
              {ingredientsAdded ? 'Remove All Ingredients' : 'Add All Ingredients'}
            </Text>
          </Pressable>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Nutrition per serving</Text>
            {nutrition ? (
              <>
                <View style={styles.tiles}>
                  <NutritionTile label="Calories" value={`${nutrition.calories}`} unit="kcal" />
                  <NutritionTile label="Protein" value={`${nutrition.proteinGrams}`} unit="g" />
                  <NutritionTile label="Fat" value={`${nutrition.fatGrams}`} unit="g" />
                  <NutritionTile label="Carbs" value={`${nutrition.carbsGrams}`} unit="g" />
                </View>
                {nutrition.isEstimated ? (
                  <Text style={styles.hint}>Estimated from the recipe structure, not lab values.</Text>
                ) : null}
              </>
            ) : (
              <Text style={styles.hint}>Nutrition facts are not available for this recipe.</Text>
            )}
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Ingredients</Text>
            {recipe.ingredients.map((ingredient, index) => {
              const shoppingItem = getIngredientShoppingItem(ingredient);
              const isAdded = Boolean(shoppingItem);

              return (
                <View style={styles.ingredientRow} key={`${index}-${ingredient}`}>
                  <Text style={styles.ingredientText}>{ingredient}</Text>
                  <Pressable
                    style={[styles.ingredientButton, isAdded ? styles.ingredientAdded : styles.ingredientAdd]}
                    accessibilityRole="button"
                    accessibilityLabel={isAdded ? `Remove ${ingredient}` : `Add ${ingredient}`}
                    onPress={() => {
                      if (shoppingItem) {
                        removeShoppingItem(shoppingItem.id);
                        return;
                      }

                      addItemsToShoppingList([ingredient], recipe);
                    }}>
                    <FontAwesome
                      name={isAdded ? 'check' : 'plus'}
                      size={13}
                      color={isAdded ? palette.sage : palette.cocoa}
                    />
                    <Text style={[styles.ingredientButtonText, isAdded && { color: palette.sage }]}>
                      {isAdded ? 'Added' : 'Add'}
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </View>

          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Method</Text>
              {recipe.steps.length > 0 ? (
                <Text style={styles.sectionMeta}>
                  {doneSteps.size === recipe.steps.length
                    ? 'All done. Enjoy!'
                    : `${doneSteps.size} of ${recipe.steps.length} done`}
                </Text>
              ) : null}
            </View>
            {recipe.steps.length === 0 ? (
              <Text style={styles.hint}>No steps available for this recipe.</Text>
            ) : (
              <>
                <Text style={styles.hint}>Tap a step when you finish it to keep your place.</Text>
                {recipe.steps.map((step, index) => {
                  const done = doneSteps.has(index);
                  return (
                    <Pressable
                      style={styles.stepRow}
                      key={`${index + 1}-${step.slice(0, 20)}`}
                      onPress={() => toggleStep(index)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: done }}
                      accessibilityLabel={`Step ${index + 1}: ${step}`}>
                      <View style={[styles.stepBadge, done && styles.stepBadgeDone]}>
                        {done ? (
                          <FontAwesome name="check" size={12} color="#fff" />
                        ) : (
                          <Text style={styles.stepBadgeText}>{index + 1}</Text>
                        )}
                      </View>
                      <Text style={[styles.stepText, done && styles.stepTextDone]}>{step}</Text>
                    </Pressable>
                  );
                })}
              </>
            )}
          </View>

          {recipe.sourceUrl ? (
            <Pressable
              style={styles.sourceLink}
              accessibilityRole="link"
              onPress={() => {
                void WebBrowser.openBrowserAsync(recipe.sourceUrl as string);
              }}>
              <FontAwesome name="external-link" size={14} color={palette.tomatoDark} />
              <Text style={styles.sourceLinkText}>View the original recipe</Text>
            </Pressable>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function NutritionTile({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <View style={styles.tile}>
      <Text style={styles.tileValue}>{value}</Text>
      <Text style={styles.tileUnit}>{unit}</Text>
      <Text style={styles.tileLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: palette.cream },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
    gap: spacing.sm,
  },
  notFoundTitle: { color: palette.ink, fontSize: 22, fontWeight: '900' },
  notFoundText: { color: palette.cocoaFaded, fontSize: 14, marginBottom: spacing.sm },
  content: { paddingBottom: 120 },
  image: { width: '100%', height: 280, backgroundColor: '#F6E5D9' },
  roundButton: {
    position: 'absolute',
    top: spacing.md,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.95)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheet: {
    marginTop: -24,
    backgroundColor: palette.cream,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: spacing.md,
    gap: spacing.md,
  },
  title: { color: palette.ink, fontSize: 28, lineHeight: 33, fontWeight: '900' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: palette.sand,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipText: { color: palette.cocoa, fontSize: 13, fontWeight: '700' },
  primaryButton: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: palette.tomato,
    borderRadius: radius.md,
    paddingVertical: 14,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeAllButton: { backgroundColor: palette.tomatoSoft, borderWidth: 1, borderColor: palette.peach },
  primaryButtonText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  card: {
    backgroundColor: palette.card,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: 12,
    ...shadow,
  },
  sectionTitle: { color: palette.ink, fontSize: 18, fontWeight: '900' },
  sectionHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  sectionMeta: { color: palette.sage, fontSize: 13, fontWeight: '800' },
  hint: { color: palette.cocoaFaded, fontSize: 13, fontStyle: 'italic' },
  tiles: { flexDirection: 'row', gap: 8 },
  tile: {
    flex: 1,
    backgroundColor: palette.sand,
    borderRadius: radius.md,
    paddingVertical: 12,
    alignItems: 'center',
  },
  tileValue: { color: palette.ink, fontSize: 20, fontWeight: '900' },
  tileUnit: { color: palette.cocoaFaded, fontSize: 11, fontWeight: '700' },
  tileLabel: { color: palette.cocoa, fontSize: 12, fontWeight: '700', marginTop: 4 },
  ingredientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.line,
  },
  ingredientText: { flex: 1, color: palette.cocoa, fontSize: 14, lineHeight: 20 },
  ingredientButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  ingredientAdd: { backgroundColor: palette.sand },
  ingredientAdded: { backgroundColor: palette.sageSoft },
  ingredientButtonText: { color: palette.cocoa, fontSize: 12, fontWeight: '800' },
  stepRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  stepBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: palette.tomato,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  stepBadgeText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  stepBadgeDone: { backgroundColor: palette.sage },
  stepText: { flex: 1, color: palette.cocoa, fontSize: 14, lineHeight: 21 },
  stepTextDone: { color: palette.cocoaFaded, textDecorationLine: 'line-through' },
  sourceLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: spacing.sm,
  },
  sourceLinkText: { color: palette.tomatoDark, fontSize: 14, fontWeight: '800' },
});
