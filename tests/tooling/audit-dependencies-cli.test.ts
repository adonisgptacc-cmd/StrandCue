import { afterEach, describe, expect, it, vi } from 'vitest';

const cleanReport = JSON.stringify({ auditReportVersion: 2, vulnerabilities: {} });

// The gate reads the production exception registry from disk. These boundary
// tests pin HOLD behaviour with a self-contained stale fixture instead of live
// registry content, so retiring or renewing a real exception cannot flip them:
// the fixture is permanently expired relative to the runtime clock
// (EXCEPTION-DATE) and never observed in the mocked clean reports
// (EXCEPTION-STALE).
const dayMs = 24 * 60 * 60 * 1000;
const isoDaysAgo = (days: number) => new Date(Date.now() - days * dayMs).toISOString().slice(0, 10);
const STALE_ROOT_EXCEPTION = [{
  advisoryId: 'GHSA-g3hv-75wg-m249',
  packages: [
    { path: ['@expo/fingerprint', 'minimatch'], surfaces: ['android', 'production', 'web'] },
    { path: ['expo', '@expo/fingerprint', 'minimatch'], surfaces: ['android', 'production', 'web'] },
    { path: ['minimatch'], surfaces: ['android', 'production', 'web'] },
  ],
  severity: 'moderate',
  reachable: 'uncertain',
  assessment: 'Fixture entry: expired relative to the runtime clock.',
  mitigation: 'Fixture entry: the mocked audit reports are clean, so the advisory is unobserved.',
  owner: 'Fixture owner',
  approvedOn: isoDaysAgo(44),
  reviewOn: isoDaysAgo(16),
  expiresOn: isoDaysAgo(2),
  upgradePath: 'Fixture entry: none.',
}];

type Scenario = {
  config?: unknown;
  metadata?: 'directory' | 'symlink' | 'missing' | 'denied';
  target?: string;
  symlinkEntry?: boolean;
  missingCandidate?: boolean;
  npmPath?: string;
  auditOutput?: unknown;
  auditError?: number;
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.doUnmock('node:fs/promises');
  vi.doUnmock('node:child_process');
  vi.resetModules();
});

// Only I/O boundaries are replaced. Manifest inventory, surface classification,
// exception scoping and policy evaluation all execute their real implementations.
async function runGate(scenario: Scenario = {}) {
  const fs = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises');
  vi.doMock('node:fs/promises', () => ({
    ...fs,
    lstat: async (path: URL) => {
      if (path.pathname.endsWith(scenario.target ?? '/apps/mobile/app.json')) {
        if (scenario.metadata === 'missing' || scenario.metadata === 'denied') {
          throw Object.assign(new Error('fixture I/O failure'), {
            code: scenario.metadata === 'missing' ? 'ENOENT' : 'EACCES',
          });
        }
        if (scenario.metadata) return {
          isFile: () => scenario.metadata !== 'directory',
          isSymbolicLink: () => scenario.metadata === 'symlink',
        };
      }
      if (scenario.missingCandidate && path.pathname.endsWith('/packages/no-manifest/package.json')) {
        throw Object.assign(new Error('absent optional manifest'), { code: 'ENOENT' });
      }
      return fs.lstat(path);
    },
    readFile: async (path: URL, encoding: 'utf8') => {
      if (path.pathname.endsWith('/docs/verification/dependency-advisory-exceptions.json')) {
        return JSON.stringify(STALE_ROOT_EXCEPTION);
      }
      if ('config' in scenario && path.pathname.endsWith('/apps/mobile/app.json')) {
        return JSON.stringify(scenario.config);
      }
      return fs.readFile(path, encoding);
    },
    readdir: async (path: URL, options: { withFileTypes: true }) => {
      const entries = await fs.readdir(path, options);
      if (!path.pathname.endsWith('/packages/')) return entries;
      return [...entries, {
        name: 'no-manifest',
        isDirectory: () => Boolean(scenario.missingCandidate),
        isSymbolicLink: () => Boolean(scenario.symlinkEntry),
      }];
    },
  }));
  vi.doMock('node:child_process', () => ({
    execFile: (
      _executable: string,
      _args: string[],
      _options: unknown,
      callback: (error: { code: number } | null, stdout: unknown) => void,
    ) => callback(
      scenario.auditError ? { code: scenario.auditError } : null,
      'auditOutput' in scenario ? scenario.auditOutput : cleanReport,
    ),
  }));
  vi.stubEnv('npm_execpath', scenario.npmPath ?? 'fixture-npm');
  const stdout: string[] = [];
  const stderr: string[] = [];
  vi.spyOn(process.stdout, 'write').mockImplementation(chunk => { stdout.push(String(chunk)); return true; });
  vi.spyOn(process.stderr, 'write').mockImplementation(chunk => { stderr.push(String(chunk)); return true; });
  const previousExitCode = process.exitCode;
  try {
    vi.resetModules();
    await import('../../scripts/audit-dependencies-cli.ts');
    return { exitCode: process.exitCode, stdout: stdout.join(''), stderr: stderr.join('') };
  } finally {
    process.exitCode = previousExitCode;
  }
}

