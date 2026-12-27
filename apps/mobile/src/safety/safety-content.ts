/**
 * The words of the safety stop (SF-02) and the record of who approved them.
 * Nothing here is real wording: it is written and approved outside the build,
 * and until then `approval` stays null and nobody is offered the report.
 */

import type { SafetySign } from '../../../../packages/domain/src/safety-stop.ts';

export interface SafetyContent {
  readonly version: string;
  readonly approval: {
    readonly author: string;
    readonly reviewer: string;
    readonly source: string;
    readonly approvedAt: string;
  } | null;
  readonly signs: Record<SafetySign, string>;
  readonly urgentCare: string;
  readonly savePrompt: string;
  readonly liftConfirmation: string;
}

export const CURRENT_SAFETY_CONTENT: SafetyContent = {
  version: 'unapproved-1',
  approval: null,
  signs: {
    'severe-burning': 'PLACEHOLDER: severe burning',
    'swelling': 'PLACEHOLDER: swelling',
    'breathing-difficulty': 'PLACEHOLDER: breathing difficulty',
    'eye-exposure': 'PLACEHOLDER: eye exposure',
    'open-wound': 'PLACEHOLDER: open wound',
    'sudden-patchy-loss': 'PLACEHOLDER: sudden patchy loss',
  },
  urgentCare: 'PLACEHOLDER: urgent-care wording',
  savePrompt: 'PLACEHOLDER: ask whether to save what happened',
  liftConfirmation: 'PLACEHOLDER: lift confirmation',
};

/**
 * What a stopped person sees. An account can be stopped by a build whose wording
 * is approved and then opened in one whose wording is not. Placeholders never
 * reach anyone, so that build only says what the app has done.
 */
export function shownSafetyContent(content: SafetyContent): SafetyContent {
  if (isSafetyStopAvailable(content)) return content;
  return {
    ...content,
    urgentCare: 'Your hair guidance is stopped because a warning sign was reported on your account.',
    liftConfirmation: 'I want my hair guidance back on.',
  };
}

/** Approved by a second person, never by its author alone, with every placeholder replaced. */
export function isSafetyStopAvailable(content: SafetyContent): boolean {
  if (content.approval === null) return false;
  const wording = [content.urgentCare, content.savePrompt, content.liftConfirmation, ...Object.values(content.signs)];
  if (wording.some(text => text.includes('PLACEHOLDER:'))) return false;
  const author = content.approval.author.trim().toLowerCase();
  const reviewer = content.approval.reviewer.trim().toLowerCase();
  return author !== '' && reviewer !== '' && author !== reviewer;
}
