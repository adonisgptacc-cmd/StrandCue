import { describe, expect, it } from 'vitest';
import { parseCandidateExpectation, verifyAndroidCandidateCli } from '../../scripts/verify-android-candidate.ts';
import { LEGACY_EXPECTATION } from '../../scripts/verify-android-artifact.ts';
import {
  validateAndroidNativeManifest,
  validateAndroidNativeZipEntries,
  verifyAndroidArtifact,
  verifyAndroidArtifactCli,
  type AndroidArtifactExpectation,
  type AndroidArtifactMetadata,
} from '../../scripts/verify-android-artifact.ts';

/** Historical 4b40d6b candidate identity. It is a test fixture only: the candidate CLI has no such default. */
const FROZEN_4B40D6B_FIXTURE: AndroidArtifactExpectation & { nativeLibraryNames: readonly string[]; apkSha256: string } = Object.freeze({
  packageName: 'za.co.strandcue.app',
  sourceCommit: '4b40d6be8ea1cb218dd5efa45c400a2294b32f44',
  inputApkSha256: '17083bbf24ad679e01eec2c3dfdd54ee971177402fa70993642c6416ec0cbf96',
  abis: Object.freeze(['arm64-v8a', 'x86_64']),
  nativeLibraryNames: Object.freeze([
    'libappmodules.so', 'libc++_shared.so', 'libdatastore_shared_counter.so', 'libexpo-modules-core.so',
    'libexpo-modules-jsi.so', 'libexpo-modules-v2.so', 'libexpo-modules-worklets.so', 'libfbjni.so',
    'libgesturehandler.so', 'libgifimage.so', 'libhermestooling.so', 'libhermesvm.so',
    'libimagepipeline.so', 'libjsi.so', 'libnative-filters.so', 'libnative-imagetranscoder.so',
    'libreact_codegen_rngesturehandler_codegen.so', 'libreact_codegen_rnscreens.so',
    'libreact_codegen_safeareacontext.so', 'libreactnative.so', 'libreanimated.so', 'librnscreens.so',
    'libstatic-webp.so', 'libworklets.so', 'libzstd-kmp.so',
  ]),
  nativeManifestSha256: '0cb21f5ea8bac59d84e1b143bfb06f95f5d66d0559791329f618994beb656255',
  versionName: '0.1.0',
  expectedVersionCode: '1',
  signerCount: 1,
  signerSha256: '44d36543273ae9bbbe5ed3a6117175f76c0a1ddffe84874b4e2f080e2c204e9f',
  apkSha256: '6b750aaa3db0289763715a9b0da05117bb263300736e64dbe3acf1b752d68b1f',
});

const profile = FROZEN_4B40D6B_FIXTURE;
const abis = ['arm64-v8a', 'x86_64'] as const;
const nativeManifest = () => Object.fromEntries(abis.map((abi) => [abi, profile.nativeLibraryNames.map((name) => ({
  name,
  machine: abi === 'arm64-v8a' ? 'AArch64' : 'Advanced Micro Devices X86-64',
  needed: ['libc.so'],
}))]));
const zipEntries = () => abis.flatMap((abi, abiIndex) => profile.nativeLibraryNames.map((name, nameIndex) => ({
  name: `lib/${abi}/${name}`,
  compressionMethod: 0,
  dataOffset: 16384 * (abiIndex * profile.nativeLibraryNames.length + nameIndex + 1),
})));
const metadata = (): AndroidArtifactMetadata => ({
  packageName: profile.packageName,
  versionName: profile.versionName,
  versionCode: profile.expectedVersionCode,
  sourceCommit: profile.sourceCommit,
  inputApkSha256: profile.inputApkSha256,
  abi: [...profile.abis],
  nativeManifestSha256: profile.nativeManifestSha256,
  signerCount: profile.signerCount,
  signerSha256: profile.signerSha256,
  apkSha256: profile.apkSha256,
  sourceReceiptPresent: true,
  parseErrors: [],
  extractNativeLibs: false,
  nativeZipEntries: zipEntries(),
});

