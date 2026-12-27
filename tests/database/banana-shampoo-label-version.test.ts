import { readFileSync } from 'node:fs';
import type { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';

import { database } from './harness.ts';

const MIGRATION = 'supabase/migrations/20261226120000_banana_shampoo_label_version.sql';
const PRODUCT = '2bc26c97-9e88-552c-9bf0-173dc44e4636';
const SEEDED = '96759932-6d87-56c2-8165-8f95260447f4';
const ADDED = '40a9cc3e-0d0d-4a53-9a53-0c2f0c240533';

describe('photographed Banana shampoo version C240533/1', () => {
  let db: PGlite;
  beforeEach(async () => {
    db = await database();
  }, 60_000);

  it('sits beside the seeded web version and is distinguishable from it', async () => {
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
    expect(versions.rows.find(row => row.id === SEEDED)).toMatchObject({ barcode: null, formulation_ref: null });
  });

  it('cites only the name source, with no directions or verification', async () => {
    const counts = await db.query<{ directions: string; sources: string; events: string }>(
      `select (select structured_directions::text from public.product_versions where id = $1) directions,
              (select count(*)::text from public.product_sources where version_id = $1) sources,
              (select count(*)::text from public.product_verification_events where version_id = $1) events`,
      [ADDED],
    );
    expect(counts.rows[0]).toEqual({ directions: '{}', sources: '1', events: '0' });
  });

  it('refuses to be applied twice', async () => {
    await expect(db.exec(readFileSync(MIGRATION, 'utf8'))).rejects.toThrow(/duplicate key/);
  });
});
