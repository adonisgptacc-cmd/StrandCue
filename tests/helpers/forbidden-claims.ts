/**
 * Shared promise-layer claim sweep.
 *
 * The public website and the Play Store listing are two surfaces for the
 * same copy, so both apply one rule set from this module:
 *
 * 1. A forbidden term matches only at a word start, and the stem covers its
 *    inflected forms (`fix` covers `fixes` and `fixed`, `repair` covers
 *    `repairs` and `repaired`, and so on). A term never matches inside
 *    another word: `secure` is not `cure` and `health` is not `heal`.
 * 2. A hit is negated when the clause that encloses it carries a negation
 *    token (`no`, `not`, `never`, `without`) before the term. A clause ends
 *    at a sentence terminator (`.`, `!`, `?`), at ` and `, ` but `, `;`, `,`
 *    or at a line break, so a negation never leaks across a sentence or a
 *    clause boundary.
 * 3. The outright-banned vocabulary is never negotiable.
 */

export const forbiddenClaimTerms = [
  'fix', 'repair', 'regrow', 'heal', 'restore', 'strengthen', 'guarantee', 'cure',
  'buy', 'purchase', 'shop', 'damaged hair', 'unhealthy', 'neglected', 'diagnose', 'prescribe',
] as const;

/** Banned by the branch copy register: a cliché and clinical vocabulary. */
export const outrightBannedPhrases = ['companion', 'evidence-aware'] as const;

export interface ForbiddenClaimHit {
  term: string;
  index: number;
  clause: string;
}

export interface OutrightBannedHit {
  phrase: string;
  index: number;
}

/** Inflections a stem covers. Longer forms come first so `es` beats `s`. */
const inflections = ['es', 'ing', 'ers', 'ed', 'er', 's', 'd'];

const negationToken = /\b(?:no|not|never|without)\b/i;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function termPattern(term: string): RegExp {
  const literal = escapeRegExp(term);
  if (/\s/.test(term)) {
    return new RegExp(`(?<![A-Za-z0-9])${literal}(?![A-Za-z0-9])`, 'gi');
  }
  const stem = `(?:${inflections.join('|')})`;
  const last = term.slice(-1);
  const doubled = /[bcdfghjklmnpqrstvwxz]/i.test(last) ? `(?:${escapeRegExp(last)}${stem})?` : '';
  return new RegExp(`(?<![A-Za-z0-9])${literal}${doubled}${stem}?(?![A-Za-z0-9])`, 'gi');
}

/** The span of text that encloses `index`, bounded by a clause delimiter. */
function clauseBounds(text: string, index: number): { start: number; end: number } {
  const boundary = /[.!?;,]|\band\b|\bbut\b|\n/g;
  let start = 0;
  for (const match of text.slice(0, index).matchAll(boundary)) {
    start = match.index + match[0].length;
  }
  const next = [...text.slice(index).matchAll(boundary)][0];
  return { start, end: next ? index + next.index : text.length };
}

/**
 * Every forbidden term in `text` that no clause-scoped negation exempts.
 */
export function findForbiddenClaims(text: string): ForbiddenClaimHit[] {
  const hits: ForbiddenClaimHit[] = [];
  for (const term of forbiddenClaimTerms) {
    for (const match of text.matchAll(termPattern(term))) {
      const index = match.index ?? 0;
      const { start, end } = clauseBounds(text, index);
      if (negationToken.test(text.slice(start, index))) continue;
      hits.push({ term, index, clause: text.slice(start, end) });
    }
  }
  return hits;
}

/**
 * Every outright-banned phrase in `text`. No negation exempts these.
 */
export function findOutrightBannedPhrases(text: string): OutrightBannedHit[] {
  const hits: OutrightBannedHit[] = [];
  for (const phrase of outrightBannedPhrases) {
    for (const match of text.matchAll(new RegExp(escapeRegExp(phrase), 'gi'))) {
      hits.push({ phrase, index: match.index ?? 0 });
    }
  }
  return hits;
}
