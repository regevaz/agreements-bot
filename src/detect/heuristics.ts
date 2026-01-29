// Commitment patterns (case-insensitive) - message must contain at least one
const COMMITMENT_PATTERNS = [
  "let's",
  "let's",  // Curly apostrophe variant
  "we'll",
  "we'll",
  "we will",
  "we should",
  "we're going to",
  "we're going to",
  "decision is",
  "agreed",
  "sounds good",
  "ok, let's",
  "ok, let's",
  "go with",
  "ship with",
];

// Suppression terms - message must NOT contain any of these
const SUPPRESSION_TERMS = [
  'maybe',
  'not sure',
  'consider',
  'explore',
  'proposal',
  'draft',
  'idea',
  'if we',
];

// Re-arguing/question cues - for resurfacing detection
const REOPEN_CUES = [
  'should we',
  'do we',
  'what if',
  'maybe',
  "let's",
  "let's",
  'i think we should',
];

/**
 * Check if a message is a candidate for agreement detection
 * Returns true if ALL conditions are met
 */
export function isAgreementCandidate(
  text: string,
  isInThread: boolean,
  isBot: boolean,
  isEdited: boolean
): { isCandidate: boolean; reason?: string } {
  // Must be in a thread
  if (!isInThread) {
    return { isCandidate: false, reason: 'not_in_thread' };
  }

  // Never detect bot messages
  if (isBot) {
    return { isCandidate: false, reason: 'is_bot' };
  }

  // Never detect edited messages
  if (isEdited) {
    return { isCandidate: false, reason: 'is_edited' };
  }

  // Must be at least 20 characters
  if (text.length < 20) {
    return { isCandidate: false, reason: 'too_short' };
  }

  const textLower = text.toLowerCase();

  // Must contain at least one commitment pattern
  const hasCommitment = COMMITMENT_PATTERNS.some((pattern) =>
    textLower.includes(pattern)
  );
  if (!hasCommitment) {
    return { isCandidate: false, reason: 'no_commitment_pattern' };
  }

  // Must NOT contain any suppression terms
  const hasSuppression = SUPPRESSION_TERMS.some((term) =>
    textLower.includes(term)
  );
  if (hasSuppression) {
    return { isCandidate: false, reason: 'has_suppression_term' };
  }

  return { isCandidate: true };
}

/**
 * Check if a message contains re-arguing/question cues
 * Used for resurfacing detection
 */
export function hasReopenCues(text: string): boolean {
  const textLower = text.toLowerCase();
  return REOPEN_CUES.some((cue) => textLower.includes(cue));
}
