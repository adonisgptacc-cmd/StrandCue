import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { asUser, complete, database, USER_A, USER_B } from './harness.ts';
import { processRetentionCleanup } from '../../workers/account-deletion/src/retention.ts';
import type { Result } from '../../workers/account-deletion/src/core.ts';

/**
 * End-to-end proof that the scheduled retention worker's RPC surface matches the
 * live schema: the real processRetentionCleanup drives all six cleanup RPCs —
 * including the Heat Coach and treatment-programme receipt cleanup — as the
 * platform service_role on a disposable database with every migration applied.
 *
 * Per-RPC boundary behaviour (30-day cutoff, owner scoping, role denial, legal
 * hold) is proven in the feature suites (heat-coach-assessments,
 * treatment-programmes, cue-check-retention, privacy-retention). This suite
 * pins the worker-to-schema join those suites cannot see: exact call order,
 * named arguments, service_role executability, purge counts, rerunnability,
 * and failure handling when a platform-role grant is missing.
 */

const AS_OF = '2026-10-24T12:00:00.000Z';
const EXPIRED = '2026-09-24T11:59:59.999Z'; // strictly older than asOf − 30 days → purge-eligible
const BOUNDARY = '2026-09-24T12:00:00.000Z'; // exactly at the cutoff → retained
const RECENT = '2026-10-24T11:00:00.000Z';

type ReceiptTable =
  | 'cue_check_operations'
  | 'heat_coach_operations'
  | 'treatment_programme_operations';

type RpcCall = { name: string; args: Record<string, unknown> };

const ZEROED = {
  exportsPurged: 0, executionsPurged: 0, eventsPurged: 0, operationsPurged: 0,
  consentsPurged: 0, cueCheckOperationsPurged: 0, heatCoachOperationsPurged: 0,
  treatmentProgrammeOperationsPurged: 0,
};

/** PostgREST-like rpc() surface over the real database, using named-argument notation. */
function postgrestLike(db: PGlite, calls: RpcCall[]) {
  return {
    async rpc(name: string, args: Record<string, unknown>): Promise<Result> {
      calls.push({ name, args });
      if (!/^[a-z][a-z0-9_]*$/.test(name)) throw new Error(`invalid rpc name: ${name}`);
      const keys = Object.keys(args);
      // The worker's fixed surface: no arguments, or a single timestamptz p_as_of.
      if (keys.length > 1 || (keys.length === 1 && keys[0] !== 'p_as_of')) {
        throw new Error(`unexpected retention rpc arguments: ${keys.sort().join(',')}`);
      }
      try {
        const result = keys.length === 0
          ? await db.query(`select public.${name}()`)
          : await db.query(`select public.${name}(p_as_of => $1::timestamptz)`, [args.p_as_of as string]);
        const row = result.rows[0] as Record<string, unknown> | undefined;
        return { data: row === undefined ? null : Object.values(row)[0], error: null };
      } catch (error) {
        // PostgREST returns RPC errors in-band; the worker only inspects `error`.
        return { data: null, error: { message: error instanceof Error ? error.message : String(error) } };
      }
    },
  };
}

async function seedReceipt(db: PGlite, table: ReceiptTable, owner: string, operationId: string, at: string) {
  const ownerColumn = table === 'heat_coach_operations' ? 'owner' : 'user_id';
  const timeColumn = table === 'heat_coach_operations' ? 'recorded_at' : 'created_at';
  await db.query(
    `insert into strandcue_private.${table}(${ownerColumn},operation_id,payload,result,${timeColumn})
     values ($1,$2,'{}'::jsonb,'{}'::jsonb,$3::timestamptz)`,
    [owner, operationId, at],
  );
}

async function receiptIds(db: PGlite, table: ReceiptTable): Promise<string[]> {
  const result = await db.query<{ operation_id: string }>(
    `select operation_id::text as operation_id from strandcue_private.${table} order by operation_id`,
  );
  return result.rows.map(row => row.operation_id);
}

async function asServiceRole(db: PGlite) {
  await db.exec('set session authorization service_role');
}

async function asSuperuser(db: PGlite) {
  await db.exec('set session authorization postgres');
}

