import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface AndroidArtifactMetadata {
  packageName: string | null;
  versionName: string | null;
  versionCode: string | null;
  sourceCommit: string | null;
  inputApkSha256: string | null;
  abi: string[];
  nativeManifestSha256?: string | null;
  signerCount: number | null;
  signerSha256: string | null;
  apkSha256: string | null;
  sourceReceiptPresent: boolean;
  parseErrors: string[];
  extractNativeLibs?: boolean | null;
  nativeZipEntries?: AndroidNativeZipEntry[];
}

export interface AndroidNativeZipEntry { name: string; compressionMethod: number; dataOffset: number }

export interface AndroidNativeLibrary {
  name: string;
  machine: string;
  needed: string[];
}

export type AndroidNativeManifest = Record<string, AndroidNativeLibrary[]>;

export interface AndroidArtifactExpectation {
  packageName: string;
  sourceCommit: string;
  inputApkSha256: string;
  abis: readonly string[];
  nativeManifestSha256: string;
  versionName: string;
  expectedVersionCode: string;
  signerCount: number;
  signerSha256: string;
  /** Expected native library names per ABI. When unset, the legacy 22-library count is implied. */
  nativeLibraryNames?: readonly string[];
  /** Expected signed APK SHA-256. When unset, only the hash format is validated (legacy behaviour). */
  apkSha256?: string;
  /** Hash recorded from an independently reviewed release bundle. */
  releaseBundleSha256?: string;
}

export interface AndroidArtifactVerification {
  status: 'PASS' | 'HOLD';
  errors: string[];
}

export interface AndroidArtifactInspectionOutputs {
  badging: string;
  signer: string;
  archiveListing: string;
  nativeManifestSha256: string | null;
  sourceReceipt: string;
  apkSha256: string;
  manifestTree?: string;
  nativeZipEntries?: AndroidNativeZipEntry[];
}

const sha256Pattern = /^[a-f\d]{64}$/i;
const commitPattern = /^[a-f\d]{40}$/i;

function normalizeSha256(value: string | null): string | null {
  if (!value) return null;
  const normalized = value.replace(/[:\s]/g, '');
  return sha256Pattern.test(normalized) ? normalized.toLowerCase() : null;
}

