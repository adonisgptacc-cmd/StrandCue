import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SPRINT_SOURCE_SHA } from './android-local-preflight.ts';
import {
  verifyAndroidArtifactCli,
  type AndroidArtifactCliDependencies,
  type AndroidArtifactCliResult,
  type AndroidArtifactExpectation,
} from './verify-android-artifact.ts';

/**
 * The candidate CLI holds no artifact identity of its own. The caller supplies an explicit identity record as a JSON
 * file (second argument); the historical 4b40d6b identity lives only in the test fixture. The record must carry a
 * nonempty native-library list and a well-formed apkSha256: an omitted or malformed value fails closed as
 * CANDIDATE_IDENTITY_INCOMPLETE before the APK is inspected. The legacy and internal callers are unaffected.
 */
export interface CandidateExpectationCliDependencies extends AndroidArtifactCliDependencies {
  readIdentity?: (path: string) => string;
}

const requiredStringFields = [
  'packageName', 'sourceCommit', 'inputApkSha256', 'nativeManifestSha256', 'versionName', 'expectedVersionCode', 'signerSha256',
] as const;

/** A well-formed SHA-256: sixty-four hexadecimal digits, matching the shared verifier's normalization. */
const sha256Pattern = /^[a-f0-9]{64}$/i;

/** Validates an explicit identity record and returns the expectation the shared verifier consumes. */
export function parseCandidateExpectation(value: unknown, sprint = false): AndroidArtifactExpectation {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('CANDIDATE_IDENTITY_INVALID');
  }
  const record = value as Record<string, unknown>;
  const incomplete: string[] = requiredStringFields.filter((field) => typeof record[field] !== 'string' || (record[field] as string).trim() === '');
  if (!Array.isArray(record.abis) || record.abis.length === 0
    || !record.abis.every((abi) => typeof abi === 'string' && abi !== '')) {
    incomplete.push('abis');
  }
  if (typeof record.signerCount !== 'number' || !Number.isSafeInteger(record.signerCount) || record.signerCount < 1) {
    incomplete.push('signerCount');
  }
  if (!Array.isArray(record.nativeLibraryNames) || record.nativeLibraryNames.length === 0
    || !record.nativeLibraryNames.every((name) => typeof name === 'string' && name !== '')) {
    incomplete.push('nativeLibraryNames');
  }
  if (typeof record.apkSha256 !== 'string' || !sha256Pattern.test(record.apkSha256.trim())) {
    incomplete.push('apkSha256');
  }
  const bundleSha256 = typeof record.bundleSha256 === 'string' ? record.bundleSha256.trim().toLowerCase() : '';
  const isSprintSource = typeof record.sourceCommit === 'string' && record.sourceCommit.toLowerCase() === SPRINT_SOURCE_SHA;
  if ((sprint || isSprintSource) && !sha256Pattern.test(bundleSha256)) incomplete.push('bundleSha256');
  if (incomplete.length > 0) throw new Error(`CANDIDATE_IDENTITY_INCOMPLETE:${incomplete.join(',')}`);
  if (sprint && !isSprintSource) {
    throw new Error('SPRINT_SOURCE_MISMATCH');
  }
  return {
    ...(isSprintSource ? { releaseBundleSha256: bundleSha256 } : {}),
    packageName: record.packageName as string,
    sourceCommit: record.sourceCommit as string,
    inputApkSha256: record.inputApkSha256 as string,
    abis: record.abis as string[],
    nativeManifestSha256: record.nativeManifestSha256 as string,
    versionName: record.versionName as string,
    expectedVersionCode: record.expectedVersionCode as string,
    signerCount: record.signerCount as number,
    signerSha256: record.signerSha256 as string,
    nativeLibraryNames: record.nativeLibraryNames as string[],
    apkSha256: record.apkSha256 as string,
  };
}

export function verifyAndroidCandidateCli(
  apkPath: string | undefined,
  identityPath: string | undefined,
  env: Partial<NodeJS.ProcessEnv> = process.env,
  dependencies: CandidateExpectationCliDependencies = {},
  sprint = false,
): AndroidArtifactCliResult {
  if (!apkPath) {
    return { exitCode: 2, stdout: '', stderr: 'ANDROID-ARTIFACT-HOLD:APK_PATH_REQUIRED\n' };
  }
  if (!identityPath) {
    return { exitCode: 2, stdout: '', stderr: 'ANDROID-CANDIDATE-HOLD:IDENTITY_REQUIRED\n' };
  }
  let expected: AndroidArtifactExpectation;
  try {
    const readIdentity = dependencies.readIdentity ?? ((path: string) => readFileSync(path, 'utf8'));
    expected = parseCandidateExpectation(JSON.parse(readIdentity(identityPath)), sprint);
  } catch (error) {
    const code = error instanceof Error && /^(?:SPRINT_SOURCE_MISMATCH|CANDIDATE_IDENTITY_(?:INVALID|INCOMPLETE(?::[a-zA-Z0-9,]+)?))$/.test(error.message)
      ? error.message
      : 'CANDIDATE_IDENTITY_INVALID';
    return { exitCode: 2, stdout: '', stderr: `ANDROID-CANDIDATE-HOLD:${code}\n` };
  }
  return verifyAndroidArtifactCli(apkPath, env, dependencies, expected);
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : '';
if (invokedPath && invokedPath === resolve(fileURLToPath(import.meta.url))) {
  const [apkPath, identityPath, mode, ...extra] = process.argv.slice(2);
  const result = extra.length > 0 || (mode !== undefined && mode !== '--sprint')
    ? { exitCode: 2, stdout: '', stderr: 'ANDROID-CANDIDATE-HOLD:CLI_ARGUMENT\n' }
    : verifyAndroidCandidateCli(apkPath, identityPath, process.env, {}, mode === '--sprint');
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  process.exitCode = result.exitCode;
}
