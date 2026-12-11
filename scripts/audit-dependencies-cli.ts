import { execFile } from 'node:child_process';
import { lstat, readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { auditRunnerDependencyPolicy, summarizeRunnerDependencyAudit } from './runner-dependency-policy.ts';
import {
  auditDependencyPolicy,
  countDependencyVulnerabilities,
  scopeExceptionRegistryToReport,
  summarizeDependencyAudit,
  type DependencyAuditSummary,
  type DependencyFinding,
} from './dependency-policy.ts';
import {
  standaloneManifestPathSchema,
  validateWorkspaceManifestPaths,
  workspaceManifestCandidates,
  workspaceManifestGlobs,
} from './workspace-manifests.ts';

const MAX_AUDIT_OUTPUT_BYTES = 20 * 1024 * 1024;

/**
 * Committed npm trees outside the npm workspaces that the gate audits. Each one
 * is declared here explicitly and read from its own real manifest, because the
 * worker is not (and must not become) an npm workspace: `workers/*` is outside
 * the root `workspaces` patterns, so it cannot be derived from the workspace
 * inventory the way a `apps/*` or `packages/*` tree is.
 */
const standaloneTreeManifestPaths = ['workers/account-deletion/package.json'];
const runnerNames = ['eas', 'mutation'] as const;

type NpmAuditExecution = {
  exitCode: 0 | 1;
  output: string;
};

type AuditedTree = {
  id: string;
  manifestPath: string;
  directory: string;
  context: unknown;
};

type TreeResult = {
  id: string;
  manifestPath: string;
  summary: DependencyAuditSummary | undefined;
  findings: DependencyFinding[];
};

function runNpmAudit(directory?: string): Promise<NpmAuditExecution> {
  const npmExecPath = process.env.npm_execpath;
  if (!npmExecPath?.trim()) {
    return Promise.reject(new Error('npm CLI path is unavailable'));
  }

  return new Promise((resolve, reject) => {
    execFile(
      process.execPath,
      [npmExecPath, 'audit', '--include=dev', '--json'],
      {
        encoding: 'utf8',
        maxBuffer: MAX_AUDIT_OUTPUT_BYTES,
        windowsHide: true,
        ...(directory === undefined ? {} : { cwd: directory }),
      },
      (error, stdout) => {
        const output = typeof stdout === 'string' ? stdout : '';
        if (!error || error.code === 1) {
          if (output.trim()) {
            resolve({ exitCode: error ? 1 : 0, output });
          } else {
            reject(new Error('npm audit returned no JSON'));
          }
          return;
        }

        reject(new Error('npm audit execution failed'));
      },
    );
  });
}

async function readExceptionRegistry(): Promise<unknown> {
  const registryUrl = new URL(
    '../docs/verification/dependency-advisory-exceptions.json',
    import.meta.url,
  );
  return JSON.parse(await readFile(registryUrl, 'utf8')) as unknown;
}

async function readJson(relativePath: string): Promise<unknown> {
  return JSON.parse(await readFile(new URL(relativePath, import.meta.url), 'utf8')) as unknown;
}

function isMissingFile(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT';
}

async function readRegularJson(
  fileUrl: URL,
  optional = false,
): Promise<unknown | undefined> {
  try {
    const metadata = await lstat(fileUrl);
    if (!metadata.isFile() || metadata.isSymbolicLink()) {
      throw new Error('Workspace metadata must be a regular file');
    }
    return JSON.parse(await readFile(fileUrl, 'utf8')) as unknown;
  } catch (error) {
    if (optional && isMissingFile(error)) return undefined;
    throw error;
  }
}

function readRuntimePlatforms(appConfig: unknown): ('android' | 'web')[] {
  if (!appConfig || typeof appConfig !== 'object' || !('expo' in appConfig)) {
    throw new Error('Expo runtime surface configuration is unavailable');
  }
  const expo = appConfig.expo;
  if (!expo || typeof expo !== 'object' || !('platforms' in expo)) {
    throw new Error('Expo runtime surface configuration is unavailable');
  }
  const platforms = expo.platforms;
  if (!Array.isArray(platforms)
    || platforms.length === 0
    || platforms.some(platform => platform !== 'android' && platform !== 'web')
    || new Set(platforms).size !== platforms.length) {
    throw new Error('Expo runtime surface configuration is invalid');
  }
  return [...platforms];
}

async function readDependencySurfaceContext(): Promise<unknown> {
  const repositoryUrl = new URL('../', import.meta.url);
  const root = await readJson('../package.json');
  const workspaceRoots = workspaceManifestGlobs(root)
    .map(pattern => pattern.split('/')[0]);
  const directoryNamesByRoot: Record<string, string[]> = {};
  const discoveredManifests = new Map<string, unknown>();

  for (const workspaceRoot of workspaceRoots) {
    const entries = await readdir(new URL(`${workspaceRoot}/`, repositoryUrl), {
      withFileTypes: true,
    });
    for (const entry of [...entries].sort((left, right) => left.name.localeCompare(right.name))) {
      if (entry.isSymbolicLink()) {
        throw new Error('Workspace roots cannot contain symbolic links');
      }
      if (entry.isDirectory()) {
        directoryNamesByRoot[workspaceRoot] = [
          ...(directoryNamesByRoot[workspaceRoot] ?? []),
          entry.name,
        ];
      }
    }
  }

  const candidates = workspaceManifestCandidates(root, directoryNamesByRoot);
  await Promise.all(candidates.map(async manifestPath => {
    const manifest = await readRegularJson(
      new URL(manifestPath, repositoryUrl),
      true,
    );
    if (manifest !== undefined) discoveredManifests.set(manifestPath, manifest);
  }));

  const workspaceManifestPaths = validateWorkspaceManifestPaths(
    root,
    [...discoveredManifests.keys()],
  );
  const workspaces = await Promise.all(workspaceManifestPaths.map(async path => {
    const manifest = discoveredManifests.get(path);
    if (manifest === undefined) throw new Error('Workspace manifest inventory changed');
    if (!path.startsWith('apps/')) return { path, manifest };

    const appConfigPath = path.replace(/package\.json$/, 'app.json');
    const appConfig = await readRegularJson(new URL(appConfigPath, repositoryUrl));
    return { path, manifest, runtimePlatforms: readRuntimePlatforms(appConfig) };
  }));

  return {
    root,
    workspaceManifestPaths,
    workspaces,
  };
}

async function readStandaloneTree(manifestPath: string): Promise<AuditedTree> {
  if (!standaloneManifestPathSchema.safeParse(manifestPath).success) {
    throw new Error('Declared dependency tree is not a supported standalone manifest root');
  }

  const repositoryUrl = new URL('../', import.meta.url);
  const manifest = await readRegularJson(new URL(manifestPath, repositoryUrl));
  if (manifest === undefined) throw new Error('Declared dependency tree manifest is unavailable');
  const directoryPath = manifestPath.slice(0, manifestPath.lastIndexOf('/'));

  return {
    id: manifestPath,
    manifestPath,
    directory: fileURLToPath(new URL(`${directoryPath}/`, repositoryUrl)),
    context: { manifestPath, manifest },
  };
}

function parseAuditReport(execution: NpmAuditExecution): unknown {
  const report = JSON.parse(execution.output) as unknown;
  const vulnerabilityCount = countDependencyVulnerabilities(report);
  if (vulnerabilityCount === undefined
    || (execution.exitCode === 1 && vulnerabilityCount === 0)) {
    throw new Error('npm audit exit status does not match a supported report');
  }
  return report;
}

async function main(): Promise<void> {
  try {
    const rootExecution = await runNpmAudit();
    const rootReport = parseAuditReport(rootExecution);
    const [exceptions, surfaceContext, standaloneTrees] = await Promise.all([
      readExceptionRegistry(),
      readDependencySurfaceContext(),
      Promise.all(standaloneTreeManifestPaths.map(readStandaloneTree)),
    ]);
    const today = new Date().toISOString().slice(0, 10);

    // The workspace root keeps the whole registry and the real root surface
    // context, so its evaluation and summary are unchanged by the added tree.
    const trees: TreeResult[] = [{
      id: 'root',
      manifestPath: 'package.json',
      summary: summarizeDependencyAudit(rootReport, exceptions),
      findings: auditDependencyPolicy(rootReport, exceptions, today, surfaceContext),
    }];

    for (const tree of standaloneTrees) {
      const report = parseAuditReport(await runNpmAudit(tree.directory));
      const treeExceptions = scopeExceptionRegistryToReport(exceptions, report);
      trees.push({
        id: tree.id,
        manifestPath: tree.manifestPath,
        summary: summarizeDependencyAudit(report, treeExceptions),
        findings: auditDependencyPolicy(
          report,
          treeExceptions,
          today,
          tree.context,
        ),
      });
    }

    // Isolated executable CI tooling has a separate exact-lock review policy;
    // it must never inherit the application policy's build-only exceptions.
    for (const name of runnerNames) {
      const manifestPath = `tools/${name}-runner/package.json`;
      const directory = fileURLToPath(new URL(`../tools/${name}-runner/`, import.meta.url));
      await readRegularJson(new URL(`../${manifestPath}`, import.meta.url));
      const lockUrl = new URL(`../tools/${name}-runner/package-lock.json`, import.meta.url);
      await readRegularJson(lockUrl);
      const lockSource = await readFile(lockUrl, 'utf8');
      // Production always reads the trusted on-disk runner review file. No
      // environment variable or test fixture can substitute it here.
      const review = await readRegularJson(new URL(
        `../docs/verification/${name}-runner-advisory-review.json`, import.meta.url,
      ));
      const report = parseAuditReport(await runNpmAudit(directory));
      trees.push({
        id: manifestPath, manifestPath,
        summary: summarizeRunnerDependencyAudit(report, review),
        findings: auditRunnerDependencyPolicy(report, review, manifestPath, lockSource, today),
      });
    }

    const findings = trees.flatMap(tree => tree.findings);
    const rootSummary = trees[0].summary;

    if (findings.length > 0 || !rootSummary) {
      process.stdout.write(`${JSON.stringify({
        status: 'DEPENDENCY-POLICY-HOLD',
        findingCount: findings.length || 1,
        findingCodes: findings.length > 0
          ? [...new Set(findings.map(({ code }) => code))]
          : ['AUDIT-SCHEMA'],
        summary: rootSummary,
        trees: trees.map(tree => ({
          id: tree.id,
          manifestPath: tree.manifestPath,
          status: tree.findings.length > 0 ? 'HOLD' : 'PASS',
          findingCount: tree.findings.length,
          findingCodes: [...new Set(tree.findings.map(({ code }) => code))],
          summary: tree.summary,
        })),
      })}\n`);
      process.exitCode = 1;
      return;
    }

    process.stdout.write(`DEPENDENCY-POLICY-SUMMARY ${JSON.stringify(rootSummary)}\n`);
    process.stdout.write(`DEPENDENCY-POLICY-TREES ${JSON.stringify(trees)}\n`);
    process.stdout.write('DEPENDENCY-POLICY-PASS\n');
    process.exitCode = 0;
  } catch {
    // Fail closed with a fixed, redactable line: internal error details
    // (paths, targets, untrusted audit content) never reach the output.
    process.stderr.write('DEPENDENCY-POLICY-ERROR Dependency audit could not be executed or parsed.\n');
    process.exitCode = 1;
  }
}

await main();