describe('current Android candidate verifier profile', () => {
  it('pins the frozen source, input, signer and reviewed 25-library ABI set', () => {
    expect(profile.sourceCommit).toBe('4b40d6be8ea1cb218dd5efa45c400a2294b32f44');
    expect(profile.inputApkSha256).toBe('17083bbf24ad679e01eec2c3dfdd54ee971177402fa70993642c6416ec0cbf96');
    expect(profile.signerSha256).toBe('44d36543273ae9bbbe5ed3a6117175f76c0a1ddffe84874b4e2f080e2c204e9f');
    expect(profile.apkSha256).toBe('6b750aaa3db0289763715a9b0da05117bb263300736e64dbe3acf1b752d68b1f');
    expect(profile.nativeLibraryNames).toHaveLength(25);
    expect(profile.abis).toEqual(['arm64-v8a', 'x86_64']);
  });

  it('accepts only the candidate native inventory and exact ZIP entry count', () => {
    const expectedZipCount = profile.abis.length * profile.nativeLibraryNames.length;
    expect(validateAndroidNativeManifest(nativeManifest(), profile.abis, profile.nativeLibraryNames)).toBe(true);
    expect(validateAndroidNativeZipEntries(zipEntries(), expectedZipCount)).toBe(true);
    const missing = nativeManifest();
    missing.x86_64 = missing.x86_64.slice(1);
    expect(validateAndroidNativeManifest(missing, profile.abis, profile.nativeLibraryNames)).toBe(false);
    const wrongMachine = nativeManifest();
    wrongMachine['arm64-v8a'] = wrongMachine['arm64-v8a'].map((entry, index) => index === 0
      ? { ...entry, machine: 'Advanced Micro Devices X86-64' } : entry);
    expect(validateAndroidNativeManifest(wrongMachine, profile.abis, profile.nativeLibraryNames)).toBe(false);
    const missingDependency = nativeManifest();
    missingDependency.x86_64 = missingDependency.x86_64.map((entry, index) => index === 0
      ? { ...entry, needed: ['libunknown.so'] } : entry);
    expect(validateAndroidNativeManifest(missingDependency, profile.abis, profile.nativeLibraryNames)).toBe(false);
    expect(validateAndroidNativeZipEntries(zipEntries().slice(1), expectedZipCount)).toBe(false);
  });

  it('passes matching evidence and rejects a different source, signer or library count', () => {
    expect(verifyAndroidArtifact(metadata(), profile).status).toBe('PASS');
    expect(verifyAndroidArtifact({ ...metadata(), sourceCommit: '0'.repeat(40) }, profile).errors).toContain('SOURCE_MISMATCH');
    expect(verifyAndroidArtifact({ ...metadata(), signerSha256: '0'.repeat(64) }, profile).errors).toContain('SIGNER_FINGERPRINT_MISMATCH');
    expect(verifyAndroidArtifact({ ...metadata(), apkSha256: 'a'.repeat(64) }, profile).errors).toContain('APK_HASH_MISMATCH');
    expect(verifyAndroidArtifact({ ...metadata(), nativeZipEntries: zipEntries().slice(1) }, profile).errors).toContain('NATIVE_ZIP_SET_MISMATCH');
  });

  it('prints the candidate signer from the checked profile, not the legacy pin', () => {
    const signedHash = profile.apkSha256;
    const result = verifyAndroidArtifactCli('candidate.apk', {
      STRANDCUE_AAPT: 'aapt', STRANDCUE_APKSIGNER: 'apksigner', STRANDCUE_ZIPALIGN: 'zipalign',
      STRANDCUE_JAR: 'jar', STRANDCUE_JAVA: 'java',
    }, {
      runCommand: (_command, args) => args[0] === '-c' ? 'Verification successful.'
        : args.includes('badging') ? "package: name='za.co.strandcue.app' versionCode='1' versionName='0.1.0'"
        : args.includes('xmltree') ? 'android:extractNativeLibs=(type 0x12)0x0'
        : args.includes('verify') ? `Number of signers: 1\nSigner #1 certificate SHA-256 digest: ${profile.signerSha256}`
        : zipEntries().map(({ name }) => name).join('\n'),
      readText: () => JSON.stringify({ sourceCommit: profile.sourceCommit, inputApkSha256: profile.inputApkSha256, signedApkSha256: signedHash }),
      hashFile: () => signedHash,
      inspectNativeManifest: () => profile.nativeManifestSha256,
      inspectNativeZipEntries: zipEntries,
    }, profile);
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain(`signerObserved=${profile.signerSha256}`);
    expect(result.stdout).toContain(`signerExpected=${profile.signerSha256}`);
    expect(result.stdout).not.toContain('b930b12ee536b12f2b9c562f2baf69aca8449bc21dea95386cc46986dd551fbe');
  });
});

