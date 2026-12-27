import { execFile } from 'node:child_process';
import { chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { promisify } from 'node:util';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';
import { diffPermissions, parseQueryLines } from '../../scripts/db-permissions.ts';

describe('database permission comparison', () => {
  it('reads rows from both shapes the Supabase CLI prints', () => {
    const rows = [{ line: 'a' }, { line: 'b' }];
    expect(parseQueryLines(JSON.stringify(rows))).toEqual(['a', 'b']);
    expect(parseQueryLines(`Initialising login role...\n${JSON.stringify({ boundary: 'x', rows, warning: 'y' })}`))
      .toEqual(['a', 'b']);
  });

  it('rejects a CLI error instead of reading it as no permissions', () => {
    expect(() => parseQueryLines('{"_tag":"Error","error":{"code":"X","message":"nope"}}')).toThrow(/rows/);
  });

  it('reports what the live database lacks and what it has too much of', () => {
    expect(diffPermissions(['keep', 'grant-b', 'grant-a'], ['keep', 'extra']))
      .toEqual({ missing: ['grant-a', 'grant-b'], extra: ['extra'] });
  });

  it('refuses to pass when either side returned nothing', () => {
    expect(() => diffPermissions([], ['a'])).toThrow(/expected/);
    expect(() => diffPermissions(['a'], [])).toThrow(/live/);
  });

  it('sees a lost grant, a lost owner and a switched-off row rule', async () => {
    const sql = await readFile('scripts/db-permissions.sql', 'utf8');
    const db = new PGlite();
    const lines = async () => (await db.query<{ line: string }>(sql)).rows.map(row => row.line);
    try {
      await db.exec(`
        create role anon; create role authenticated; create role service_role; create role strandcue_mutator;
        create schema strandcue_private;
        create table public.item (id int);
        alter table public.item enable row level security;
        grant select on public.item to strandcue_mutator;
        create function strandcue_private.f() returns int language sql as 'select 1';
        alter function strandcue_private.f() owner to strandcue_mutator;
      `);
      const before = await lines();
      await db.exec(`
        revoke select on public.item from strandcue_mutator;
        grant insert on public.item to anon;
        alter function strandcue_private.f() owner to current_user;
        alter table public.item disable row level security;
      `);
      const { missing, extra } = diffPermissions(before, await lines());
      expect(missing).toContain('table|public.item|strandcue_mutator|SELECT');
      expect(missing).toContain('owner|strandcue_private.f()|strandcue_mutator|OWNS');
      expect(missing).toContain('rls|public.item|true|false');
      expect(extra).toContain('table|public.item|anon|INSERT');
    } finally { await db.close(); }
  }, 60_000);

  it('runs end to end through an installed supabase command', async () => {
    const bin = await mkdtemp(join(tmpdir(), 'fake-supabase-'));
    try {
      // The npm install is a .cmd shim on Windows and a script elsewhere.
      await writeFile(join(bin, 'rows.json'), '{"rows":[{"line":"a"}]}');
      await writeFile(join(bin, 'supabase.cmd'), '@type "%~dp0rows.json"\r\n');
      await writeFile(join(bin, 'supabase'), '#!/bin/sh\ncat "$(dirname "$0")/rows.json"\n');
      await chmod(join(bin, 'supabase'), 0o755);
      const env = { ...process.env };
      const path = Object.keys(env).find(key => key.toUpperCase() === 'PATH') ?? 'PATH';
      env[path] = bin + delimiter + env[path];
      const { stdout } = await promisify(execFile)(process.execPath, ['scripts/check-db-permissions.ts'], { env });
      expect(stdout).toContain('DB-PERMISSIONS-PASS');
    } finally { await rm(bin, { recursive: true, force: true }); }
  }, 60_000);
});
