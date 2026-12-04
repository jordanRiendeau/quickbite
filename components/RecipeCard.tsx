import FontAwesome from '@expo/vector-icons/FontAwesome';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { palette, radius, shadow, spacing } from '@/constants/theme';
import type { Recipe } from '@/types/recipe';

const difficultyColor = { Easy: palette.sage, Medium: '#C98512', Hard: palette.tomatoDark } as const;

export function RecipeCard({
  recipe,
  onOpen,
  onToggleIngredients,
  ingredientsAdded,
  onToggleSave,
  isSaved = false,
  showMatch = true,
}: {
  recipe: Recipe;
  onOpen: () => void;
  onToggleIngredients: () => void;
  ingredientsAdded: boolean;
  onToggleSave: () => void;
  isSaved?: boolean;
  showMatch?: boolean;
}) {
  const previewIngredients = recipe.ingredients.slice(0, 5).join(', ');
  const matchPct = Math.round(recipe.ingredientMatchScore * 100);

  return (
    <View style={styles.card}>
      <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={`Open ${recipe.title}`}>
        <Image source={{ uri: recipe.image }} style={styles.image} resizeMode="cover" />
        <View style={styles.timeBadge}>
          <FontAwesome name="clock-o" size={13} color="#fff" />
          <Text style={styles.timeBadgeText}>{recipe.readyInMinutes} min</Text>
        </View>
      </Pressable>

      <Pressable
        style={styles.heart}
        onPress={onToggleSave}
        accessibilityRole="button"
        accessibilityLabel={isSaved ? 'Remove from saved recipes' : 'Save recipe'}>
        <FontAwesome
          name={isSaved ? 'heart' : 'heart-o'}
          size={18}
          color={isSaved ? palette.tomato : palette.cocoa}
        />
      </Pressable>

      <View style={styles.body}>
        <Text style={styles.title} numberOfLines={2}>
          {recipe.title}
        </Text>

        <View style={styles.chips}>
          <View style={[styles.chip, { backgroundColor: palette.sand }]}>
            <View style={[styles.dot, { backgroundColor: difficultyColor[recipe.difficulty] }]} />
            <Text style={styles.chipText}>{recipe.difficulty}</Text>
          </View>
          {recipe.cuisine ? (
            <View style={[styles.chip, { backgroundColor: palette.sand }]}>
              <Text style={styles.chipText}>{recipe.cuisine}</Text>
            </View>
          ) : null}
          {showMatch ? (
            <View style={[styles.chip, { backgroundColor: palette.sageSoft }]}>
              <Text style={[styles.chipText, { color: palette.sage }]}>{matchPct}% match</Text>
            </View>
          ) : null}
        </View>

        {previewIngredients ? (
          <Text style={styles.bodyText} numberOfLines={2}>
            {previewIngredients}
          </Text>
        ) : null}

        <View style={styles.actionsRow}>
          <Pressable style={[styles.button, styles.primaryButton]} onPress={onOpen}>
            <Text style={styles.primaryText}>View Recipe</Text>
          </Pressable>
          <Pressable
            style={[styles.button, ingredientsAdded ? styles.removeButton : styles.secondaryButton]}
            onPress={onToggleIngredients}>
            <FontAwesome
              name={ingredientsAdded ? 'minus-circle' : 'plus-circle'}
              size={14}
              color={ingredientsAdded ? palette.tomatoDark : palette.cocoa}
            />
            <Text style={ingredientsAdded ? styles.removeText : styles.secondaryText}>
              {ingredientsAdded ? 'Remove All' : 'Add All'}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: palette.card,
    borderRadius: radius.lg,
    overflow: 'hidden',
    ...shadow,
  },
  image: { width: '100%', height: 170, backgroundColor: '#F7E5D9' },
  timeBadge: {
    position: 'absolute',
    left: 12,
    bottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(43,27,21,0.72)',
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  timeBadgeText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  heart: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.94)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { padding: spacing.md, gap: 10 },
  title: { color: palette.ink, fontSize: 18, fontWeight: '800', lineHeight: 23 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  chipText: { color: palette.cocoa, fontSize: 12, fontWeight: '700' },
  bodyText: { color: palette.cocoaFaded, fontSize: 13, lineHeight: 18 },
  actionsRow: { flexDirection: 'row', gap: 10, marginTop: 2 },
  button: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    borderRadius: radius.md,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButton: { backgroundColor: palette.tomato },
  secondaryButton: { backgroundColor: palette.sand, borderWidth: 1, borderColor: palette.apricot },
  removeButton: { backgroundColor: palette.tomatoSoft, borderWidth: 1, borderColor: palette.peach },
  primaryText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  secondaryText: { color: palette.cocoa, fontWeight: '800', fontSize: 14 },
  removeText: { color: palette.tomatoDark, fontWeight: '800', fontSize: 14 },
});
