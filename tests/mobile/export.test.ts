import { describe, expect, it, vi } from 'vitest';

import {
  downloadExport,
  exportStatusMessage,
  recentAuthMessage,
  requestExport,
  statusExport,
} from '../../apps/mobile/src/export-api';

vi.mock('react-native', () => {
  return { StyleSheet: { create: (value: unknown) => value } };
});

const rpc = vi.hoisted(() => vi.fn());

vi.mock('../../apps/mobile/src/client.ts', () => ({
  supabase: { rpc },
}));

const jobId = 'f0000000-0000-4000-8000-000000000001';
const operationId = 'f0000000-0000-4000-8000-000000000002';

describe('export mobile boundary', () => {
  it('requests a JSON export without owner fields', async () => {
    rpc.mockResolvedValueOnce({
      data: { jobId, status: 'completed', recordCount: 12, expiresAt: '2024-03-02T10:00:00.000000Z' },
      error: null,
    });
    await expect(requestExport(operationId, 'json')).resolves.toMatchObject({ jobId, status: 'completed' });
    expect(rpc).toHaveBeenLastCalledWith('export_request', { p_operation_id: operationId, p_format: 'json' });
    const parameters = rpc.mock.calls.at(-1)?.[1] as Record<string, unknown>;
    expect(parameters).not.toHaveProperty('user_id');
  });

  it('requests CSV exports and rejects anything else before sending', async () => {
    rpc.mockResolvedValueOnce({
      data: { jobId, status: 'completed', recordCount: 12, expiresAt: '2024-03-02T10:00:00.000000Z' },
      error: null,
    });
    await expect(requestExport(operationId, 'csv')).resolves.toMatchObject({ jobId });
    expect(rpc).toHaveBeenLastCalledWith('export_request', { p_operation_id: operationId, p_format: 'csv' });
    await expect(requestExport(operationId, 'xml' as never)).rejects.toThrow();
    expect(rpc).not.toHaveBeenCalledWith('export_request', expect.objectContaining({ p_format: 'xml' }));
  });

  it('rejects a receipt that leaks an owner field', async () => {
    rpc.mockResolvedValueOnce({ data: { jobId, status: 'completed', recordCount: 1, expiresAt: '2024-03-02T10:00:00.000000Z', owner: 'x' }, error: null });
    await expect(requestExport(operationId, 'json')).rejects.toThrow();
  });

  it('parses status metadata without a document payload', async () => {
    rpc.mockResolvedValueOnce({
      data: { jobId, status: 'completed', format: 'json', recordCount: 12, createdAt: '2024-03-01T10:00:00.000000Z', completedAt: '2024-03-01T10:00:01.000000Z', expiresAt: '2024-03-02T10:00:01.000000Z', errorMessage: null },
      error: null,
    });
    const status = await statusExport(jobId);
    expect(status).toMatchObject({ status: 'completed', recordCount: 12 });
    expect(status).not.toHaveProperty('document');
    expect(exportStatusMessage(status)).toContain('12');
  });

  it('parses the downloaded document', async () => {
    const document = { profile: { username: 'user_a' }, passport: { revision: 1 } };
    rpc.mockResolvedValueOnce({ data: { jobId, format: 'json', expiresAt: '2024-03-02T10:00:01.000000Z', document }, error: null });
    const download = await downloadExport(jobId);
    expect(download.document).toEqual(document);
  });

  it('surfaces expiry and recent-auth failures distinctly', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: 'download-link-expired' } });
    await expect(downloadExport(jobId)).rejects.toThrow(/download-link-expired/i);
    rpc.mockResolvedValueOnce({ data: null, error: { message: 'recent-auth-required' } });
    await expect(requestExport(operationId, 'json')).rejects.toThrow(/recent-auth-required/i);
  });

  // Postgres renders timestamptz inside jsonb with a +00:00 offset and trims
  // trailing fraction zeros. These are the shapes the real RPCs return.
  it('accepts the UTC timestamps Postgres actually returns', async () => {
    rpc.mockResolvedValueOnce({
      data: { jobId, status: 'completed', recordCount: 12, expiresAt: '2026-12-24T19:26:39.853916+00:00' },
      error: null,
    });
    await expect(requestExport(operationId, 'json')).resolves.toMatchObject({ jobId });
    rpc.mockResolvedValueOnce({
      data: { jobId, status: 'completed', format: 'json', recordCount: 12, createdAt: '2026-12-23T10:00:00.12+00:00', completedAt: '2026-12-23T10:00:00+00:00', expiresAt: '2026-12-24T10:00:00.12+00:00', errorMessage: null },
      error: null,
    });
    await expect(statusExport(jobId)).resolves.toMatchObject({ status: 'completed' });
    rpc.mockResolvedValueOnce({ data: { jobId, format: 'json', expiresAt: '2026-12-24T10:00:00.12+00:00', document: {} }, error: null });
    await expect(downloadExport(jobId)).resolves.toMatchObject({ jobId });
  });

  it('still rejects a non-UTC or offset-free timestamp', async () => {
    for (const expiresAt of ['2026-12-24T12:00:00+02:00', '2026-12-24T10:00:00']) {
      rpc.mockResolvedValueOnce({ data: { jobId, status: 'completed', recordCount: 1, expiresAt }, error: null });
      await expect(requestExport(operationId, 'json')).rejects.toThrow();
    }
  });

  it('explains size and expiry failures without raw error codes', () => {
    expect(recentAuthMessage('payload-too-large')).toMatch(/too large/i);
    expect(recentAuthMessage('payload-too-large')).not.toContain('payload-too-large');
    expect(recentAuthMessage('download-link-expired')).toMatch(/expired.*new export/i);
    expect(recentAuthMessage('export-not-ready')).toBe('That export is not available. Request a new export.');
    expect(recentAuthMessage('connection lost')).toBe('connection lost');
  });
});
