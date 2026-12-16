import FontAwesome from '@expo/vector-icons/FontAwesome';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    SafeAreaView,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';

import { useToast } from '@/components/toast';
import { palette, radius, shadow, spacing } from '@/constants/theme';
import {
    addRecentSearch,
    loadRecentSearches,
    saveRecentSearches,
    type RecentSearch,
} from '@/lib/recent-searches';
import { fetchRandomRecipe } from '@/lib/recipe-api';
import { recipeHref } from '@/lib/routes';
import type { SearchMode } from '@/types/recipe';

const MAX_QUERY_LENGTH = 200;

// Everyday staples most kitchens have; tapping one adds it to (or removes it from) the search.
const PANTRY_STAPLES = ['chicken', 'eggs', 'rice', 'pasta', 'beef', 'potato', 'tomato', 'cheese', 'onion', 'garlic'];

const MODE_COPY: Record<SearchMode, { label: string; placeholder: string; help: string }> = {
  ingredients: {
    label: 'What do you have?',
    placeholder: 'chicken, rice, garlic',
    help: 'Separate ingredients with commas. Recipes that use more of them come first.',
  },
  recipe: {
    label: 'What do you feel like?',
    placeholder: 'chicken parm, pasta alfredo',
    help: 'Small typos are fine. We match close spellings.',
  },
};

function splitQuery(query: string) {
  return query
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
}