describe('receipt retention worker integration on the real schema', () => {
  let db: PGlite;
  beforeAll(async () => {
    db = await database();
    await asUser(db, USER_A);
    await complete(db, 'user_a');
    await asUser(db, USER_B);
    await complete(db, 'user_b');
  }, 120_000);
  afterAll(async () => { await db.close(); });
  beforeEach(async () => {
    await asSuperuser(db);
    await db.exec(`
      truncate strandcue_private.cue_check_operations,
               strandcue_private.heat_coach_operations,
               strandcue_private.treatment_programme_operations;
      -- Repair the platform-role grant even if a prior test revoked it.
      grant execute on function public.heat_coach_operation_retention_cleanup(timestamptz) to service_role;
    `);
  });

  it('drives all six cleanup RPCs as service_role and purges only expired receipts', async () => {
    await seedReceipt(db, 'cue_check_operations', USER_A, '10000000-0000-4000-8000-0000000000a1', EXPIRED);
    await seedReceipt(db, 'cue_check_operations', USER_A, '10000000-0000-4000-8000-0000000000a2', BOUNDARY);
    await seedReceipt(db, 'cue_check_operations', USER_B, '10000000-0000-4000-8000-0000000000a3', RECENT);
    await seedReceipt(db, 'heat_coach_operations', USER_A, '10000000-0000-4000-8000-0000000000b1', EXPIRED);
    await seedReceipt(db, 'heat_coach_operations', USER_A, '10000000-0000-4000-8000-0000000000b2', BOUNDARY);
    await seedReceipt(db, 'treatment_programme_operations', USER_A, '10000000-0000-4000-8000-0000000000c1', EXPIRED);
    await seedReceipt(db, 'treatment_programme_operations', USER_A, '10000000-0000-4000-8000-0000000000c2', BOUNDARY);

    const calls: RpcCall[] = [];
    await asServiceRole(db);
    try {
      const counts = await processRetentionCleanup(postgrestLike(db, calls), AS_OF);
      expect(counts).toEqual({
        ...ZEROED,
        cueCheckOperationsPurged: 1, heatCoachOperationsPurged: 1, treatmentProgrammeOperationsPurged: 1,
      });
    } finally {
      await asSuperuser(db);
    }
    // The scheduled worker's exact call surface reaches the real schema, in the fixed order.
    expect(calls).toEqual([
      { name: 'export_retention_cleanup', args: {} },
      { name: 'protocol_execution_retention_cleanup', args: {} },
      { name: 'consent_retention_cleanup', args: { p_as_of: AS_OF } },
      { name: 'cue_check_operation_retention_cleanup', args: { p_as_of: AS_OF } },
      { name: 'heat_coach_operation_retention_cleanup', args: { p_as_of: AS_OF } },
      { name: 'treatment_programme_operation_retention_cleanup', args: { p_as_of: AS_OF } },
    ]);
    // Only strictly expired receipts were purged; recent receipts survive across owners.
    expect(await receiptIds(db, 'cue_check_operations')).toEqual([
      '10000000-0000-4000-8000-0000000000a2', '10000000-0000-4000-8000-0000000000a3',
    ]);
    expect(await receiptIds(db, 'heat_coach_operations')).toEqual([
      '10000000-0000-4000-8000-0000000000b2',
    ]);
    expect(await receiptIds(db, 'treatment_programme_operations')).toEqual([
      '10000000-0000-4000-8000-0000000000c2',
    ]);
  });

  it('reruns safely through the same path with zero purges on the second pass', async () => {
    await seedReceipt(db, 'cue_check_operations', USER_A, '10000000-0000-4000-8000-0000000000a1', EXPIRED);
    await seedReceipt(db, 'heat_coach_operations', USER_A, '10000000-0000-4000-8000-0000000000b1', EXPIRED);
    await seedReceipt(db, 'treatment_programme_operations', USER_A, '10000000-0000-4000-8000-0000000000c1', EXPIRED);
    await seedReceipt(db, 'heat_coach_operations', USER_B, '10000000-0000-4000-8000-0000000000b2', RECENT);

    await asServiceRole(db);
    try {
      expect(await processRetentionCleanup(postgrestLike(db, []), AS_OF)).toEqual({
        ...ZEROED,
        cueCheckOperationsPurged: 1, heatCoachOperationsPurged: 1, treatmentProgrammeOperationsPurged: 1,
      });
      const secondCalls: RpcCall[] = [];
      expect(await processRetentionCleanup(postgrestLike(db, secondCalls), AS_OF)).toEqual(ZEROED);
      expect(secondCalls).toHaveLength(6);
    } finally {
      await asSuperuser(db);
    }
    expect(await receiptIds(db, 'heat_coach_operations')).toEqual([
      '10000000-0000-4000-8000-0000000000b2',
    ]);
  });

  it('stops the sequence with a fixed failure when a cleanup RPC denies the platform role, then recovers on rerun', async () => {
    await seedReceipt(db, 'cue_check_operations', USER_A, '10000000-0000-4000-8000-0000000000a1', EXPIRED);
    await seedReceipt(db, 'heat_coach_operations', USER_A, '10000000-0000-4000-8000-0000000000b1', EXPIRED);
    await seedReceipt(db, 'heat_coach_operations', USER_A, '10000000-0000-4000-8000-0000000000b2', RECENT);
    await seedReceipt(db, 'treatment_programme_operations', USER_A, '10000000-0000-4000-8000-0000000000c1', EXPIRED);
    await db.exec('revoke execute on function public.heat_coach_operation_retention_cleanup(timestamptz) from service_role');

    const failedCalls: RpcCall[] = [];
    await asServiceRole(db);
    try {
      await expect(processRetentionCleanup(postgrestLike(db, failedCalls), AS_OF))
        .rejects.toThrow(/^Retention cleanup failed\.$/);
    } finally {
      await asSuperuser(db);
    }
    // The sequence stops at the failing RPC: the treatment call never happens.
    expect(failedCalls.map(call => call.name)).toEqual([
      'export_retention_cleanup', 'protocol_execution_retention_cleanup',
      'consent_retention_cleanup', 'cue_check_operation_retention_cleanup',
      'heat_coach_operation_retention_cleanup',
    ]);
    // The denied cleanup did not run: its expired receipt survives, while the
    // cue-check purge before it already committed (each RPC is its own step).
    expect(await receiptIds(db, 'heat_coach_operations')).toContain('10000000-0000-4000-8000-0000000000b1');
    expect(await receiptIds(db, 'cue_check_operations')).toEqual([]);

    // With the platform grant restored, the same path completes the sequence,
    // and a rerun is zero.
    await db.exec('grant execute on function public.heat_coach_operation_retention_cleanup(timestamptz) to service_role');
    const recoveredCalls: RpcCall[] = [];
    await asServiceRole(db);
    try {
      expect(await processRetentionCleanup(postgrestLike(db, recoveredCalls), AS_OF)).toEqual({
        ...ZEROED,
        heatCoachOperationsPurged: 1, treatmentProgrammeOperationsPurged: 1,
      });
    } finally {
      await asSuperuser(db);
    }
    expect(recoveredCalls).toHaveLength(6);
    expect(await receiptIds(db, 'heat_coach_operations')).toEqual([
      '10000000-0000-4000-8000-0000000000b2',
    ]);
  });
});