describe('candidate identity record', () => {
  const completeIdentity = (): Record<string, unknown> => JSON.parse(JSON.stringify(FROZEN_4B40D6B_FIXTURE));

  it('requires an APK path before the identity record', () => {
    expect(verifyAndroidCandidateCli(undefined, undefined, {}, {})).toEqual({
      exitCode: 2, stdout: '', stderr: 'ANDROID-ARTIFACT-HOLD:APK_PATH_REQUIRED\n',
    });
  });

  it('requires an explicit identity record when an APK path is supplied', () => {
    const result = verifyAndroidCandidateCli('candidate.apk', undefined, {}, {});
    expect(result.exitCode).toBe(2);
    expect(result.stderr).toBe('ANDROID-CANDIDATE-HOLD:IDENTITY_REQUIRED\n');
    expect(result.stderr).not.toContain('APK_PATH_REQUIRED');
  });

  it('rejects an incomplete identity record before inspecting the APK', () => {
    const calls: string[] = [];
    const incomplete = completeIdentity();
    delete incomplete.sourceCommit;
    delete incomplete.signerSha256;
    const result = verifyAndroidCandidateCli('candidate.apk', 'identity.json', {}, {
      readIdentity: () => JSON.stringify(incomplete),
      runCommand: () => { calls.push('ran'); return ''; },
    });
    expect(result.exitCode).toBe(2);
    expect(result.stderr).toBe('ANDROID-CANDIDATE-HOLD:CANDIDATE_IDENTITY_INCOMPLETE:sourceCommit,signerSha256\n');
    expect(calls).toEqual([]);
  });

  it('rejects an identity record omitting apkSha256 before inspecting the APK', () => {
    const calls: string[] = [];
    const incomplete = completeIdentity();
    delete incomplete.apkSha256;
    const result = verifyAndroidCandidateCli('candidate.apk', 'identity.json', {}, {
      readIdentity: () => JSON.stringify(incomplete),
      runCommand: () => { calls.push('ran'); return ''; },
      hashFile: () => { calls.push('hashed'); return ''; },
    });
    expect(result.exitCode).toBe(2);
    expect(result.stderr).toBe('ANDROID-CANDIDATE-HOLD:CANDIDATE_IDENTITY_INCOMPLETE:apkSha256\n');
    expect(calls).toEqual([]);
  });

  it('rejects an identity record omitting nativeLibraryNames before inspecting the APK', () => {
    const calls: string[] = [];
    const incomplete = completeIdentity();
    delete incomplete.nativeLibraryNames;
    const result = verifyAndroidCandidateCli('candidate.apk', 'identity.json', {}, {
      readIdentity: () => JSON.stringify(incomplete),
      runCommand: () => { calls.push('ran'); return ''; },
      hashFile: () => { calls.push('hashed'); return ''; },
    });
    expect(result.exitCode).toBe(2);
    expect(result.stderr).toBe('ANDROID-CANDIDATE-HOLD:CANDIDATE_IDENTITY_INCOMPLETE:nativeLibraryNames\n');
    expect(calls).toEqual([]);
  });

  it('rejects a malformed apkSha256 before inspecting the APK', () => {
    const calls: string[] = [];
    const malformed = completeIdentity();
    malformed.apkSha256 = '6b750aaa3db0289763715a9b0da05117bb263300736e64dbe3acf1b752d68b1';
    const result = verifyAndroidCandidateCli('candidate.apk', 'identity.json', {}, {
      readIdentity: () => JSON.stringify(malformed),
      runCommand: () => { calls.push('ran'); return ''; },
      hashFile: () => { calls.push('hashed'); return ''; },
    });
    expect(result.exitCode).toBe(2);
    expect(result.stderr).toBe('ANDROID-CANDIDATE-HOLD:CANDIDATE_IDENTITY_INCOMPLETE:apkSha256\n');
    expect(calls).toEqual([]);
  });

  it('rejects an identity record with an empty ABI list or signer count', () => {
    const noAbis = completeIdentity();
    noAbis.abis = [];
    expect(() => parseCandidateExpectation(noAbis)).toThrow('CANDIDATE_IDENTITY_INCOMPLETE:abis');
    const noSigner = completeIdentity();
    noSigner.signerCount = 0;
    expect(() => parseCandidateExpectation(noSigner)).toThrow('CANDIDATE_IDENTITY_INCOMPLETE:signerCount');
  });

  it('rejects an identity record with an empty native-library list', () => {
    const noLibraries = completeIdentity();
    noLibraries.nativeLibraryNames = [];
    expect(() => parseCandidateExpectation(noLibraries)).toThrow('CANDIDATE_IDENTITY_INCOMPLETE:nativeLibraryNames');
  });

  it('rejects an unreadable or malformed identity record', () => {
    expect(verifyAndroidCandidateCli('candidate.apk', 'missing.json', {}, {
      readIdentity: () => { throw new Error('ENOENT'); },
    }).stderr).toBe('ANDROID-CANDIDATE-HOLD:CANDIDATE_IDENTITY_INVALID\n');
    expect(verifyAndroidCandidateCli('candidate.apk', 'identity.json', {}, {
      readIdentity: () => '{ not json',
    }).stderr).toBe('ANDROID-CANDIDATE-HOLD:CANDIDATE_IDENTITY_INVALID\n');
    expect(verifyAndroidCandidateCli('candidate.apk', 'identity.json', {}, {
      readIdentity: () => '[]',
    }).stderr).toBe('ANDROID-CANDIDATE-HOLD:CANDIDATE_IDENTITY_INVALID\n');
  });

  it('never falls back to the historical 4b40d6b identity', () => {
    const calls: string[] = [];
    const result = verifyAndroidCandidateCli('candidate.apk', undefined, {}, {
      runCommand: () => { calls.push('ran'); return ''; },
    });
    expect(result.exitCode).toBe(2);
    expect(result.stderr).toContain('IDENTITY_REQUIRED');
    expect(calls).toEqual([]);
  });

  it('accepts an explicit complete identity and delegates to the shared verifier', () => {
    const signedHash = profile.apkSha256;
    const result = verifyAndroidCandidateCli('candidate.apk', 'identity.json', {
      STRANDCUE_AAPT: 'aapt', STRANDCUE_APKSIGNER: 'apksigner', STRANDCUE_ZIPALIGN: 'zipalign',
      STRANDCUE_JAR: 'jar', STRANDCUE_JAVA: 'java',
    }, {
      readIdentity: () => JSON.stringify(FROZEN_4B40D6B_FIXTURE),
      runCommand: (_command, args) => args[0] === '-c' ? 'Verification successful.'
        : args.includes('badging') ? "package: name='za.co.strandcue.app' versionCode='1' versionName='0.1.0'"
        : args.includes('xmltree') ? 'android:extractNativeLibs=(type 0x12)0x0'
        : args.includes('verify') ? `Number of signers: 1\nSigner #1 certificate SHA-256 digest: ${profile.signerSha256}`
        : zipEntries().map(({ name }) => name).join('\n'),
      readText: () => JSON.stringify({ sourceCommit: profile.sourceCommit, inputApkSha256: profile.inputApkSha256, signedApkSha256: signedHash }),
      hashFile: () => signedHash,
      inspectNativeManifest: () => profile.nativeManifestSha256,
      inspectNativeZipEntries: zipEntries,
    });
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('ANDROID-ARTIFACT-PASS');
    expect(result.stdout).toContain(`signerObserved=${profile.signerSha256}`);
    expect(result.stdout).toContain(`signerExpected=${profile.signerSha256}`);
  });
});

