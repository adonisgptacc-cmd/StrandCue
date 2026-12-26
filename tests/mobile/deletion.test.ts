import { describe, expect, it, vi } from 'vitest';

import {
  cancelDeletion,
  deletionCancelMessage,
  deletionStatusMessage,
  recentAuthMessage,
  requestDeletion,
  statusDeletion,
} from '../../apps/mobile/src/deletion-api';

vi.mock('react-native', () => {
  return { StyleSheet: { create: (value: unknown) => value } };
});

const rpc = vi.hoisted(() => vi.fn());

vi.mock('../../apps/mobile/src/client.ts', () => ({
  supabase: { rpc },
}));

const operationId = 'f0000000-0000-4000-8000-000000000010';

describe('deletion mobile boundary', () => {
  it('requests deletion with an operation id and reason, no owner fields', async () => {
    rpc.mockResolvedValueOnce({ data: { accountStatus: 'deleting', message: 'Deletion initiated. Access is now blocked.' }, error: null });
    await expect(requestDeletion(operationId, 'leaving')).resolves.toMatchObject({ accountStatus: 'deleting' });
    expect(rpc).toHaveBeenLastCalledWith('deletion_request', { p_operation_id: operationId, p_reason: 'leaving' });
    const parameters = rpc.mock.calls.at(-1)?.[1] as Record<string, unknown>;
    expect(parameters).not.toHaveProperty('user_id');
  });

  it('rejects a receipt that leaks foreign fields', async () => {
    rpc.mockResolvedValueOnce({ data: { accountStatus: 'deleting', user_id: 'x' }, error: null });
    await expect(requestDeletion(operationId, 'leaving')).rejects.toThrow();
  });

  it('parses status across the lifecycle without exposing email', async () => {
    rpc.mockResolvedValueOnce({
      data: { accountStatus: 'deleting', tombstoneExists: true, deletedAt: '2024-03-01T10:00:00.000000Z', purgeCompletedAt: null, deletionReason: 'leaving' },
      error: null,
    });
    const status = await statusDeletion();
    expect(status).toMatchObject({ accountStatus: 'deleting', tombstoneExists: true });
    expect(status).not.toHaveProperty('email');
    expect(deletionStatusMessage(status)).toContain('blocked');
    // Thirty days after the request is the earliest the records can go.
    expect(deletionStatusMessage(status)).toContain('on or after 31 March 2024');
    expect(deletionStatusMessage({ ...status, deletedAt: null })).toContain('cancel');
  });

  it('cancels deletion and reports the restored state', async () => {
    rpc.mockResolvedValueOnce({ data: { accountStatus: 'active', message: 'Account deletion cancelled. Full access restored.' }, error: null });
    await expect(cancelDeletion()).resolves.toMatchObject({ accountStatus: 'active' });
    expect(rpc).toHaveBeenLastCalledWith('deletion_cancel', {});
  });

  it('surfaces recent-auth and terminal-state failures distinctly', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: 'recent-auth-required' } });
    await expect(requestDeletion(operationId, 'leaving')).rejects.toThrow(/recent-auth-required/i);
    expect(recentAuthMessage('recent-auth-required')).toContain('sign in again');
    rpc.mockResolvedValueOnce({ data: null, error: { message: 'deletion-not-in-progress' } });
    await expect(cancelDeletion()).rejects.toThrow(/deletion-not-in-progress/i);
  });

  it('reports the active state without exposing email and passes unrelated errors through', async () => {
    rpc.mockResolvedValueOnce({
      data: { accountStatus: 'active', tombstoneExists: false, deletedAt: null, purgeCompletedAt: null, deletionReason: null },
      error: null,
    });
    const status = await statusDeletion();
    expect(deletionStatusMessage(status)).toBe('Account active.');
    expect(recentAuthMessage('connection lost')).toBe('connection lost');
  });

  it('maps cancellation failures to honest copy and never renders raw database text', async () => {
    expect(deletionCancelMessage('recent-auth-required')).toContain('sign in again');
    expect(deletionCancelMessage('deletion-not-in-progress')).toMatch(/no deletion in progress/i);
    expect(deletionCancelMessage('authentication-required')).toMatch(/sign in/i);
    expect(deletionCancelMessage('profile-not-found')).toMatch(/could not be loaded/i);
    const raw = 'permission denied for table deletion_tombstones (SQLSTATE 42501)';
    const fallback = deletionCancelMessage(raw);
    expect(fallback).toBe('Deletion could not be cancelled.');
    expect(fallback).not.toContain(raw);
    expect(deletionCancelMessage('')).toBe('Deletion could not be cancelled.');
  });

  it('tells a stale session to retry the cancellation, not another deletion', () => {
    expect(deletionCancelMessage('recent-auth-required')).toMatch(/cancel/i);
    expect(deletionCancelMessage('recent-auth-required')).not.toMatch(/retry deletion/i);
  });
});
