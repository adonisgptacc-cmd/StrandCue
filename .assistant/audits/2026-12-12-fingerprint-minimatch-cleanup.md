# Fingerprint minimatch policy cleanup

- Tier T3. The owner explicitly approved retiring the obsolete exception, refreshing the Expo evidence, and recording this audit in the isolated candidate. Base candidate is 17ad950d1810b7198fc9d93c10677941945facad.
- The scoped fingerprint dependency already resolves minimatch 11.0.12. The root dependency audit flagged the sole GHSA-g3hv-75wg-m249 exception as expired and stale. The registry now contains no exceptions. GHSA-c859-jr93-m5j4 has no exception. The nested TypeScript ESLint tooling copy of minimatch 11.0.9 retains low-severity GHSA-3924-r96c-gp9w.
- The Expo claim now cites the candidate lock and supported Node 24 evidence. CLI tests use a stale fixture independent of the production exception registry.
- Verification passed on Node 24.22.3 and npm 11.19.1. Each step in the verify chain exited 0: runtime, domain and mobile typecheck, lint, coverage with one Vitest worker, control-plane audit, web export, Expo compatibility, and dependency-policy audit.
- Coverage run recorded 5,718 passed, 59 skipped and zero failed across 304 files. Coverage was 91.22% statements, 85.02% branches, 92.07% functions and 94.06% lines.
- The control plane reported METADATA-PASS. All four dependency trees passed policy. The EAS runner reported 16 moderate counts with eight reviewed advisories. The separate raw root audit reported exactly one low-severity finding, GHSA-3924-r96c-gp9w.
- Independent review found no blocking scope or policy issue and reproduced the claim hashes. The evidence review date is 26 December 2026. The fingerprint hash in the claim is specific to this checkout.
- Recovery is file-scoped. Keep the candidate dependency graph, registry, and Expo evidence matched when reverting. Rerun the dependency-policy and control-plane gates after recovery.
- Release remains HOLD. Device acceptance, CI release evidence, and deployment are separate gates.
