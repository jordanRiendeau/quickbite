import {
  addRecentSearch,
  loadRecentSearches,
  MAX_RECENT_SEARCHES,
  saveRecentSearches,
} from '@/lib/recent-searches';

describe('recent searches', () => {
  test('moves a repeated search to the front instead of duplicating it', () => {
    const list = [
      { mode: 'recipe' as const, query: 'pasta' },
      { mode: 'ingredients' as const, query: 'chicken, rice' },
    ];
    expect(addRecentSearch(list, { mode: 'ingredients', query: ' Chicken, Rice ' })).toEqual([
      { mode: 'ingredients', query: 'Chicken, Rice' },
      { mode: 'recipe', query: 'pasta' },
    ]);
  });

  test('treats the same text in different modes as different searches', () => {
    const list = addRecentSearch([{ mode: 'recipe', query: 'egg' }], { mode: 'ingredients', query: 'egg' });
    expect(list).toHaveLength(2);
  });

  test('caps the list and ignores blank queries', () => {
    let list = [] as ReturnType<typeof addRecentSearch>;
    for (let i = 0; i < 10; i++) list = addRecentSearch(list, { mode: 'recipe', query: `dish ${i}` });
    expect(list).toHaveLength(MAX_RECENT_SEARCHES);
    expect(list[0].query).toBe('dish 9');
    expect(addRecentSearch(list, { mode: 'recipe', query: '  ' })).toBe(list);
  });

  test('round-trips through storage and drops malformed entries', async () => {
    await saveRecentSearches([
      { mode: 'recipe', query: 'soup' },
      { mode: 'bogus', query: 'x' } as any,
    ]);
    expect(await loadRecentSearches()).toEqual([{ mode: 'recipe', query: 'soup' }]);
  });
});
