import { describe, expect, it } from 'vitest';
import {
  ENGINE_EVALUATOR_VERSION,
  ENGINE_SCHEMA_VERSION,
  evaluateDecision,
  replayDecisions,
  ReplayCaseSchema,
} from '@strandcue/engine';
import type { EngineInput } from '@strandcue/engine';
import { buildInput, include, rule } from './fixtures/synthetic';

describe('@strandcue/engine package resolver', () => {
  it('resolves the package entry point through the real module resolver', () => {
    // Importing @strandcue/engine resolves node_modules -> packages/engine ->
    // package.json main (src/index.ts) -> transitive .ts specifiers. The
    // entry point re-exports from .ts files that must exist on disk for both
    // the Edge import map and Node consumers.
    expect(typeof evaluateDecision).toBe('function');
    expect(typeof replayDecisions).toBe('function');
    expect(typeof ENGINE_EVALUATOR_VERSION).toBe('string');
    expect(typeof ENGINE_SCHEMA_VERSION).toBe('string');
    expect(ReplayCaseSchema).toBeDefined();
  });

  it('evaluates a decision through the public package entry point', () => {
    const decision = evaluateDecision(
      buildInput({ rules: [rule('r-a', 'load_verified_facts', [include('cand-a')])] }),
    );
    expect(decision.status).toBe('decided');
    expect(decision.audit.trace.length).toBeGreaterThan(0);
  });

  it('replays a decision through the public package entry point', () => {
    const input: EngineInput = buildInput({
      rules: [rule('r-a', 'load_verified_facts', [include('cand-a')])],
      rulesetId: 'synthetic-ruleset-pinned',
    });
    const historical = ReplayCaseSchema.parse({
      caseId: 'resolver-case',
      input,
      decision: evaluateDecision(input),
    });
    const report = replayDecisions([historical], {
      ref: {
        rulesetId: 'synthetic-ruleset-candidate',
        contentHash: 'sha256:0000000000000000000000000000000000000000000000000000000000000000',
        schemaVersion: '1.1.0',
        evaluatorVersion: ENGINE_EVALUATOR_VERSION,
      },
      capabilities: [],
      rules: [],
    });
    expect(report.cases).toHaveLength(1);
    expect(report.cases[0].caseId).toBe('resolver-case');
  });
});