describe('dependency audit CLI boundary handling', () => {
  it('includes both isolated runner lockfiles in the reviewed gate', async () => {
    const result = await runGate();
    const hold = JSON.parse(result.stdout);
    expect(hold.trees.map((tree: { id: string }) => tree.id)).toEqual([
      'root', 'workers/account-deletion/package.json',
      'tools/eas-runner/package.json', 'tools/mutation-runner/package.json',
    ]);
  });

  it('reports zero reviewed worker advisories when only the root has stale exceptions', async () => {
    const result = await runGate({ missingCandidate: true });
    expect(result.exitCode).toBe(1);
    const hold = JSON.parse(result.stdout);
    expect(hold.status).toBe('DEPENDENCY-POLICY-HOLD');
    expect(hold.trees[0].findingCodes).toContain('EXCEPTION-STALE');
    expect(hold.trees[0].summary.reviewedAdvisories).toBeGreaterThan(0);
    expect(hold.trees[1]).toMatchObject({
      id: 'workers/account-deletion/package.json',
      status: 'PASS',
      findingCount: 0,
      summary: { critical: 0, high: 0, moderate: 0, reviewedAdvisories: 0 },
    });
    expect(result.stderr).toBe('');
  });

  it.each([
    null, {}, { expo: null }, { expo: {} },
    { expo: { platforms: 'android' } }, { expo: { platforms: [] } },
    { expo: { platforms: ['ios'] } }, { expo: { platforms: ['android', 'android'] } },
  ])('fails closed for malformed runtime configuration %j', async config => {
    const result = await runGate({ config });
    expect(result.exitCode).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('DEPENDENCY-POLICY-ERROR');
  });

  it.each<Scenario>([
    { metadata: 'directory' }, { metadata: 'symlink' }, { metadata: 'missing' },
    { metadata: 'denied', target: '/packages/domain/package.json' },
    { metadata: 'missing', target: '/workers/account-deletion/package.json' },
    { metadata: 'missing', target: '/tools/eas-runner/package.json' },
    { metadata: 'symlink', target: '/tools/eas-runner/package-lock.json' },
    { metadata: 'denied', target: '/docs/verification/eas-runner-advisory-review.json' },
    { metadata: 'missing', target: '/tools/mutation-runner/package.json' },
    { metadata: 'directory', target: '/tools/mutation-runner/package-lock.json' },
    { metadata: 'symlink', target: '/docs/verification/mutation-runner-advisory-review.json' },
    { symlinkEntry: true }, { npmPath: '   ' },
    { auditOutput: '' }, { auditOutput: undefined }, { auditOutput: 'invalid json' },
    { auditOutput: '{}' }, { auditError: 1 }, { auditError: 2 },
  ])('fails closed at an unsafe or unavailable I/O boundary %j', async scenario => {
    const result = await runGate(scenario);
    expect(result.exitCode).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toBe('DEPENDENCY-POLICY-ERROR Dependency audit could not be executed or parsed.\n');
  });
});