describe('legacy alpha artifact profile (default entry point)', () => {
  const legacyLibs = LEGACY_EXPECTATION.nativeLibraryNames!;
  const legacyZip = ['arm64-v8a', 'x86_64'].flatMap((abi, abiIndex) => legacyLibs.map((name, nameIndex) => ({
    name: `lib/${abi}/${name}`,
    compressionMethod: 0,
    dataOffset: 16384 * (abiIndex * legacyLibs.length + nameIndex + 1),
  })));
  const legacyManifest = Object.fromEntries(['arm64-v8a', 'x86_64'].map((abi) => [abi, legacyLibs.map((name) => ({
    name,
    machine: abi === 'arm64-v8a' ? 'AArch64' : 'Advanced Micro Devices X86-64',
    needed: ['libc.so'],
  }))]));
  const candidateLibs = FROZEN_4B40D6B_FIXTURE.nativeLibraryNames;
  const candidateZip = ['arm64-v8a', 'x86_64'].flatMap((abi, abiIndex) => candidateLibs.map((name, nameIndex) => ({
    name: `lib/${abi}/${name}`,
    compressionMethod: 0,
    dataOffset: 16384 * (abiIndex * candidateLibs.length + nameIndex + 1),
  })));
  const legacyMetadata = (): AndroidArtifactMetadata => ({
    packageName: LEGACY_EXPECTATION.packageName,
    versionName: LEGACY_EXPECTATION.versionName,
    versionCode: LEGACY_EXPECTATION.expectedVersionCode,
    sourceCommit: LEGACY_EXPECTATION.sourceCommit,
    inputApkSha256: LEGACY_EXPECTATION.inputApkSha256,
    abi: [...LEGACY_EXPECTATION.abis],
    nativeManifestSha256: LEGACY_EXPECTATION.nativeManifestSha256,
    signerCount: LEGACY_EXPECTATION.signerCount,
    signerSha256: LEGACY_EXPECTATION.signerSha256,
    apkSha256: 'b16ccedf1591eb1819106aaf91170be83de280f26be9b274ec148493c37d12b3',
    sourceReceiptPresent: true,
    parseErrors: [],
    extractNativeLibs: false,
    nativeZipEntries: legacyZip,
  });
  const candidateMetadata = (): AndroidArtifactMetadata => ({
    packageName: FROZEN_4B40D6B_FIXTURE.packageName,
    versionName: FROZEN_4B40D6B_FIXTURE.versionName,
    versionCode: FROZEN_4B40D6B_FIXTURE.expectedVersionCode,
    sourceCommit: FROZEN_4B40D6B_FIXTURE.sourceCommit,
    inputApkSha256: FROZEN_4B40D6B_FIXTURE.inputApkSha256,
    abi: [...FROZEN_4B40D6B_FIXTURE.abis],
    nativeManifestSha256: FROZEN_4B40D6B_FIXTURE.nativeManifestSha256,
    signerCount: FROZEN_4B40D6B_FIXTURE.signerCount,
    signerSha256: FROZEN_4B40D6B_FIXTURE.signerSha256,
    apkSha256: FROZEN_4B40D6B_FIXTURE.apkSha256,
    sourceReceiptPresent: true,
    parseErrors: [],
    extractNativeLibs: false,
    nativeZipEntries: candidateZip,
  });

  it('accepts matching legacy evidence', () => {
    expect(verifyAndroidArtifact(legacyMetadata(), LEGACY_EXPECTATION).status).toBe('PASS');
    expect(validateAndroidNativeManifest(legacyManifest, LEGACY_EXPECTATION.abis, legacyLibs)).toBe(true);
    expect(validateAndroidNativeZipEntries(legacyZip, legacyZip.length)).toBe(true);
  });

  it('rejects a different legacy source identity', () => {
    expect(verifyAndroidArtifact({ ...legacyMetadata(), sourceCommit: '0'.repeat(40) }, LEGACY_EXPECTATION).errors)
      .toContain('SOURCE_MISMATCH');
  });

  it('rejects a different legacy signer', () => {
    expect(verifyAndroidArtifact({ ...legacyMetadata(), signerSha256: '0'.repeat(64) }, LEGACY_EXPECTATION).errors)
      .toContain('SIGNER_FINGERPRINT_MISMATCH');
  });

  it('rejects a malformed legacy archive (wrong native entry count)', () => {
    expect(verifyAndroidArtifact({ ...legacyMetadata(), nativeZipEntries: legacyZip.slice(1) }, LEGACY_EXPECTATION).errors)
      .toContain('NATIVE_ZIP_SET_MISMATCH');
  });

  it('rejects legacy evidence under the candidate profile and vice versa', () => {
    expect(verifyAndroidArtifact(legacyMetadata(), FROZEN_4B40D6B_FIXTURE).errors).toContain('SOURCE_MISMATCH');
    expect(verifyAndroidArtifact(candidateMetadata(), LEGACY_EXPECTATION).errors).toContain('SOURCE_MISMATCH');
  });
});

