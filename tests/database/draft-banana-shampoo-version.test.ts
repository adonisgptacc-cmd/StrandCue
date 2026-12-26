import { readFileSync } from 'node:fs';
import type { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';

import { database } from './harness.ts';

// The photographed Banana shampoo version, held as a draft until reviewers
// verify it. This proves it can be promoted; it is not part of the live chain.
const DRAFT = 'supabase/drafts/2026-12-26-banana-shampoo-c240533/add_shampoo_version.sql';
const PRODUCT = '2bc26c97-9e88-552c-9bf0-173dc44e4636';
const SEEDED = '96759932-6d87-56c2-8165-8f95260447f4';
const ADDED = '40a9cc3e-0d0d-4a53-9a53-0c2f0c240533';

describe('draft: photographed Banana shampoo version C240533/1', () => {
  let db: PGlite;
  beforeEach(async () => {
    db = await database();
  }, 60_000);

  it('is absent from the live migration chain', async () => {
    const rows = await db.query('select id from public.product_versions where id = $1', [ADDED]);
    expect(rows.rows).toEqual([]);
  });

  it('adds one distinguishable version and leaves the seeded one unchanged', async () => {
    const seededBefore = await db.query('select * from public.product_versions where id = $1', [SEEDED]);
    await db.exec(readFileSync(DRAFT, 'utf8'));

    const versions = await db.query<{ id: string; variant: string; barcode: string | null; formulation_ref: string | null }>(
      'select id, variant, barcode, formulation_ref from public.product_versions where product_id = $1 order by id',
      [PRODUCT],
    );
    expect(versions.rows).toHaveLength(2);
    expect(versions.rows.find(row => row.id === ADDED)).toMatchObject({
      variant: 'Hair Food Banana and Coconut for dry hair (label code C240533/1)',
      barcode: '3600542342933',
      formulation_ref: 'C240533/1',
    });
    const seededAfter = await db.query('select * from public.product_versions where id = $1', [SEEDED]);
    expect(seededAfter.rows).toEqual(seededBefore.rows);
  });

  it('refuses to be applied twice', async () => {
    const sql = readFileSync(DRAFT, 'utf8');
    await db.exec(sql);
    await expect(db.exec(sql)).rejects.toThrow(/duplicate key/);
  });
});
