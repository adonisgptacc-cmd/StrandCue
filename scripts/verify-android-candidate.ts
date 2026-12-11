import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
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
export function parseCandidateExpectation(value: unknown): AndroidArtifactExpectation {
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
  if (incomplete.length > 0) throw new Error(`CANDIDATE_IDENTITY_INCOMPLETE:${incomplete.join(',')}`);
  return {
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
    expected = parseCandidateExpectation(JSON.parse(readIdentity(identityPath)));
  } catch (error) {
    const code = error instanceof Error && /^CANDIDATE_IDENTITY_(?:INVALID|INCOMPLETE(?::[a-zA-Z0-9,]+)?)$/.test(error.message)
      ? error.message
      : 'CANDIDATE_IDENTITY_INVALID';
    return { exitCode: 2, stdout: '', stderr: `ANDROID-CANDIDATE-HOLD:${code}\n` };
  }
  return verifyAndroidArtifactCli(apkPath, env, dependencies, expected);
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : '';
if (invokedPath && invokedPath === resolve(fileURLToPath(import.meta.url))) {
  const result = verifyAndroidCandidateCli(process.argv[2], process.argv[3], process.env);
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  process.exitCode = result.exitCode;
}