export default function HomeScreen() {
  const { showToast } = useToast();
  const [mode, setMode] = useState<SearchMode>('ingredients');
  const [query, setQuery] = useState('');
  const [recent, setRecent] = useState<RecentSearch[]>([]);
  const [surpriseLoading, setSurpriseLoading] = useState(false);

  useEffect(() => {
    let mounted = true;
    loadRecentSearches().then((list) => {
      if (mounted) setRecent(list);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const copy = MODE_COPY[mode];
  const trimmed = query.trim();
  const tooLong = trimmed.length > MAX_QUERY_LENGTH;
  const canSearch = trimmed.length > 0 && !tooLong;
  const selectedStaples = new Set(splitQuery(query).map((part) => part.toLowerCase()));

  const runSearch = (searchMode: SearchMode, text: string) => {
    const q = text.trim();
    if (!q || q.length > MAX_QUERY_LENGTH) {
      return;
    }

    const nextRecent = addRecentSearch(recent, { mode: searchMode, query: q });
    setRecent(nextRecent);
    void saveRecentSearches(nextRecent);

    router.push({ pathname: '/results', params: { mode: searchMode, q } });
  };

  const toggleStaple = (staple: string) => {
    const parts = splitQuery(query);
    const exists = parts.some((part) => part.toLowerCase() === staple);
    const next = exists ? parts.filter((part) => part.toLowerCase() !== staple) : [...parts, staple];
    setQuery(next.join(', '));
  };

  const surpriseMe = async () => {
    if (surpriseLoading) return;
    setSurpriseLoading(true);
    const recipe = await fetchRandomRecipe();
    setSurpriseLoading(false);

    if (!recipe) {
      showToast('No recipe came back. Check your connection and try again.');
      return;
    }
    router.push(recipeHref(recipe.id, recipe.source));
  };

  const clearRecent = () => {
    setRecent([]);
    void saveRecentSearches([]);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.brand}>QuickBite</Text>
          <Text style={styles.title} accessibilityRole="header">
            What&apos;s for dinner?
          </Text>
          <Text style={styles.subtitle}>
            Start with what is already in your kitchen, or look up a dish by name.
          </Text>

          <View style={styles.card}>
            <View style={styles.segment} accessibilityRole="tablist">
              <SegmentButton
                label="By ingredients"
                active={mode === 'ingredients'}
                onPress={() => setMode('ingredients')}
              />
              <SegmentButton label="By dish name" active={mode === 'recipe'} onPress={() => setMode('recipe')} />
            </View>

            <Text style={styles.inputLabel}>{copy.label}</Text>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={copy.placeholder}
              placeholderTextColor={palette.cocoaFaded}
              style={[styles.input, tooLong && styles.inputError]}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              onSubmitEditing={() => runSearch(mode, query)}
              accessibilityLabel={copy.label}
            />
            <Text style={[styles.help, tooLong && styles.helpError]}>
              {tooLong ? `Keep it under ${MAX_QUERY_LENGTH} characters.` : copy.help}
            </Text>

            {mode === 'ingredients' ? (
              <View style={styles.staples}>
                {PANTRY_STAPLES.map((staple) => {
                  const active = selectedStaples.has(staple);
                  return (
                    <Pressable
                      key={staple}
                      style={[styles.staple, active && styles.stapleActive]}
                      onPress={() => toggleStaple(staple)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: active }}>
                      {active ? <FontAwesome name="check" size={11} color="#fff" /> : null}
                      <Text style={[styles.stapleText, active && styles.stapleTextActive]}>{staple}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            <Pressable
              style={[styles.searchButton, !canSearch && styles.searchButtonDisabled]}
              onPress={() => runSearch(mode, query)}
              disabled={!canSearch}
              accessibilityRole="button"
              accessibilityState={{ disabled: !canSearch }}>
              <FontAwesome name="search" size={15} color="#fff" />
              <Text style={styles.searchButtonText}>Find recipes</Text>
            </Pressable>
          </View>

          <Pressable
            style={styles.surpriseButton}
            onPress={surpriseMe}
            disabled={surpriseLoading}
            accessibilityRole="button"
            accessibilityLabel="Open a random recipe">
            {surpriseLoading ? (
              <ActivityIndicator color={palette.tomatoDark} />
            ) : (
              <FontAwesome name="random" size={15} color={palette.tomatoDark} />
            )}
            <View style={styles.surpriseTextWrap}>
              <Text style={styles.surpriseTitle}>Surprise me</Text>
              <Text style={styles.surpriseText}>Can&apos;t decide? Open a random recipe.</Text>
            </View>
          </Pressable>

          {recent.length > 0 ? (
            <View style={styles.recentWrap}>
              <View style={styles.recentHeader}>
                <Text style={styles.recentTitle}>Recent searches</Text>
                <Pressable onPress={clearRecent} accessibilityRole="button" hitSlop={8}>
                  <Text style={styles.recentClear}>Clear</Text>
                </Pressable>
              </View>
              {recent.map((item) => (
                <Pressable
                  key={`${item.mode}-${item.query}`}
                  style={styles.recentRow}
                  onPress={() => {
                    setMode(item.mode);
                    setQuery(item.query);
                    runSearch(item.mode, item.query);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Search again for ${item.query}`}>
                  <FontAwesome
                    name={item.mode === 'ingredients' ? 'shopping-basket' : 'cutlery'}
                    size={13}
                    color={palette.cocoaFaded}
                  />
                  <Text style={styles.recentText} numberOfLines={1}>
                    {item.query}
                  </Text>
                  <FontAwesome name="angle-right" size={16} color={palette.cocoaFaded} />
                </Pressable>
              ))}
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function SegmentButton({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      style={[styles.segmentButton, active && styles.segmentButtonActive]}
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}>
      <Text style={[styles.segmentLabel, active && styles.segmentLabelActive]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safeArea: { flex: 1, backgroundColor: palette.cream },
  content: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    padding: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xl * 2,
    gap: spacing.md,
  },
  brand: { color: palette.tomato, fontSize: 16, fontWeight: '900' },
  title: { color: palette.ink, fontSize: 38, lineHeight: 42, fontWeight: '900', letterSpacing: -0.8 },
  subtitle: { color: palette.cocoa, fontSize: 15, lineHeight: 22, marginBottom: spacing.xs },
  card: {
    backgroundColor: palette.card,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
    ...shadow,
  },
  segment: {
    flexDirection: 'row',
    backgroundColor: palette.sand,
    borderRadius: radius.pill,
    padding: 4,
    marginBottom: spacing.xs,
  },
  segmentButton: { flex: 1, borderRadius: radius.pill, paddingVertical: 10, alignItems: 'center' },
  segmentButtonActive: { backgroundColor: palette.tomato },
  segmentLabel: { color: palette.cocoa, fontSize: 14, fontWeight: '800' },
  segmentLabelActive: { color: '#fff' },
  inputLabel: { color: palette.ink, fontSize: 18, fontWeight: '900' },
  input: {
    borderWidth: 1.5,
    borderColor: palette.line,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 13,
    backgroundColor: palette.cream,
    color: palette.ink,
    fontSize: 16,
  },
  inputError: { borderColor: palette.tomatoDark },
  help: { color: palette.cocoaFaded, fontSize: 13, lineHeight: 18 },
  helpError: { color: palette.tomatoDark, fontWeight: '700' },
  staples: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: spacing.xs },
  staple: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.card,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  stapleActive: { backgroundColor: palette.sage, borderColor: palette.sage },
  stapleText: { color: palette.cocoa, fontSize: 13, fontWeight: '700' },
  stapleTextActive: { color: '#fff' },
  searchButton: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: palette.tomato,
    borderRadius: radius.md,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xs,
  },
  searchButtonDisabled: { opacity: 0.45 },
  searchButtonText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  surpriseButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: palette.peach,
    backgroundColor: palette.tomatoSoft,
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
  },
  surpriseTextWrap: { flex: 1, gap: 2 },
  surpriseTitle: { color: palette.tomatoDark, fontSize: 15, fontWeight: '900' },
  surpriseText: { color: palette.cocoa, fontSize: 13 },
  recentWrap: { gap: 4, marginTop: spacing.xs },
  recentHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  recentTitle: { color: palette.ink, fontSize: 16, fontWeight: '900' },
  recentClear: { color: palette.tomatoDark, fontSize: 13, fontWeight: '800' },
  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.line,
  },
  recentText: { flex: 1, color: palette.cocoa, fontSize: 15, fontWeight: '600' },
});
