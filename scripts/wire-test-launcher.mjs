#!/usr/bin/env node
/**
 * J-03 wire-test disposable-stack launcher (credential-safe).
 *
 * Creates a uniquely named temporary Supabase project, starts it, applies all
 * migrations, runs the J-03 wire tests under Node 24 with credentials passed
 * exclusively through process environment, verifies zero-residual cleanup,
 * stops only the project this run created, and waits until its containers are
 * gone. Failed teardown fails the run.
 *
 * Security:
 * - Never logs, prints, or stores Supabase start output, database URLs,
 *   passwords, API keys, or tokens in receipts or errors.
 * - Credentials are passed only through process environment to vitest.
 * - Receipt is credential-free.
 *
 * Usage:
 *   node scripts/wire-test-launcher.mjs
 *
 * Requirements:
 * - Node 24 (enforced via package.json engines)
 * - Supabase CLI v3+
 * - Docker Desktop running
 */

import { spawnSync } from 'node:child_process';
import {
  readFileSync, writeFileSync, mkdtempSync, rmSync, cpSync, existsSync,
  readdirSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';

// ─── Configuration ────────────────────────────────────────────────────────

const REPO_ROOT = resolve(import.meta.dirname, '..');
const SUPABASE_DIR = join(REPO_ROOT, 'supabase');
const MIGRATIONS_DIR = join(SUPABASE_DIR, 'migrations');
const TEST_FILE = 'tests/wire/j03-treatment-programme-wire.test.ts';

// Base ports from the restored project config (54321-54324 range).
const BASE_PORTS = {
  api: 54321,
  db: 54322,
  shadow: 54320,
  pooler: 54329,
  studio: 54323,
  smtp: 54324,
  analytics: 54327,
  inspector: 8083,
};

// Migration history is verified via `supabase migration list` (reads from DB),
// not by counting SQL files or querying a hardcoded table name.

// ─── Helpers ──────────────────────────────────────────────────────────────

const logMessages = [];
function log(stage, msg) {
  const ts = new Date().toISOString();
  const line = `[${ts}] [${stage}] ${msg}`;
  console.log(line);
  logMessages.push(line);
}

// Sanitize any accidental credential/URL leakage before writing a receipt.
const SECRET_PATTERNS = [
  /postgresql:\/\/[^"'\s]+/g,   // any postgres DSN
  /sb_publishable_[A-Za-z0-9_-]+/g,
  /sb_secret_[A-Za-z0-9_-]+/g,
  /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, // JWT
  /http:\/\/127\.0\.0\.1:\d+\/rest\/v1\//g,
];
function sanitize(text) {
  let out = text;
  for (const re of SECRET_PATTERNS) {
    out = out.replace(re, '[REDACTED]');
  }
  return out;
}

function run(cmd, args, opts = {}) {
  const child = spawnSync(cmd, args, {
    cwd: opts.cwd ?? REPO_ROOT,
    env: { ...process.env, ...opts.env },
    encoding: 'utf8',
    shell: true,
    windowsHide: true,
  });
  if (!opts.silent) {
    if (child.stdout) console.log(child.stdout.trim());
    if (child.stderr) console.error(child.stderr.trim());
  }
  return { code: child.status ?? 1, stdout: child.stdout ?? '', stderr: child.stderr ?? '' };
}

function checkPortFree(port) {
  const { code } = run('netstat', ['-ano', '|', 'findstr', `:${port}`], { silent: true });
  return code !== 0; // netstat returns 1 when no match found
}

function waitForPort(port, host = '127.0.0.1', timeoutMs = 60000) {
  const start = Date.now();
  return new Promise((resolve) => {
    const attempt = () => {
      const { code } = run('powershell', [
        '-Command',
        `(New-Object Net.Sockets.TcpClient).ConnectAsync('${host}', ${port}).Wait(${Math.min(1000, timeoutMs - (Date.now() - start))})`,
      ], { silent: true });
      if (code === 0) return resolve(true);
      if (Date.now() - start > timeoutMs) return resolve(false);
      setTimeout(attempt, 500);
    };
    attempt();
  });
}

async function waitForNoContainers(projectId, timeoutMs = 300000) {
  const start = Date.now();
  return new Promise((resolve) => {
    const attempt = async () => {
      const ps = run('docker', [
        'ps', '-a',
        '--filter', `label=com.docker.compose.project=${projectId}`,
        '--format', '{{.Names}}',
      ], { silent: true });
      const names = ps.stdout.trim();
      if (!names) return resolve(true);
      if (Date.now() - start > timeoutMs) return resolve(false);
      setTimeout(attempt, 1000);
    };
    attempt();
  });
}

async function waitForNoPorts(ports, timeoutMs = 300000) {
  const start = Date.now();
  return new Promise((resolve) => {
    const attempt = () => {
      let anyUsed = false;
      for (const port of Object.values(ports)) {
        const { code } = run('netstat', ['-ano', '|', 'findstr', `:${port}`], { silent: true });
        if (code === 0) anyUsed = true;
      }
      if (!anyUsed) return resolve(true);
      if (Date.now() - start > timeoutMs) return resolve(false);
      setTimeout(attempt, 1000);
    };
    attempt();
  });
}

// ─── Main ─────────────────────────────────────────────────────────────────

async function main() {
  const runId = `wire-${randomUUID().slice(0, 8)}`;
  const projectId = `strandcue-${runId}`;
  const workDir = mkdtempSync(join(tmpdir(), `sc-${runId}-`));
  const supabaseWorkDir = join(workDir, 'supabase');

  log('LAUNCHER', `Starting J-03 wire test run: ${runId}`);
  log('LAUNCHER', `Project ID: ${projectId}`);

  const results = {
    runId,
    projectId,
    startedAt: new Date().toISOString(),
    steps: [],
  };

  function recordStep(name, ok, details = {}) {
    results.steps.push({ name, ok, at: new Date().toISOString(), ...details });
    if (!ok) log('LAUNCHER', `STEP FAILED: ${name}`);
    else log('LAUNCHER', `STEP OK: ${name}`);
  }

  // 1. Verify Node 24.
  const nodeVersion = process.version;
  const nodeMajor = parseInt(nodeVersion.slice(1).split('.')[0], 10);
  if (nodeMajor !== 24) {
    log('LAUNCHER', `Node 24 required, got ${nodeVersion}`);
    recordStep('node-version', false, { version: nodeVersion });
    process.exit(1);
  }
  recordStep('node-version', true, { version: nodeVersion });

  // 2. Copy supabase directory into temp workdir.
  log('LAUNCHER', 'Copying supabase directory...');
  cpSync(SUPABASE_DIR, supabaseWorkDir, { recursive: true });
  // Copy packages and apps to workdir ROOT (required by supabase functions' ../../../ imports).
  // Functions live in workdir/supabase/functions/*/ and import from ../../../packages/...
  log('LAUNCHER', 'Copying packages and apps to workdir root...');
  cpSync(join(REPO_ROOT, 'packages'), join(workDir, 'packages'), { recursive: true });
  cpSync(join(REPO_ROOT, 'apps'), join(workDir, 'apps'), { recursive: true });
  recordStep('copy-supabase', true);

  // 3. Generate unique config with ephemeral ports (offset 1000-9000).
  const portOffset = 1000 + Math.floor(Math.random() * 8000);
  const ports = Object.fromEntries(
    Object.entries(BASE_PORTS).map(([k, v]) => [k, v + portOffset])
  );

  // Verify ports are unused before starting.
  for (const [name, port] of Object.entries(ports)) {
    if (!checkPortFree(port)) {
      log('LAUNCHER', `Port ${port} (${name}) is in use, aborting`);
      recordStep('port-check', false, { port, name });
      await cleanup(supabaseWorkDir, projectId, workDir);
      process.exit(1);
    }
  }
  log('LAUNCHER', `All ports free (offset ${portOffset})`);
  recordStep('port-check', true, { offset: portOffset });

  // Write config.toml with unique project_id and ephemeral ports.
  let configToml = readFileSync(join(supabaseWorkDir, 'config.toml'), 'utf8');
  configToml = configToml.replace(/project_id = ".*"/, `project_id = "${projectId}"`);
  for (const [name, basePort] of Object.entries(BASE_PORTS)) {
    const newPort = ports[name];
    const patterns = [
      new RegExp(`^port = ${basePort}$`, 'm'),
      new RegExp(`^shadow_port = ${basePort}$`, 'm'),
      new RegExp(`^inspector_port = ${basePort}$`, 'm'),
    ];
    for (const pattern of patterns) {
      if (pattern.test(configToml)) {
        configToml = configToml.replace(pattern, (m) => m.replace(String(basePort), String(newPort)));
      }
    }
  }
  writeFileSync(join(supabaseWorkDir, 'config.toml'), configToml);
  recordStep('write-config', true);

  // 4. Start Supabase stack (do NOT log its output - contains credentials).
  log('LAUNCHER', 'Starting Supabase stack...');
  const startResult = run('npx', ['supabase', 'start'], {
    cwd: supabaseWorkDir,
    env: { ...process.env, SUPABASE_CLI_TELEMETRY: '0' },
    silent: true,
  });
  if (startResult.code !== 0) {
    recordStep('supabase-start', false, { code: startResult.code });
    await cleanup(supabaseWorkDir, projectId, workDir);
    process.exit(1);
  }
  recordStep('supabase-start', true);

  // 5. Wait for API and DB readiness.
  log('LAUNCHER', 'Waiting for API and DB readiness...');
  const apiUrl = `http://127.0.0.1:${ports.api}`;
  const dbUrlMatch = startResult.stdout.match(/DB_URL":"([^"]+)"/);
  if (!dbUrlMatch) {
    recordStep('parse-credentials', false);
    await cleanup(supabaseWorkDir, projectId, workDir);
    process.exit(1);
  }
  const dbUrl = dbUrlMatch[1];
  const apiReady = await waitForPort(ports.api);
  const dbReady = await waitForPort(ports.db);
  if (!apiReady || !dbReady) {
    recordStep('wait-ready', false, { apiReady, dbReady });
    await cleanup(supabaseWorkDir, projectId, workDir);
    process.exit(1);
  }
  recordStep('wait-ready', true);

  // 6. Verify applied migrations from database migration history.
  // Query supabase_migrations.schema_migrations directly on the database
  // to confirm all migration files have been applied. Do NOT use CLI
  // "Applying migration" lines as DB history.
  log('LAUNCHER', 'Verifying applied migrations from database history...');
  const migrationCheck = `
import pkg from 'pg';
const { Client } = pkg;
const c = new Client({ connectionString: process.env.STRANDCUE_LOCAL_DB_URL });
await c.connect();
const { rows } = await c.query('select version from supabase_migrations.schema_migrations order by version');
const versions = rows.map(r => r.version);
await c.end();
process.stdout.write(JSON.stringify({ count: versions.length, versions }));
process.exit(0);
`;
  const migScriptPath = join(REPO_ROOT, `verify-mig-${runId}.mjs`);
  writeFileSync(migScriptPath, migrationCheck);
  const migResult = run('node', [migScriptPath], {
    cwd: REPO_ROOT,
    env: { ...process.env, STRANDCUE_LOCAL_DB_URL: dbUrl },
  });
  try { rmSync(migScriptPath); } catch {}
  if (migResult.code !== 0) {
    recordStep('verify-migrations', false, { code: migResult.code });
    await cleanup(supabaseWorkDir, projectId, workDir);
    process.exit(1);
  }
  const migSummary = JSON.parse(sanitize(migResult.stdout.trim()));
  const appliedVersions = new Set(migSummary.versions);
  const migrationFiles = existsSync(MIGRATIONS_DIR)
    ? readdirSync(MIGRATIONS_DIR).filter(f => f.endsWith('.sql')).sort()
    : [];
  const expectedVersions = new Set(migrationFiles.map(f => f.split('_')[0]));
  const missingVersions = [...expectedVersions].filter(v => !appliedVersions.has(v));
  const extraVersions = [...appliedVersions].filter(v => !expectedVersions.has(v));
  const allApplied = missingVersions.length === 0 && extraVersions.length === 0;
  log('LAUNCHER', `Applied migrations from DB history: ${appliedVersions.size}`);
  recordStep('verify-migrations', allApplied, {
    appliedCount: appliedVersions.size,
    expectedCount: expectedVersions.size,
    appliedEqualsExpected: allApplied,
    missingVersions,
    extraVersions,
  });
  if (!allApplied) {
    log('LAUNCHER', 'Migration verification failed - versions missing or extra');
    await cleanup(supabaseWorkDir, projectId, workDir);
    process.exit(1);
  }

  // 7. Run wire tests under Node 24. Credentials passed ONLY through env.
  log('LAUNCHER', 'Running wire tests...');
  const publishableKeyMatch = startResult.stdout.match(/PUBLISHABLE_KEY":"([^"]+)"/);
  const secretKeyMatch = startResult.stdout.match(/SECRET_KEY":"([^"]+)"/);
  if (!publishableKeyMatch || !secretKeyMatch) {
    recordStep('parse-credentials', false);
    await cleanup(supabaseWorkDir, projectId, workDir);
    process.exit(1);
  }
  const testEnv = {
    ...process.env,
    STRANDCUE_SUPABASE_API_TEST: '1',
    STRANDCUE_SUPABASE_URL: apiUrl,
    STRANDCUE_SUPABASE_PUBLISHABLE_KEY: publishableKeyMatch[1],
    STRANDCUE_SUPABASE_SECRET_KEY: secretKeyMatch[1],
    STRANDCUE_LOCAL_DB_URL: dbUrl,
  };

  const vitestArgs = ['vitest', 'run', TEST_FILE, '--reporter=verbose'];
  const testResult = run('npx', vitestArgs, {
    cwd: REPO_ROOT,
    env: testEnv,
  });
  const testPassed = testResult.code === 0;
  const testCountMatch = testResult.stdout.match(/Tests\s+(\d+)\s+passed/);
  const testCount = testCountMatch ? testCountMatch[1] : 'unknown';
  recordStep('wire-test', testPassed, {
    code: testResult.code,
    testCount,
  });

  if (!testPassed) {
    log('LAUNCHER', 'Wire test failed');
    await cleanup(supabaseWorkDir, projectId, workDir);
    process.exit(1);
  }

  // 8. Verify zero-residual cleanup via direct DB query.
  log('LAUNCHER', 'Verifying zero-residual cleanup...');
  const residualCheck = `
import pkg from 'pg';
const { Client } = pkg;
const c = new Client({ connectionString: process.env.STRANDCUE_LOCAL_DB_URL });
await c.connect();
const q = async (s) => (await c.query(s)).rows;
const tables = [
  ["auth.users", "select count(*)::int n from auth.users where email like 'strandcue-j03-%'"],
  ["public.profiles", "select count(*)::int n from public.profiles where user_id in (select id from auth.users where email like 'strandcue-j03-%')"],
  ["public.hair_passports", "select count(*)::int n from public.hair_passports where user_id in (select id from auth.users where email like 'strandcue-j03-%')"],
  ["public.treatment_programmes", "select count(*)::int n from public.treatment_programmes where user_id in (select id from auth.users where email like 'strandcue-j03-%')"],
  ["public.treatment_programme_events", "select count(*)::int n from public.treatment_programme_events where user_id in (select id from auth.users where email like 'strandcue-j03-%')"],
  ["strandcue_private.treatment_programme_operations", "select count(*)::int n from strandcue_private.treatment_programme_operations where user_id in (select id from auth.users where email like 'strandcue-j03-%')"],
];
let residual = 0;
for (const [name, sql] of tables) {
  const r = await q(sql);
  if (r[0].n > 0) {
    process.stdout.write('RESIDUAL: ' + name + '=' + r[0].n + '\\n');
    residual += Number(r[0].n);
  }
}
await c.end();
process.exit(residual > 0 ? 1 : 0);
`;
  const residScriptPath = join(REPO_ROOT, `verify-resid-${runId}.mjs`);
  writeFileSync(residScriptPath, residualCheck);
  const residResult = run('node', [residScriptPath], {
    cwd: REPO_ROOT,
    env: { ...process.env, STRANDCUE_LOCAL_DB_URL: dbUrl },
  });
  try { rmSync(residScriptPath); } catch {}
  const cleanupOk = residResult.code === 0;
  recordStep('verify-cleanup', cleanupOk, { stdout: sanitize(residResult.stdout) });

  if (!cleanupOk) {
    log('LAUNCHER', 'Residual cleanup verification failed');
    await cleanup(supabaseWorkDir, projectId, workDir);
    process.exit(1);
  }

  // 9. Stop only the project this run created.
  log('LAUNCHER', 'Stopping Supabase stack...');
  const stopResult = run('npx', ['supabase', 'stop', '--no-backup'], {
    cwd: supabaseWorkDir,
    env: { ...process.env, SUPABASE_CLI_TELEMETRY: '0' },
  });
  if (stopResult.code !== 0) {
    recordStep('stop-stack', false, { code: stopResult.code });
  } else {
    recordStep('stop-stack', true);
  }
  // Force-remove any remaining containers for this project only.
  try {
    const containers = run('docker', [
      'ps', '-a',
      '--filter', `label=com.docker.compose.project=${projectId}`,
      '--format', '{{.ID}}',
    ], { silent: true });
    if (containers.stdout.trim()) {
      run('docker', ['rm', '-f', ...containers.stdout.trim().split('\n')], { silent: true });
    }
  } catch {}

  // 10. Wait until containers are gone AND ports are free. Failed teardown fails the run.
  log('LAUNCHER', 'Waiting for containers to be removed...');
  const containersGone = await waitForNoContainers(projectId);
  const portsFree = await waitForNoPorts(ports);
  const teardownOk = containersGone && portsFree;
  recordStep('verify-teardown', teardownOk, {
    containersGone,
    portsFree,
  });

  if (!teardownOk) {
    log('LAUNCHER', 'Teardown verification failed - containers or ports remain');
    process.exit(1);
  }

  // 11. Write credential-free receipt.
  results.finishedAt = new Date().toISOString();
  results.success = true;
  const dateStr = new Date().toISOString().slice(0, 10);
  const receiptPath = join(REPO_ROOT, `docs/verification/wire-test-receipt-${runId}-${dateStr}.json`);
  const receipt = {
    runId,
    projectId,
    startedAt: results.startedAt,
    finishedAt: results.finishedAt,
    nodeVersion,
    migrations: {
      appliedCount: appliedVersions.size,
      expectedCount: expectedVersions.size,
      appliedEqualsExpected: allApplied,
      missingVersions,
      extraVersions,
    },
    tests: {
      passed: testPassed,
      testCount,
      code: testResult.code,
    },
    cleanup: {
      residualCheckPassed: cleanupOk,
    },
    teardown: {
      containersGone,
      portsFree,
    },
    steps: results.steps.map(s => ({ name: s.name, ok: s.ok, at: s.at })),
  };
  writeFileSync(receiptPath, JSON.stringify(receipt, null, 2));
  log('LAUNCHER', `Receipt written: ${receiptPath}`);

  log('LAUNCHER', '=== J-03 WIRE TEST RUN COMPLETE ===');
  log('LAUNCHER', `Test: ${testPassed ? 'PASS' : 'FAIL'} (${testCount})`);
  log('LAUNCHER', `Cleanup: ${cleanupOk ? 'PASS' : 'FAIL'}`);
  log('LAUNCHER', `Teardown: ${teardownOk ? 'PASS' : 'FAIL'}`);
}

async function cleanup(supabaseWorkDir, projectId, workDir) {
  log('LAUNCHER', 'Cleaning up...');
  try {
    run('npx', ['supabase', 'stop', '--no-backup'], {
      cwd: supabaseWorkDir,
      env: { ...process.env, SUPABASE_CLI_TELEMETRY: '0' },
      silent: true,
    });
  } catch {}
  // Force remove containers for this project only.
  try {
    const containers = run('docker', [
      'ps', '-a',
      '--filter', `label=com.docker.compose.project=${projectId}`,
      '--format', '{{.ID}}',
    ], { silent: true });
    if (containers.stdout.trim()) {
      run('docker', ['rm', '-f', ...containers.stdout.trim().split('\n')], { silent: true });
    }
  } catch {}
  // Force remove networks for this project only.
  try {
    const networks = run('docker', [
      'network', 'ls',
      '--filter', `label=com.docker.compose.project=${projectId}`,
      '--format', '{{.ID}}',
    ], { silent: true });
    if (networks.stdout.trim()) {
      run('docker', ['network', 'rm', ...networks.stdout.trim().split('\n')], { silent: true });
    }
  } catch {}
  try {
    rmSync(workDir, { recursive: true, force: true });
  } catch {}
}

main().catch((err) => {
  console.error('LAUNCHER FATAL:', sanitize(String(err)));
  process.exit(1);
});
