/** Filler / verbal-tick detection used for the wavy "fluff" underline. */

const SINGLE = new Set([
  'uh', 'uhh', 'uhm', 'um', 'umm', 'er', 'erm', 'ah', 'eh', 'hmm', 'hm', 'mm',
  'like', 'basically', 'actually', 'literally', 'right', 'okay', 'so', 'well',
]);

const PAIRS: string[][] = [
  ['you', 'know'],
  ['i', 'mean'],
  ['sort', 'of'],
  ['kind', 'of'],
  ['you', 'see'],
];

export function normalizeWord(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9']/g, '');
}

/** Returns the ids of filler tokens in document order (pairs collapse to both ids). */
export function findFillers(words: { id: string; text: string }[]): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i < words.length; i += 1) {
    const cur = normalizeWord(words[i].text);
    if (!SINGLE.has(cur)) continue;
    out.add(words[i].id);
  }
  for (let i = 0; i < words.length - 1; i += 1) {
    const a = normalizeWord(words[i].text);
    const b = normalizeWord(words[i + 1].text);
    if (PAIRS.some(([x, y]) => x === a && y === b)) {
      out.add(words[i].id);
      out.add(words[i + 1].id);
    }
  }
  return out;
}

export const FILLER_HINT =
  'Words flagged as verbal ticks. Remove them all at once, or delete them individually.';
