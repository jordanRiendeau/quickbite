// Matches a bare step heading line such as "STEP 1", "Step 2:" or "3.".
const STEP_HEADING = /^(?:step\s*)?\d+\s*[:.)-]?$/i;
// Matches a step prefix in front of real text, such as "STEP 1 " or "2. ".
const STEP_PREFIX = /^(?:step\s*\d+\s*[:.)-]?|\d+\s*[:.)-])\s+/i;

function splitSentences(paragraph: string): string[] {
  // Only break after sentence punctuation that is followed by whitespace and a capital letter,
  // so decimals ("1.5 cups") and lowercase abbreviations ("approx. 10 min") stay intact.
  return paragraph
    .replace(/([.!?])\s+(?=[A-Z(])/g, '$1\n')
    .split('\n')
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

/**
 * Turn free-form recipe instructions (as TheMealDB returns them) into a list of steps.
 * Line breaks are treated as step boundaries; a single block of text is split into sentences.
 */
export function splitInstructions(raw: string | null | undefined): string[] {
  if (!raw) return [];

  const paragraphs = raw
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !STEP_HEADING.test(line))
    .map((line) => line.replace(STEP_PREFIX, '').trim())
    .filter(Boolean);

  if (paragraphs.length === 1) {
    return splitSentences(paragraphs[0]);
  }

  return paragraphs;
}
