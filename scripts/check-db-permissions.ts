/**
 * Compares the linked database's permissions with a local one built from the
 * migrations. Read-only on both. Run `supabase start` and `supabase db reset`
 * on the released commit first, so the local side is what the migrations say.
 */
import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import { diffPermissions, parseQueryLines } from './db-permissions.ts';

const run = promisify(exec);
const SHOWN = 20;

async function read(target: '--local' | '--linked'): Promise<string[]> {
  // Through the shell so the Windows .cmd install is found; every part of the command is fixed text.
  const { stdout } = await run(`supabase db query ${target} -f scripts/db-permissions.sql --output-format json`,
    { maxBuffer: 32 * 1024 * 1024, timeout: 180_000 });
  return parseQueryLines(stdout);
}

async function check(): Promise<void> {
  const { missing, extra } = diffPermissions(await read('--local'), await read('--linked'));
  if (!missing.length && !extra.length) {
    console.log('DB-PERMISSIONS-PASS (linked database matches the local migrations)');
    return;
  }
  for (const [label, lines] of [['Missing on the linked database', missing], ['Not given by the migrations', extra]] as const) {
    console.error(`${label}: ${lines.length}`);
    for (const line of lines.slice(0, SHOWN)) console.error(`  ${line}`);
    if (lines.length > SHOWN) console.error(`  ...and ${lines.length - SHOWN} more`);
  }
  process.exitCode = 1;
}

check().catch(error => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