describe('candidate ABI profile handling', () => {
  const reversedAbis = ['x86_64', 'arm64-v8a'] as const;
  const reversedManifest = () => Object.fromEntries(reversedAbis.map((abi) => [abi, profile.nativeLibraryNames.map((name) => ({
    name,
    machine: abi === 'arm64-v8a' ? 'AArch64' : 'Advanced Micro Devices X86-64',
    needed: ['libc.so'],
  }))]));

  it('validates a correct manifest regardless of the profile ABI listing order', () => {
    expect(validateAndroidNativeManifest(reversedManifest(), reversedAbis, profile.nativeLibraryNames)).toBe(true);
  });

  it('fails closed on a profile ABI with no known ELF machine mapping', () => {
    const manifestWithUnknownAbi = {
      'arm64-v8a': profile.nativeLibraryNames.map((name) => ({
        name,
        machine: 'AArch64',
        needed: ['libc.so'],
      })),
      'armeabi-v7a': profile.nativeLibraryNames.map((name) => ({
        name,
        machine: 'Advanced Micro Devices X86-64',
        needed: ['libc.so'],
      })),
    };
    expect(validateAndroidNativeManifest(manifestWithUnknownAbi, ['arm64-v8a', 'armeabi-v7a'], profile.nativeLibraryNames)).toBe(false);
  });

  it('holds candidate evidence with missing, compressed or misaligned native ZIP entries', () => {
    expect(verifyAndroidArtifact({ ...metadata(), nativeZipEntries: undefined }, profile).errors).toContain('NATIVE_ZIP_PARSE');
    expect(verifyAndroidArtifact({ ...metadata(), nativeZipEntries: zipEntries().map((entry) => ({ ...entry, compressionMethod: 8 })) }, profile).errors)
      .toContain('NATIVE_ZIP_METHOD_MISMATCH');
    expect(verifyAndroidArtifact({ ...metadata(), nativeZipEntries: zipEntries().map((entry, index) => (index === 0
      ? { ...entry, dataOffset: entry.dataOffset + 4 }
      : entry)) }, profile).errors).toContain('NATIVE_ZIP_ALIGNMENT_MISMATCH');
  });
});