export function parseArtifactInspectionOutputs(
  output: AndroidArtifactInspectionOutputs,
): AndroidArtifactMetadata {
  const errors: string[] = [];
  const extractMatches = [...(output.manifestTree ?? '').matchAll(/android:extractNativeLibs[^\r\n]*\(type 0x12\)([^\s]*)/g)];
  const extractValue = extractMatches.length === 1 ? extractMatches[0][1] : null;
  const extractNativeLibs = extractValue === '0x0' ? false : extractValue === '0xffffffff' ? true : null;
  if (extractNativeLibs === null) errors.push('EXTRACT_NATIVE_LIBS_PARSE');
  if (!output.nativeZipEntries) errors.push('NATIVE_ZIP_PARSE');
  const packageMatches = [...output.badging.matchAll(/package:\s+name='([^']+)'\s+versionCode='([^']+)'\s+versionName='([^']+)'/g)];
  const packageInfo = packageMatches.length === 1 ? packageMatches[0] : null;
  if (!packageInfo) errors.push('BADGING_PARSE');

  const declaredSignerMatches = [...output.signer.matchAll(/^Number of signers:[ \t]*(\d+)[ \t]*\r?$/gim)];
  const declaredSignerCount = declaredSignerMatches.length === 1 ? Number(declaredSignerMatches[0][1]) : null;
  const signerMatches = [...output.signer.matchAll(/Signer[ \t]+#(\d+)[ \t]+certificate SHA-256 digest:[ \t]*([^\r\n]*)/gi)];
  const signerNumbers = signerMatches.map((match) => Number(match[1]));
  const signerCount = declaredSignerCount !== null && Number.isSafeInteger(declaredSignerCount)
    ? declaredSignerCount
    : null;
  const signerRecordsAreComplete = signerCount !== null
    && signerCount > 0
    && signerMatches.length === signerCount
    && new Set(signerNumbers).size === signerCount
    && signerNumbers.every((number, index) => number === index + 1);
  if (!signerRecordsAreComplete) errors.push('SIGNER_PARSE');
  const signerSha256 = signerRecordsAreComplete && signerCount === 1
    ? normalizeSha256(signerMatches[0][2])
    : null;
  if (signerRecordsAreComplete && signerCount === 1 && !signerSha256) errors.push('SIGNER_HASH_PARSE');

  const abi = [...new Set([...output.archiveListing.matchAll(/(?:^|\s)lib\/([^/\s]+)\/[^\s]+/gm)].map((match) => match[1]))];
  if (!abi.length) errors.push('ABI_PARSE');
  const nativeManifestSha256 = normalizeSha256(output.nativeManifestSha256);
  if (!nativeManifestSha256) errors.push('NATIVE_MANIFEST_PARSE');

  const apkSha256 = normalizeSha256(output.apkSha256);
  if (!apkSha256) errors.push('APK_HASH_PARSE');

  let sourceCommit: string | null = null;
  let inputApkSha256: string | null = null;
  let sourceReceiptPresent = false;
  try {
    const receipt: unknown = JSON.parse(output.sourceReceipt);
    if (receipt && typeof receipt === 'object' && !Array.isArray(receipt)) {
      const data = receipt as Record<string, unknown>;
      const commit = typeof data.sourceCommit === 'string' ? data.sourceCommit : '';
      const inputHash = normalizeSha256(typeof data.inputApkSha256 === 'string' ? data.inputApkSha256 : null);
      const signedHash = normalizeSha256(typeof data.signedApkSha256 === 'string' ? data.signedApkSha256 : null);
      if (commitPattern.test(commit) && inputHash && signedHash && signedHash === apkSha256) {
        sourceCommit = commit.toLowerCase();
        inputApkSha256 = inputHash;
        sourceReceiptPresent = true;
      }
    }
  } catch {
    // Malformed receipts are deliberately reduced to a stable HOLD code.
  }
  if (!sourceReceiptPresent) errors.push('SOURCE_RECEIPT_PARSE');

  return {
    packageName: packageInfo?.[1] ?? null,
    versionCode: packageInfo?.[2] ?? null,
    versionName: packageInfo?.[3] ?? null,
    sourceCommit,
    inputApkSha256,
    abi,
    nativeManifestSha256,
    signerCount,
    signerSha256,
    apkSha256,
    sourceReceiptPresent,
    parseErrors: errors,
    extractNativeLibs,
    nativeZipEntries: output.nativeZipEntries,
  };
}

export function verifyAndroidArtifact(
  metadata: AndroidArtifactMetadata,
  expected: AndroidArtifactExpectation,
): AndroidArtifactVerification {
  const errors = [...metadata.parseErrors];
  if (metadata.packageName !== expected.packageName) errors.push('PACKAGE_MISMATCH');
  if (!commitPattern.test(metadata.sourceCommit ?? '') || metadata.sourceCommit !== expected.sourceCommit.toLowerCase()) {
    errors.push('SOURCE_MISMATCH');
  }
  const actualInputHash = normalizeSha256(metadata.inputApkSha256);
  const expectedInputHash = normalizeSha256(expected.inputApkSha256);
  if (!actualInputHash || !expectedInputHash || actualInputHash !== expectedInputHash) {
    errors.push('INPUT_APK_HASH_MISMATCH');
  }
  if (metadata.abi.length !== expected.abis.length
    || [...metadata.abi].sort().join(',') !== [...expected.abis].sort().join(',')) errors.push('ABI_SET_MISMATCH');
  const actualManifestHash = normalizeSha256(metadata.nativeManifestSha256 ?? null);
  const expectedManifestHash = normalizeSha256(expected.nativeManifestSha256);
  if (!actualManifestHash || !expectedManifestHash || actualManifestHash !== expectedManifestHash) {
    errors.push('NATIVE_MANIFEST_MISMATCH');
  }
  if (metadata.versionName !== expected.versionName) errors.push('VERSION_MISMATCH');
  if (metadata.versionCode !== expected.expectedVersionCode) errors.push('VERSION_CODE_MISMATCH');
  if (metadata.signerCount !== expected.signerCount) errors.push('SIGNER_COUNT_MISMATCH');

  const actualFingerprint = normalizeSha256(metadata.signerSha256);
  const expectedFingerprint = normalizeSha256(expected.signerSha256);
  if (!actualFingerprint || !expectedFingerprint || actualFingerprint !== expectedFingerprint) {
    errors.push('SIGNER_FINGERPRINT_MISMATCH');
  }
  if (!normalizeSha256(metadata.apkSha256)) errors.push('APK_HASH_INVALID');
  if (expected.apkSha256 !== undefined && normalizeSha256(metadata.apkSha256) !== normalizeSha256(expected.apkSha256)) {
    errors.push('APK_HASH_MISMATCH');
  }
  if (!metadata.sourceReceiptPresent) errors.push('SOURCE_RECEIPT_MISSING');
  if (metadata.extractNativeLibs !== false) errors.push('EXTRACT_NATIVE_LIBS_MISMATCH');
  const expectedZipCount = expected.nativeLibraryNames && expected.nativeLibraryNames.length > 0
    ? expected.abis.length * expected.nativeLibraryNames.length
    : 44;
  if (!metadata.nativeZipEntries || !validateAndroidNativeZipEntries(metadata.nativeZipEntries, expectedZipCount)) {
    if (metadata.nativeZipEntries?.some((entry) => entry.compressionMethod !== 0)) errors.push('NATIVE_ZIP_METHOD_MISMATCH');
    if (metadata.nativeZipEntries?.some((entry) => entry.dataOffset % 16384 !== 0)) errors.push('NATIVE_ZIP_ALIGNMENT_MISMATCH');
    if (!metadata.nativeZipEntries) errors.push('NATIVE_ZIP_PARSE');
    if (metadata.nativeZipEntries && metadata.nativeZipEntries.length !== expectedZipCount) errors.push('NATIVE_ZIP_SET_MISMATCH');
  }

  const distinctErrors = [...new Set(errors)];
  return { status: distinctErrors.length === 0 ? 'PASS' : 'HOLD', errors: distinctErrors };
}

export function validateAndroidNativeZipEntries(
  entries: AndroidNativeZipEntry[],
  expectedCount: number,
): boolean {
  return entries.length === expectedCount && entries.every((entry) => entry.compressionMethod === 0
    && Number.isSafeInteger(entry.dataOffset) && entry.dataOffset >= 0 && entry.dataOffset % 16384 === 0);
}

export function inspectAndroidNativeZipEntries(apkPath: string): AndroidNativeZipEntry[] {
  const data = readFileSync(apkPath);
  const min = Math.max(0, data.length - 65557);
  let eocd = -1;
  for (let i = data.length - 22; i >= min; i -= 1) if (data.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('NATIVE_ZIP_PARSE');
  const count = data.readUInt16LE(eocd + 10);
  const centralOffset = data.readUInt32LE(eocd + 16);
  if (count > 100000 || centralOffset >= data.length) throw new Error('NATIVE_ZIP_PARSE');
  const result: AndroidNativeZipEntry[] = [];
  let cursor = centralOffset;
  for (let i = 0; i < count; i += 1) {
    if (cursor + 46 > data.length || data.readUInt32LE(cursor) !== 0x02014b50) throw new Error('NATIVE_ZIP_PARSE');
    const method = data.readUInt16LE(cursor + 10);
    const nameLength = data.readUInt16LE(cursor + 28);
    const extraLength = data.readUInt16LE(cursor + 30);
    const commentLength = data.readUInt16LE(cursor + 32);
    const localOffset = data.readUInt32LE(cursor + 42);
    const name = data.toString('utf8', cursor + 46, cursor + 46 + nameLength);
    if (/^lib\/[^/]+\/[^/]+\.so$/.test(name)) {
      if (localOffset + 30 > data.length || data.readUInt32LE(localOffset) !== 0x04034b50) throw new Error('NATIVE_ZIP_PARSE');
      const localNameLength = data.readUInt16LE(localOffset + 26);
      const localExtraLength = data.readUInt16LE(localOffset + 28);
      const dataOffset = localOffset + 30 + localNameLength + localExtraLength;
      if (data.readUInt16LE(localOffset + 8) !== method) throw new Error('NATIVE_ZIP_PARSE');
      result.push({ name, compressionMethod: method, dataOffset });
    }
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  return result;
}

function run(command: string, args: string[], cwd?: string): string {
  return execFileSync(command, args, { encoding: 'utf8', cwd, stdio: ['ignore', 'pipe', 'ignore'] });
}

export function runAndroidInspectionCommand(command: string, args: string[]): string {
  return run(command, args);
}

function requireTool(pathValue: string | undefined, fallback: string, label: string): string {
  const candidate = pathValue || fallback;
  if (!candidate) throw new Error(`TOOL_MISSING:${label}`);
  return candidate;
}

export interface AndroidArtifactCliResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

export interface AndroidArtifactCliDependencies {
  runCommand?: (command: string, args: string[], cwd?: string) => string;
  readText?: (path: string) => string;
  hashFile?: (path: string) => string;
  inspectNativeManifest?: (apkPath: string, archiveListing: string) => string;
  inspectNativeZipEntries?: (apkPath: string) => AndroidNativeZipEntry[];
}

const expectedNativeAbis = ['arm64-v8a', 'x86_64'];
const expectedNativeManifestSha256 = 'c459015a3b52af685ebadf3e529f5fa952d1c89c923493d903eef545c519b6cd';
const expectedInputApkSha256 = 'd582bdf4110ce73cba386cfe16ad6cb16de97560862b35a26a9ea8b96b635b16';
const expectedCertificateSha256 = 'b930b12ee536b12f2b9c562f2baf69aca8449bc21dea95386cc46986dd551fbe';

const readElfMachinePattern = /^\s*Machine:\s*(.+?)\s*$/m;
const neededPattern = /\(NEEDED\).*?Shared library:\s*\[([^\]]+)\]/g;
const platformLibraries = new Set(['libandroid.so', 'libc.so', 'libdl.so', 'libjnigraphics.so', 'liblog.so', 'libm.so', 'libz.so']);
const expectedNativeLibraryNames = [
  'libandroidx.graphics.path.so', 'libappmodules.so', 'libc++_shared.so', 'libexpo-modules-core.so',
  'libfbjni.so', 'libgesturehandler.so', 'libgifimage.so', 'libhermestooling.so', 'libhermesvm.so',
  'libimagepipeline.so', 'libjsi.so', 'libnative-filters.so', 'libnative-imagetranscoder.so',
  'libreact_codegen_rngesturehandler_codegen.so', 'libreact_codegen_rnscreens.so',
  'libreact_codegen_safeareacontext.so', 'libreactnative.so', 'libreanimated.so', 'librnscreens.so',
  'libstatic-webp.so', 'libworklets.so', 'libzstd-kmp.so',
];

/** Legacy alpha artifact identity. Preserved as the default entry point for verifyAndroidArtifactCli. */
export const LEGACY_EXPECTATION: AndroidArtifactExpectation = Object.freeze({
  packageName: 'za.co.strandcue.app',
  sourceCommit: 'd8c2818a7fac0e996910a5a33d6784875800993b',
  inputApkSha256: expectedInputApkSha256,
  abis: expectedNativeAbis,
  nativeManifestSha256: expectedNativeManifestSha256,
  versionName: '0.1.0',
  expectedVersionCode: '1',
  signerCount: 1,
  signerSha256: expectedCertificateSha256,
  nativeLibraryNames: expectedNativeLibraryNames,
});

/** ELF machine names per ABI. Only the two ABIs StrandCue ships are mappable; anything else fails closed. */
const machineByAbi: Readonly<Record<string, string | undefined>> = Object.freeze({
  'arm64-v8a': 'AArch64',
  'x86_64': 'Advanced Micro Devices X86-64',
});

export function validateAndroidNativeManifest(
  manifest: AndroidNativeManifest,
  expectedAbis: readonly string[],
  expectedLibraryNames?: readonly string[],
): boolean {
  const abiNames = Object.keys(manifest).sort();
  if (abiNames.join(',') !== [...expectedAbis].sort().join(',')) return false;
  for (const abi of expectedAbis) {
    const libraries = manifest[abi];
    if (!Array.isArray(libraries)) return false;
    if (expectedLibraryNames && libraries.length !== expectedLibraryNames.length) return false;
    const names = libraries.map(({ name }) => name);
    if (expectedLibraryNames) {
      if (new Set(names).size !== names.length
        || [...names].sort().join(',') !== [...expectedLibraryNames].sort().join(',')) return false;
    }
    const nameSet = new Set(names);
    // Machine names come from the ABI name, not the listing position: a profile that orders
    // its ABIs differently must still validate a correctly built manifest, and an ABI with no
    // known machine mapping fails closed instead of inheriting the fallback machine.
    const expectedMachine = machineByAbi[abi];
    if (!expectedMachine) return false;
    if (libraries.some(({ machine, needed }) => machine !== expectedMachine
      || !Array.isArray(needed)
      || needed.some((dependency) => !nameSet.has(dependency) && !platformLibraries.has(dependency)))) return false;
  }
  return true;
}

export function inspectAndroidNativeManifest(
  apkPath: string,
  archiveListing: string,
  env: Partial<NodeJS.ProcessEnv>,
  runCommand: (command: string, args: string[], cwd?: string) => string,
  expectedAbis: readonly string[],
  expectedNativeEntryCount: number,
  expectedLibraryNames?: readonly string[],
): string {
  const entries = [...new Set([...archiveListing.matchAll(/^lib\/([^/]+)\/([^/]+\.so)$/gm)].map((match) => match[0]))].sort();
  const listedAbis = [...new Set([...archiveListing.matchAll(/^lib\/([^/]+)\/[^\r\n]+$/gm)].map((match) => match[1]))].sort();
  if (listedAbis.length !== expectedAbis.length || [...listedAbis].sort().join(',') !== [...expectedAbis].sort().join(',')) {
    throw new Error('ABI_SET_MISMATCH');
  }
  if (entries.length !== expectedNativeEntryCount) throw new Error('NATIVE_MANIFEST_MISMATCH');
  const sdkRoot = env.ANDROID_HOME || env.ANDROID_SDK_ROOT
    || (env.LOCALAPPDATA ? join(env.LOCALAPPDATA, 'Android', 'Sdk') : '');
  const ndkRoot = env.ANDROID_NDK_HOME || env.ANDROID_NDK_ROOT
    || (sdkRoot ? join(sdkRoot, 'ndk', '27.1.12297006') : '');
  const readelf = requireTool(env.STRANDCUE_READELF, ndkRoot ? join(ndkRoot, 'toolchains', 'llvm', 'prebuilt', 'windows-x86_64', 'bin', 'llvm-readelf.exe') : '', 'READELF');
  const jar = requireTool(env.STRANDCUE_JAR, env.JAVA_HOME ? join(env.JAVA_HOME, 'bin', 'jar.exe') : 'jar.exe', 'JAR');
  const temporaryDirectory = mkdtempSync(join(tmpdir(), 'strandcue-native-'));
  try {
    const abis: Record<string, { name: string; machine: string; needed: string[] }[]> = {};
    for (const abi of expectedAbis) {
      const names = entries.filter((entry) => entry.startsWith(`lib/${abi}/`)).map((entry) => entry.split('/')[2]).sort();
      const libraries = [];
      for (const name of names) {
        const entry = `lib/${abi}/${name}`;
        runCommand(jar, ['xf', resolve(apkPath), entry], temporaryDirectory);
        const output = runCommand(readelf, ['-h', '-d', join(temporaryDirectory, 'lib', abi, name)]);
        const machine = output.match(readElfMachinePattern)?.[1] ?? '';
        const needed = [...output.matchAll(neededPattern)].map((match) => match[1]);
        if (!machine || !needed.length) throw new Error('NATIVE_MANIFEST_PARSE');
        libraries.push({ name, machine, needed });
      }
      abis[abi] = libraries;
    }
    if (!validateAndroidNativeManifest(abis, expectedAbis, expectedLibraryNames)) throw new Error('NATIVE_MANIFEST_MISMATCH');
    const manifest = { abis };
    const canonical = `${JSON.stringify(manifest, null, 2).replace(/\n/g, '\r\n')}\r\n`;
    return createHash('sha256').update(canonical).digest('hex');
  } finally {
    rmSync(temporaryDirectory, { recursive: true, force: true });
  }
}

export function verifyAndroidArtifactCli(
  apkPath: string | undefined,
  env: Partial<NodeJS.ProcessEnv> = process.env,
  dependencies: AndroidArtifactCliDependencies = {},
  expected: AndroidArtifactExpectation = LEGACY_EXPECTATION,
): AndroidArtifactCliResult {
  if (!apkPath) {
    return { exitCode: 2, stdout: '', stderr: 'ANDROID-ARTIFACT-HOLD:APK_PATH_REQUIRED\n' };
  }

  try {
    const absoluteApk = resolve(apkPath);
    const sdkRoot = env.ANDROID_HOME || env.ANDROID_SDK_ROOT
      || (env.LOCALAPPDATA ? join(env.LOCALAPPDATA, 'Android', 'Sdk') : '');
    const buildTools = env.ANDROID_BUILD_TOOLS || (sdkRoot ? join(sdkRoot, 'build-tools', '36.0.0') : '');
    const aapt = requireTool(env.STRANDCUE_AAPT, buildTools ? join(buildTools, 'aapt.exe') : '', 'AAPT');
    const apksigner = requireTool(env.STRANDCUE_APKSIGNER, buildTools ? join(buildTools, 'lib', 'apksigner.jar') : '', 'APKSIGNER');
    const zipalign = requireTool(env.STRANDCUE_ZIPALIGN, buildTools ? join(buildTools, 'zipalign.exe') : '', 'ZIPALIGN');
    const java = requireTool(env.STRANDCUE_JAVA, env.JAVA_HOME ? join(env.JAVA_HOME, 'bin', 'java.exe') : 'java.exe', 'JAVA');
    const jar = requireTool(env.STRANDCUE_JAR, env.JAVA_HOME ? join(env.JAVA_HOME, 'bin', 'jar.exe') : 'jar.exe', 'JAR');
    const receiptPath = env.STRANDCUE_ANDROID_SOURCE_RECEIPT || `${absoluteApk}.source-receipt.json`;
    const runCommand = dependencies.runCommand ?? run;
    const readText = dependencies.readText ?? ((path: string) => readFileSync(path, 'utf8'));
    const hashFile = dependencies.hashFile ?? ((path: string) => createHash('sha256').update(readFileSync(path)).digest('hex'));

    const zipalignOutput = runCommand(zipalign, ['-c', '-P', '16', '-v', '4', absoluteApk]);
    if (!/\bVerification successful\b/i.test(zipalignOutput)) throw new Error('ZIPALIGN_OUTPUT_MISSING');
    const badging = runCommand(aapt, ['dump', 'badging', absoluteApk]);
    const manifestTree = runCommand(aapt, ['dump', 'xmltree', absoluteApk, 'AndroidManifest.xml']);
    const signerArgs = apksigner.toLowerCase().endsWith('.jar')
      ? ['-jar', apksigner, 'verify', '--verbose', '--print-certs', absoluteApk]
      : ['verify', '--verbose', '--print-certs', absoluteApk];
    const signer = runCommand(apksigner.toLowerCase().endsWith('.jar') ? java : apksigner, signerArgs);
    const archiveListing = runCommand(jar, ['tf', absoluteApk]);
    const nativeManifestHash = dependencies.inspectNativeManifest
      ? dependencies.inspectNativeManifest(absoluteApk, archiveListing)
      : inspectAndroidNativeManifest(absoluteApk, archiveListing, env, runCommand, expected.abis,
          expected.nativeLibraryNames ? expected.abis.length * expected.nativeLibraryNames.length : 44,
          expected.nativeLibraryNames);
    const sourceReceipt = readText(receiptPath);
    const apkSha256 = hashFile(absoluteApk);
    const metadata = parseArtifactInspectionOutputs({ badging, signer, archiveListing, nativeManifestSha256: nativeManifestHash, sourceReceipt, apkSha256, manifestTree, nativeZipEntries: dependencies.inspectNativeZipEntries?.(absoluteApk) ?? inspectAndroidNativeZipEntries(absoluteApk) });
    const verification = verifyAndroidArtifact({ ...metadata, nativeManifestSha256: nativeManifestHash }, expected);
    if (verification.status !== 'PASS') {
      // A signer mismatch names both values so the observed apksigner certificate is never mistaken for the pin.
      const signerEvidence = verification.errors.includes('SIGNER_FINGERPRINT_MISMATCH')
        ? ` signerObserved=${metadata.signerSha256 ?? 'none'} signerExpected=${expected.signerSha256}`
        : '';
      return {
        exitCode: 1,
        stdout: '',
        stderr: `ANDROID-ARTIFACT-HOLD:${verification.errors.join(',')}${signerEvidence}\n`,
      };
    }
    if (expected.releaseBundleSha256) {
      const targetSdk = [...badging.matchAll(/^targetSdkVersion:'(\d+)'\s*$/gm)];
      if (targetSdk.length !== 1 || Number(targetSdk[0][1]) < 28) throw new Error('RELEASE_MANIFEST_POLICY');
      verifyReleaseBundle(manifestTree, archiveListing, absoluteApk, jar, expected.releaseBundleSha256, runCommand, hashFile);
    }
    return {
      exitCode: 0,
      stdout: `ANDROID-ARTIFACT-PASS package=${metadata.packageName} version=${metadata.versionName} source=${metadata.sourceCommit} abi=${metadata.abi.join(',')} signers=${metadata.signerCount} signerObserved=${metadata.signerSha256} signerExpected=${expected.signerSha256} nativeManifestSha256=${nativeManifestHash} apkSha256=${metadata.apkSha256}\n`,
      stderr: '',
    };
  } catch (error) {
    const code = error instanceof Error && (/^TOOL_MISSING:(?:AAPT|APKSIGNER|ZIPALIGN|JAVA|JAR|READELF)$/.test(error.message)
      || ['ZIPALIGN_OUTPUT_MISSING', 'ABI_SET_MISMATCH', 'NATIVE_MANIFEST_MISMATCH', 'NATIVE_MANIFEST_PARSE',
        'RELEASE_MANIFEST_POLICY', 'BUNDLE_ENTRY_INVALID', 'BUNDLE_HASH_MISMATCH'].includes(error.message))
      ? error.message
      : 'INSPECTION_FAILED';
    return { exitCode: 1, stdout: '', stderr: `ANDROID-ARTIFACT-HOLD:${code}\n` };
  }
}

function verifyReleaseBundle(
  manifestTree: string,
  archiveListing: string,
  apk: string,
  jar: string,
  expectedHash: string,
  runCommand: typeof run,
  hashFile: (path: string) => string,
): void {
  const attributes = (name: string) => manifestTree.split(/\r?\n/)
    .filter(line => line.includes('android:' + name + '(') || line.includes('android:' + name + '='));
  const safeBoolean = (name: string) => {
    const matches = attributes(name);
    return matches.length === 0 || (matches.length === 1 && /\(type 0x12\)0x0\s*$/.test(matches[0]));
  };
  if (!/^\s*E: application(?:\s|$)/m.test(manifestTree)
    || !safeBoolean('debuggable') || !safeBoolean('usesCleartextTraffic')
    || attributes('networkSecurityConfig').length > 0) throw new Error('RELEASE_MANIFEST_POLICY');

  const bundle = 'assets/index.android.bundle';
  if (archiveListing.split(/\r?\n/).filter(entry => entry === bundle).length !== 1) {
    throw new Error('BUNDLE_ENTRY_INVALID');
  }
  const directory = mkdtempSync(join(tmpdir(), 'strandcue-release-bundle-'));
  try {
    runCommand(jar, ['xf', apk, bundle], directory);
    if (normalizeSha256(hashFile(join(directory, bundle))) !== expectedHash) {
      throw new Error('BUNDLE_HASH_MISMATCH');
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : '';
const currentPath = resolve(fileURLToPath(import.meta.url));
if (invokedPath && invokedPath === currentPath) {
  const result = verifyAndroidArtifactCli(process.argv[2]);
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  process.exitCode = result.exitCode;
}
