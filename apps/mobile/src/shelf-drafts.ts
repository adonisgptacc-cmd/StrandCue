import { z } from 'zod';

import {
  ArchiveUserProductCommandSchema,
  ChangeUserProductCommandSchema,
  CorrectUserProductCommandSchema,
  CreateUserProductCommandSchema,
  MatchUserProductCommandSchema,
} from '../../../packages/domain/src/index';

export const ShelfDraftSchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('add'), command: CreateUserProductCommandSchema }).strict(),
  z.object({ mode: z.literal('edit'), command: ChangeUserProductCommandSchema }).strict(),
  z.object({ mode: z.literal('correct'), command: CorrectUserProductCommandSchema }).strict(),
  z.object({ mode: z.literal('match'), command: MatchUserProductCommandSchema }).strict(),
  z.object({ mode: z.literal('archive'), command: ArchiveUserProductCommandSchema }).strict(),
]);
export type ShelfDraft = z.output<typeof ShelfDraftSchema>;
/** A saved command the form editor can resume; a saved match resumes on the match screen. */
export type ShelfFormDraft = Exclude<ShelfDraft, { mode: 'match' }>;

export type ShelfDraftStorage = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<unknown>;
  removeItem: (key: string) => Promise<unknown>;
};

const uuid = z.string().uuid();
export const shelfDraftKey = (owner: string, userProductId: string) => `strandcue-shelf-draft-${uuid.parse(owner)}-${uuid.parse(userProductId)}`;
export const shelfDraftIndexKey = (owner: string) => `strandcue-shelf-drafts-${uuid.parse(owner)}`;

/**
 * The stored index cannot be followed for good. Created only after storage
 * returned a value that failed interpretation, never for a read that
 * rejected: a storage fault keeps the index and payloads intact whatever
 * its message says.
 */
class DraftIndexDamageError extends Error {}

async function draftIndex(storage: ShelfDraftStorage, owner: string): Promise<string[]> {
  const raw = await storage.getItem(shelfDraftIndexKey(owner));
  let keys: string[];
  try {
    keys = z.array(z.string()).max(20).parse(raw ? JSON.parse(raw) : []);
  } catch {
    throw new DraftIndexDamageError('Damaged draft index');
  }
  const prefix = `strandcue-shelf-draft-${owner}-`;
  if (keys.some(key => !key.startsWith(prefix) || !uuid.safeParse(key.slice(prefix.length)).success)) throw new DraftIndexDamageError('Invalid draft index');
  return [...new Set(keys)];
}

export async function saveShelfDraft(storage: ShelfDraftStorage, owner: string, value: unknown): Promise<void> {
  const draft = ShelfDraftSchema.parse(value);
  uuid.parse(owner);
  const key = shelfDraftKey(owner, draft.command.userProductId);
  const keys = await draftIndex(storage, owner);
  const next = keys.includes(key) ? [...keys] : [...keys, key];
  if (next.length > 20) throw new Error('Draft limit reached');
  // Index first: an interrupted draft write is still discoverable at logout.
  await storage.setItem(shelfDraftIndexKey(owner), JSON.stringify(next));
  await storage.setItem(key, JSON.stringify(draft));
}

export async function readShelfDrafts(storage: ShelfDraftStorage, owner: string): Promise<ShelfDraft[]> {
  const keys = await draftIndex(storage, owner);
  const results = await Promise.all(keys.map(async key => {
    const raw = await storage.getItem(key);
    if (!raw) return null;
    const draft = ShelfDraftSchema.parse(JSON.parse(raw));
    if (shelfDraftKey(owner, draft.command.userProductId) !== key) throw new Error('Draft does not match product');
    return draft;
  }));
  return results.filter((draft): draft is ShelfDraft => draft !== null);
}

export async function removeShelfDraft(storage: ShelfDraftStorage, owner: string, userProductId: string): Promise<void> {
  const key = shelfDraftKey(owner, userProductId);
  const keys = await draftIndex(storage, owner);
  await storage.removeItem(key);
  const remaining = keys.filter(item => item !== key);
  if (remaining.length) await storage.setItem(shelfDraftIndexKey(owner), JSON.stringify(remaining));
  else await storage.removeItem(shelfDraftIndexKey(owner));
}

/** What a clear actually did: an unreadable index can be removed, but the payloads it would have listed were never enumerated. */
export type ClearedShelfDrafts = { unreadableIndexRemoved: boolean };

export async function clearShelfDrafts(storage: ShelfDraftStorage, owner: string): Promise<ClearedShelfDrafts> {
  let keys: string[] | null;
  try {
    keys = await draftIndex(storage, owner);
  } catch (error) {
    // Two different failures reach this point. A transient storage fault
    // must delete nothing: the drafts stay indexed and reviewable once
    // storage recovers. A damaged index is permanent — its drafts are
    // already unreachable, so clearing it is the recovery, and only the
    // removal of the unreadable index can be claimed.
    if (!(error instanceof DraftIndexDamageError)) throw error;
    keys = null;
  }
  for (const key of keys ?? []) await storage.removeItem(key);
  await storage.removeItem(shelfDraftIndexKey(owner));
  return { unreadableIndexRemoved: keys === null };
}

export async function submitShelfDraft(
  storage: ShelfDraftStorage, owner: string, value: unknown,
  dispatch: (draft: ShelfDraft) => Promise<unknown>, isActive: () => boolean,
): Promise<void> {
  const draft = ShelfDraftSchema.parse(value);
  if (!isActive()) throw new Error('Editor is no longer active');
  await saveShelfDraft(storage, owner, draft);
  if (!isActive()) throw new Error('Editor is no longer active');
  await dispatch(draft);
  // The change has landed. Tidying the device copy must not turn that into a reported failure: a copy left behind is
  // the same command, so a later retry is a replay and records nothing twice.
  try { await removeShelfDraft(storage, owner, draft.command.userProductId); } catch { /* the saved copy stays and can be discarded */ }
}
