import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';

describe('backup rehearsal script contract', () => {
  it('targets the current RPO and RTO everywhere', async () => {
    const script = await readFile('scripts/backup-restore.sh', 'utf8');
    expect(script).toMatch(/RPO[^0-9]*(1 hour|3600)/i);
    expect(script).toMatch(/RTO[^0-9]*(4 hour|14400)/i);
    expect(script).toMatch(/14400/);
    expect(script).toMatch(/3600/);
  });

  it('contains no retired recovery targets', async () => {
    const script = await readFile('scripts/backup-restore.sh', 'utf8');
    expect(script).not.toMatch(/28800/);
    expect(script).not.toMatch(/8-hour|8 hour/i);
    expect(script).not.toMatch(/RPO[^0-9]*24/i);
  });

  it('reapplies deletion tombstones and re-validates RLS before reopening', async () => {
    const script = await readFile('scripts/backup-restore.sh', 'utf8');
    expect(script).toMatch(/deletion_reapply/);
    expect(script).toMatch(/tombstone/i);
    expect(script).toMatch(/row level security|RLS|relrowsecurity/i);
  });

  it('carries no credentials or personal data', async () => {
    const script = await readFile('scripts/backup-restore.sh', 'utf8');
    expect(script).not.toMatch(/eyJ[A-Za-z0-9_-]+\./);
    expect(script).not.toMatch(/sk-(live|test)-[A-Za-z0-9]+/);
    expect(script).not.toMatch(/postgres(ql)?:\/\/[^/\s]*:[^/\s]*@/);
    expect(script).not.toMatch(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
  });

  it('rejects a malformed RETENTION_DAYS instead of reporting silent success', async () => {
    const script = await readFile('scripts/backup-restore.sh', 'utf8');
    // The cleanup pass must validate RETENTION_DAYS as a non-negative integer
    // before invoking find, so a malformed value fails loudly rather than
    // matching zero files and logging "Deleted 0 backup(s)".
    expect(script).toMatch(/RETENTION_DAYS must be a non-negative integer/);
    expect(script).toMatch(/case "\$RETENTION_DAYS" in/);
    expect(script).toMatch(/\*\[!0-9\]\*/);
  });
});

describe('restoring an existing archive into an empty target', () => {
  it('is a supported command of the script', async () => {
    const script = await readFile('scripts/backup-restore.sh', 'utf8');
    expect(script).toMatch(/^ {4}restore-empty\) restore_empty /m);
    expect(script).toMatch(/^ {2}restore-empty {2,}\S/m);
  });

  it.each([
    'docs/runbooks/backup-restore-rehearsal.md',
    'docs/runbooks/backend-rollout-2026-12-23.md',
  ])('is named by %s', async (path) => {
    const runbook = await readFile(path, 'utf8');
    expect(runbook).toContain('backup-restore.sh restore-empty');
  });
});
