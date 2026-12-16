import { splitInstructions } from '@/lib/instructions';

describe('splitInstructions', () => {
  test('returns an empty list for missing text', () => {
    expect(splitInstructions(undefined)).toEqual([]);
    expect(splitInstructions('   ')).toEqual([]);
  });

  test('keeps decimals and lowercase abbreviations inside one step', () => {
    expect(splitInstructions('Add 1.5 cups of stock. Simmer for approx. 10 minutes. Serve.')).toEqual([
      'Add 1.5 cups of stock.',
      'Simmer for approx. 10 minutes.',
      'Serve.',
    ]);
  });

  test('uses line breaks as step boundaries and drops step headings', () => {
    const raw = 'STEP 1\r\nPreheat the oven to 180C. Grease a tin.\r\n\r\nSTEP 2\r\nMix the flour and sugar.';
    expect(splitInstructions(raw)).toEqual(['Preheat the oven to 180C. Grease a tin.', 'Mix the flour and sugar.']);
  });

  test('strips numbered prefixes', () => {
    expect(splitInstructions('1. Boil water.\n2) Add pasta.\nStep 3: Drain.')).toEqual([
      'Boil water.',
      'Add pasta.',
      'Drain.',
    ]);
  });
});
