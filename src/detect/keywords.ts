import { STOPWORDS } from './stopwords';

/**
 * Extract keywords from text (simple tokens minus stopwords)
 * Returns lowercase, unique tokens
 */
export function extractKeywords(text: string): string[] {
  // Remove URLs, mentions, channel refs, emoji codes
  const cleaned = text
    .toLowerCase()
    .replace(/<[^>]+>/g, '') // Remove Slack formatting <...>
    .replace(/:[a-z_]+:/g, '') // Remove :emoji:
    .replace(/[^\w\s]/g, ' ') // Remove punctuation
    .replace(/\s+/g, ' ')
    .trim();

  // Tokenize and filter
  const tokens = cleaned.split(' ').filter((token) => {
    // Must be at least 2 chars
    if (token.length < 2) return false;
    // Skip if stopword
    if (STOPWORDS.has(token)) return false;
    // Skip if all numbers
    if (/^\d+$/.test(token)) return false;
    return true;
  });

  // Return unique tokens
  return [...new Set(tokens)];
}

/**
 * Compute keyword overlap between two sets
 * Returns count of matching keywords
 */
export function computeKeywordOverlap(
  keywords1: string[],
  keywords2: string[]
): number {
  const set1 = new Set(keywords1);
  return keywords2.filter((k) => set1.has(k)).length;
}