describe('sprint APK verification', () => {
  const sourceCommit = '005a7a3cdc26da0abc4a1cb7f59d8750c50f856d';
  const bundleSha256 = '1'.repeat(64);
  const cleanManifest = 'E: application\n  A: android:extractNativeLibs=(type 0x12)0x0';
  const verify = (
    manifest: string, actualBundle = bundleSha256, identity: Record<string, unknown> = {},
    targetSdk = '36', bundleEntries = ['assets/index.android.bundle'],
  ) =>
    verifyAndroidCandidateCli('candidate.apk', 'identity.json', {
      STRANDCUE_AAPT: 'aapt', STRANDCUE_APKSIGNER: 'apksigner', STRANDCUE_ZIPALIGN: 'zipalign',
      STRANDCUE_JAR: 'jar', STRANDCUE_JAVA: 'java',
    }, {
      readIdentity: () => JSON.stringify({ ...profile, sourceCommit, bundleSha256, ...identity }),
      runCommand: (_command, args) => args[0] === '-c' ? 'Verification successful.'
        : args.includes('badging') ? "package: name='za.co.strandcue.app' versionCode='1' versionName='0.1.0'"
          + (targetSdk ? "\ntargetSdkVersion:'" + targetSdk + "'" : '')
        : args.includes('xmltree') ? manifest
        : args.includes('verify') ? `Number of signers: 1\nSigner #1 certificate SHA-256 digest: ${profile.signerSha256}`
        : [...zipEntries().map(({ name }) => name), ...bundleEntries].join('\n'),
      readText: () => JSON.stringify({ sourceCommit, inputApkSha256: profile.inputApkSha256, signedApkSha256: profile.apkSha256 }),
      hashFile: (path) => path.endsWith('index.android.bundle') ? actualBundle : profile.apkSha256,
      inspectNativeManifest: () => profile.nativeManifestSha256,
      inspectNativeZipEntries: zipEntries,
    }, true);

  it('accepts the current source and matching bundle', () => {
    expect(verify(cleanManifest).exitCode).toBe(0);
  });

  it('requires a reviewed bundle for the sprint source without the mode flag', () => {
    expect(() => parseCandidateExpectation({ ...profile, sourceCommit })).toThrow('bundleSha256');
    expect(parseCandidateExpectation({ ...profile, sourceCommit, bundleSha256 }).releaseBundleSha256).toBe(bundleSha256);
  });

  it.each(['', '27'])('holds without a target SDK of at least 28 (%s)', (targetSdk) => {
    expect(verify(cleanManifest, bundleSha256, {}, targetSdk).stderr).toContain('RELEASE_MANIFEST_POLICY');
  });

  it.each([0, 2])('holds when the APK contains %i bundle entries', (entryCount) => {
    const entries = Array<string>(entryCount).fill('assets/index.android.bundle');
    expect(verify(cleanManifest, bundleSha256, {}, '36', entries).stderr).toContain('BUNDLE_ENTRY_INVALID');
  });

  it.each([
    ['android:debuggable=(type 0x12)0xffffffff', 'RELEASE_MANIFEST_POLICY'],
    ['android:usesCleartextTraffic=(type 0x12)0xffffffff', 'RELEASE_MANIFEST_POLICY'],
    ['android:networkSecurityConfig=@0x7f010001', 'RELEASE_MANIFEST_POLICY'],
  ])('holds for %s', (attribute, code) => {
    expect(verify(cleanManifest + '\n  A: ' + attribute).stderr).toContain(code);
  });

  it('holds if release evidence is missing or belongs to another build', () => {
    expect(verify(cleanManifest, '2'.repeat(64)).stderr).toContain('BUNDLE_HASH_MISMATCH');
    expect(verify(cleanManifest, bundleSha256, { bundleSha256: null }).stderr).toContain('bundleSha256');
    expect(verify(cleanManifest, bundleSha256, { sourceCommit: profile.sourceCommit }).stderr).toContain('SPRINT_SOURCE_MISMATCH');
  });
});
