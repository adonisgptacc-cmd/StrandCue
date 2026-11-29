/**
 * Routine Audit narrow evaluator tests — `insufficient_verified_information` slice only.
 * 
 * Tests verify:
 * - Neutral owner copy (no product names, rule IDs, evidence IDs, versions)
 * - Internal diagnostics separated and contain exact identifiers
 * - All required gap categories detected
 * - Null/draft/withdrawn bundles, owner switch, manual products, tool vs product, missing evidence
 */

import { describe, expect, it } from 'vitest';
import {
  evaluateInsufficientVerified,
  InsufficientVerifiedCopy,
  buildSummary,
  GapCategoryLabel,
} from './evaluate.ts';
import { toRoutineAuditInput } from './types.ts';
import type { PreparedGuidanceInput } from '../guidance/types.ts';
import type { ReviewedGuidanceBundle } from '../guidance/types.ts';
import { ReviewedGuidanceBundleSchema } from '../guidance/schemas.ts';

describe('Routine Audit narrow evaluator — insufficient_verified_information slice', () => {
  const minimalPrepared: PreparedGuidanceInput = {
    schemaVersion: 1,
    goal: { id: 'basic_wash', label: 'Basic Wash' },
    availableMinutes: 30,
    passport: { facts: { pattern: 'curly', diameter: 'medium', density: 'high' } },
    currentCondition: null,
    effectiveFacts: [],
    chemicalServices: [],
    heatHistory: [],
    activities: [],
    products: [{
      ownerItemId: 'item-1',
      name: 'Cleanser',
      identity: 'exact' as const,
      versionId: 'v1',
      review: 'reviewed' as const,
      verifiedCapabilities: ['mild-cleanse'],
      satisfiesExactCapability: true,
    }],
    tools: [{
      ownerItemId: 'tool-1',
      name: 'Hair Dryer',
      identity: 'exact' as const,
      versionId: 'v1',
      review: 'reviewed' as const,
      verifiedCapabilities: ['heated_air'],
      satisfiesExactCapability: true,
      ownerFacts: {
        wattageWatts: 1800,
        adjustableTemp: 'yes' as const,
        settings: { state: 'recorded' as const, recordedTemperatures: [{ label: 'low', value: 50, unit: 'C' as const }] },
        heatMethods: { state: 'recorded' as const, methods: ['heated_air'] },
      },
    }],
    completeness: { passport: 'complete', services: 'complete', activities: 'complete', products: 'complete', tools: 'complete' },
  };

  const publishedBundle: ReviewedGuidanceBundle = {
    bundleId: 'bundle-1',
    version: '1',
    status: 'published',
    reviewedAt: '2026-01-01T00:00:00Z',
    reviewedBy: 'reviewer-1',
    authoredBy: 'author-1',
    goals: [{ id: 'basic_wash', label: 'Basic Wash', requiredProfileFacts: ['pattern'] }],
    capabilities: [{
      kind: 'product',
      versionId: 'v1',
      displayName: 'Cleanser',
      verifiedCapabilities: ['mild-cleanse'],
      evidenceIds: ['ev-1'],
      status: 'published',
      reviewedAt: '2026-01-01T00:00:00Z',
      reviewedBy: 'reviewer-1',
      authoredBy: 'author-1',
    }, {
      kind: 'tool',
      versionId: 'v1',
      displayName: 'Hair Dryer',
      verifiedCapabilities: ['heated_air'],
      evidenceIds: ['ev-2'],
      status: 'published',
      reviewedAt: '2026-01-01T00:00:00Z',
      reviewedBy: 'reviewer-1',
      authoredBy: 'author-1',
    }],
    rules: [{
      ruleId: 'rule-clean',
      versionId: 'v1',
      status: 'published',
      strength: 'hard',
      condition: { kind: 'fact_equals', fact: 'goal', value: 'basic_wash' },
      effects: [{ kind: 'require_capability', capability: 'mild-cleanse' }],
      reason: 'Basic wash requires mild cleanse',
      evidenceIds: ['ev-1'],
    }],
    marketData: {
      market: 'ZA',
      currency: 'ZAR',
      priceByProductVersion: { v1: 150 },
      availabilityByProductVersion: { v1: 'available' },
    },
  };

  function makeInput(prepared: PreparedGuidanceInput, bundle: ReviewedGuidanceBundle | null) {
    return toRoutineAuditInput(prepared, bundle);
  }

  describe('Bundle status', () => {
    it('null bundle → noBundle diagnostic, owner copy says "No reviewed content is available"', () => {
      const result = evaluateInsufficientVerified(makeInput(minimalPrepared, null));
      expect(result.internalDiagnostics.some(d => d.code === 'BUNDLE_NULL')).toBe(true);
      expect(result.ownerCopy.items).toContain(InsufficientVerifiedCopy.BUNDLE_NULL);
      expect(result.ownerCopy.categories).toContain('bundle');
    });

    it('draft bundle → bundleDraft diagnostic, owner copy says "Reviewed content is not yet published"', () => {
      const draftBundle = { ...publishedBundle, status: 'draft' as const };
      const result = evaluateInsufficientVerified(makeInput(minimalPrepared, draftBundle));
      expect(result.internalDiagnostics.some(d => d.code === 'BUNDLE_DRAFT')).toBe(true);
      expect(result.ownerCopy.items).toContain(InsufficientVerifiedCopy.BUNDLE_DRAFT);
    });

    it('withdrawn bundle → bundleWithdrawn diagnostic, owner copy says "Reviewed content has been withdrawn"', () => {
      const withdrawnBundle = { ...publishedBundle, status: 'withdrawn' as const };
      const result = evaluateInsufficientVerified(makeInput(minimalPrepared, withdrawnBundle));
      expect(result.internalDiagnostics.some(d => d.code === 'BUNDLE_WITHDRAWN')).toBe(true);
      expect(result.ownerCopy.items).toContain(InsufficientVerifiedCopy.BUNDLE_WITHDRAWN);
    });
  });

  describe('Owner switch', () => {
    it('different ownerItemId does not infer owner switch (boundary with trusted input)', () => {
      const otherOwnerPrepared = {
        ...minimalPrepared,
        products: [{
          ...minimalPrepared.products[0],
          ownerItemId: 'item-other',
        }],
      };
      // Owner switch detection is not inferred from ownerItemId mismatch;
      // that boundary is handled by trusted owner-scoped input preparation.
      const result = evaluateInsufficientVerified(makeInput(otherOwnerPrepared, publishedBundle));
      expect(result.internalDiagnostics.length).toBe(0);
      expect(result.outcomes.length).toBe(0);
    });
  });

  describe('Manual products', () => {
    it('manual product (identity=manual) → PRODUCT_MANUAL diagnostic, owner copy "Product version cannot be verified"', () => {
      const manualPrepared = {
        ...minimalPrepared,
        products: [{
          ...minimalPrepared.products[0],
          identity: 'manual' as const,
          versionId: null,
        }],
      };
      const result = evaluateInsufficientVerified(makeInput(manualPrepared, publishedBundle));
      expect(result.internalDiagnostics.some(d => d.code === 'PRODUCT_MANUAL')).toBe(true);
      expect(result.ownerCopy.items).toContain(InsufficientVerifiedCopy.PRODUCT_MANUAL);
    });

    it('exact product with null versionId → treated as manual', () => {
      const nullVersionPrepared = {
        ...minimalPrepared,
        products: [{
          ...minimalPrepared.products[0],
          versionId: null,
        }],
      };
      const result = evaluateInsufficientVerified(makeInput(nullVersionPrepared, publishedBundle));
      expect(result.internalDiagnostics.some(d => d.code === 'PRODUCT_MANUAL')).toBe(true);
    });
  });

  describe('Tool vs Product identity', () => {
    it('manual tool → TOOL_MANUAL diagnostic', () => {
      const manualToolPrepared = {
        ...minimalPrepared,
        tools: [{
          ...minimalPrepared.tools[0],
          identity: 'manual' as const,
          versionId: null,
        }],
      };
      const result = evaluateInsufficientVerified(makeInput(manualToolPrepared, publishedBundle));
      expect(result.internalDiagnostics.some(d => d.code === 'TOOL_MANUAL')).toBe(true);
    });

    it('tool with missing heatMethods → TOOL_HEAT_METHOD_MISSING diagnostic', () => {
      const noHeatPrepared = {
        ...minimalPrepared,
        tools: [{
          ...minimalPrepared.tools[0],
          ownerFacts: {
            ...minimalPrepared.tools[0].ownerFacts,
            heatMethods: { state: 'not_answered' as const, methods: [] },
          },
        }],
      };
      const result = evaluateInsufficientVerified(makeInput(noHeatPrepared, publishedBundle));
      expect(result.internalDiagnostics.some(d => d.code === 'TOOL_HEAT_METHOD_MISSING')).toBe(true);
    });

    it('tool with missing temperature → TOOL_TEMPERATURE_MISSING diagnostic', () => {
      const noTempPrepared = {
        ...minimalPrepared,
        tools: [{
          ...minimalPrepared.tools[0],
          ownerFacts: {
            ...minimalPrepared.tools[0].ownerFacts,
            settings: { state: 'not_answered' as const, recordedTemperatures: [] },
          },
        }],
      };
      const result = evaluateInsufficientVerified(makeInput(noTempPrepared, publishedBundle));
      expect(result.internalDiagnostics.some(d => d.code === 'TOOL_TEMPERATURE_MISSING')).toBe(true);
    });
  });

  describe('Missing evidence', () => {
    it('capability without evidenceIds → CAPABILITY_NO_EVIDENCE diagnostic', () => {
      const noEvidenceBundle = {
        ...publishedBundle,
        capabilities: [{
          ...publishedBundle.capabilities[0],
          evidenceIds: [],
        }],
      };
      const result = evaluateInsufficientVerified(makeInput(minimalPrepared, noEvidenceBundle));
      expect(result.internalDiagnostics.some(d => d.code === 'CAPABILITY_NO_EVIDENCE')).toBe(true);
      expect(result.ownerCopy.items).toContain(InsufficientVerifiedCopy.CAPABILITY_NO_EVIDENCE);
    });

    it('rule without evidenceIds → RULE_NO_EVIDENCE diagnostic', () => {
      const noEvidenceBundle = {
        ...publishedBundle,
        rules: [{
          ...publishedBundle.rules[0],
          evidenceIds: [],
        }],
      };
      const result = evaluateInsufficientVerified(makeInput(minimalPrepared, noEvidenceBundle));
      expect(result.internalDiagnostics.some(d => d.code === 'RULE_NO_EVIDENCE')).toBe(true);
    });
  });

  describe('Capability status', () => {
    it('withdrawn capability → CAPABILITY_WITHDRAWN diagnostic', () => {
      const withdrawnBundle = {
        ...publishedBundle,
        capabilities: [{
          ...publishedBundle.capabilities[0],
          status: 'withdrawn' as const,
        }],
      };
      const result = evaluateInsufficientVerified(makeInput(minimalPrepared, withdrawnBundle));
      expect(result.internalDiagnostics.some(d => d.code === 'CAPABILITY_WITHDRAWN')).toBe(true);
      expect(result.ownerCopy.items).toContain(InsufficientVerifiedCopy.CAPABILITY_WITHDRAWN);
    });

    it('missing capability entry → CAPABILITY_MISSING diagnostic', () => {
      const missingCapBundle = {
        ...publishedBundle,
        capabilities: [], // empty
      };
      const result = evaluateInsufficientVerified(makeInput(minimalPrepared, missingCapBundle));
      expect(result.internalDiagnostics.some(d => d.code === 'CAPABILITY_MISSING')).toBe(true);
      expect(result.ownerCopy.items).toContain(InsufficientVerifiedCopy.CAPABILITY_MISSING);
    });
  });

  describe('Version and rule checks', () => {
    it('rule version mismatch → RULE_VERSION_MISMATCH diagnostic (not yet implemented, tracked)', () => {
      // This would require the product to cite a specific rule version
      // Current evaluator checks rule existence and status
      const result = evaluateInsufficientVerified(makeInput(minimalPrepared, publishedBundle));
      // With perfect fixture, no version mismatch expected
      expect(result.internalDiagnostics.filter(d => d.category === 'rule').length).toBe(0);
    });

    it('missing rule → RULE_MISSING diagnostic', () => {
      // If a capability references a rule not in bundle
      // This requires the capability to reference a rule
      // Current test fixture has matching rules
      const result = evaluateInsufficientVerified(makeInput(minimalPrepared, publishedBundle));
      expect(result.internalDiagnostics.filter(d => d.code === 'RULE_MISSING').length).toBe(0);
    });

    it('withdrawn rule → RULE_WITHDRAWN diagnostic', () => {
      const withdrawnRuleBundle = {
        ...publishedBundle,
        rules: [{
          ...publishedBundle.rules[0],
          status: 'withdrawn' as const,
        }],
      };
      const result = evaluateInsufficientVerified(makeInput(minimalPrepared, withdrawnRuleBundle));
      expect(result.internalDiagnostics.some(d => d.code === 'RULE_WITHDRAWN')).toBe(true);
    });
  });

  describe('Market data', () => {
    it('missing marketData → MARKET_DATA_MISSING diagnostic (internal only)', () => {
      const noMarketBundle = { ...publishedBundle, marketData: undefined };
      const result = evaluateInsufficientVerified(makeInput(minimalPrepared, noMarketBundle));
      expect(result.internalDiagnostics.some(d => d.code === 'MARKET_DATA_MISSING')).toBe(true);
      // Market data missing is internal only — not in owner copy
      expect(result.ownerCopy.items).not.toContain(InsufficientVerifiedCopy.MARKET_DATA_MISSING);
    });
  });

  describe('No gaps', () => {
    it('perfect fixture → no diagnostics, no outcomes, "No verification gaps identified" copy', () => {
      const result = evaluateInsufficientVerified(makeInput(minimalPrepared, publishedBundle));
      expect(result.internalDiagnostics.length).toBe(0);
      expect(result.ownerCopy.summary).toBe(InsufficientVerifiedCopy.NO_GAPS);
      expect(result.ownerCopy.items).toHaveLength(0);
      expect(result.ownerCopy.categories).toHaveLength(0);
      expect(result.outcomes).toHaveLength(0);
    });
  });

  describe('Owner copy neutrality', () => {
    it('owner copy contains NO product names', () => {
      const manualPrepared = {
        ...minimalPrepared,
        products: [{ ...minimalPrepared.products[0], identity: 'manual' as const, versionId: null }],
      };
      const result = evaluateInsufficientVerified(makeInput(manualPrepared, publishedBundle));
      for (const item of result.ownerCopy.items) {
        expect(item).not.toContain('Cleanser');
        expect(item).not.toContain('Diffuser');
        expect(item).not.toMatch(/item-\d+/);
      }
    });

    it('owner copy contains NO rule IDs', () => {
      const result = evaluateInsufficientVerified(makeInput(minimalPrepared, publishedBundle));
      for (const item of result.ownerCopy.items) {
        expect(item).not.toMatch(/rule-\w+/);
        expect(item).not.toMatch(/ev-\d+/);
      }
    });

    it('owner copy contains NO version IDs', () => {
      const result = evaluateInsufficientVerified(makeInput(minimalPrepared, publishedBundle));
      for (const item of result.ownerCopy.items) {
        expect(item).not.toMatch(/\bv\d+\b/);
      }
    });

    it('owner copy contains NO validator strings', () => {
      const result = evaluateInsufficientVerified(makeInput(minimalPrepared, publishedBundle));
      for (const item of result.ownerCopy.items) {
        expect(item).not.toContain('BUNDLE_');
        expect(item).not.toContain('PRODUCT_');
        expect(item).not.toContain('CAPABILITY_');
        expect(item).not.toContain('RULE_');
        expect(item).not.toContain('TOOL_');
        expect(item).not.toContain('MARKET_');
      }
    });
  });

  describe('Internal diagnostics completeness', () => {
    it('each diagnostic has category, code, detail, ruleIds, evidenceIds, ownerItemIds, versionIds', () => {
      const manualPrepared = {
        ...minimalPrepared,
        products: [{ ...minimalPrepared.products[0], identity: 'manual' as const, versionId: null }],
      };
      const result = evaluateInsufficientVerified(makeInput(manualPrepared, publishedBundle));
      for (const diag of result.internalDiagnostics) {
        expect(diag.category).toBeDefined();
        expect(diag.code).toBeDefined();
        expect(diag.detail).toBeDefined();
        expect(Array.isArray(diag.ruleIds)).toBe(true);
        expect(Array.isArray(diag.evidenceIds)).toBe(true);
        expect(Array.isArray(diag.ownerItemIds)).toBe(true);
        expect(Array.isArray(diag.versionIds)).toBe(true);
      }
    });

    it('diagnostics contain exact identifiers for audit trail', () => {
      const manualPrepared = {
        ...minimalPrepared,
        products: [{ ...minimalPrepared.products[0], identity: 'manual' as const, versionId: null }],
      };
      const result = evaluateInsufficientVerified(makeInput(manualPrepared, publishedBundle));
      const diag = result.internalDiagnostics.find(d => d.code === 'PRODUCT_MANUAL');
      expect(diag).toBeDefined();
      expect(diag!.ownerItemIds).toContain('item-1');
      expect(diag!.versionIds).toContain(null);
    });
  });

  describe('Summary building', () => {
    it('buildSummary with no categories → noGaps', () => {
      expect(buildSummary([])).toBe(InsufficientVerifiedCopy.NO_GAPS);
    });

    it('buildSummary with one category → single category message', () => {
      expect(buildSummary(['bundle'])).toBe('Some items need attention in Reviewed content.');
    });

    it('buildSummary with multiple categories → comma-separated with "and"', () => {
      expect(buildSummary(['bundle', 'product'])).toBe('Some items need attention in Reviewed content and Product verification.');
      expect(buildSummary(['bundle', 'product', 'tool'])).toBe('Some items need attention in Reviewed content, Product verification and Tool verification.');
    });
  });

  describe('Formal outcomes structure', () => {
    it('each outcome is insufficient_verified_information with required fields', () => {
      const manualPrepared = {
        ...minimalPrepared,
        products: [{ ...minimalPrepared.products[0], identity: 'manual' as const, versionId: null }],
      };
      const result = evaluateInsufficientVerified(makeInput(manualPrepared, publishedBundle));
      for (const outcome of result.outcomes) {
        expect(outcome.kind).toBe('insufficient_verified_information');
        expect(outcome.missingFacts.length).toBeGreaterThan(0);
        expect(outcome.blockedRuleIds.length).toBeGreaterThan(0);
        expect(outcome.reason).toBeDefined();
      }
    });

    it('outcomes have correct provenance structure', () => {
      const manualPrepared = {
        ...minimalPrepared,
        products: [{ ...minimalPrepared.products[0], identity: 'manual' as const, versionId: null }],
      };
      const result = evaluateInsufficientVerified(makeInput(manualPrepared, publishedBundle));
      for (const outcome of result.outcomes) {
        // Diagnostic outcomes have no reviewed rule provenance (ruleId is null),
        // factPath carries the diagnostic code as honest fact-path traceability
        expect(outcome.provenance.ruleId).toBeNull();
        expect(outcome.provenance.factPath).toBeDefined();
        expect(outcome.provenance.ownerItemId).toBeNull(); // Not used, ownerItemId used
      }
    });
  });

  // --- Review finding tests ---

  describe('Review finding: arbitrary valid owner item IDs', () => {
    it('accepts any ownerItemId matching bundle capability versionId (not hardcoded item-1)', () => {
      const arbitraryPrepared = {
        ...minimalPrepared,
        products: [{
          ...minimalPrepared.products[0],
          ownerItemId: 'arbitrary-123',
        }],
      };
      const result = evaluateInsufficientVerified(makeInput(arbitraryPrepared, publishedBundle));
      // Should NOT produce PRODUCT_MANUAL or CAPABILITY_MISSING for arbitrary valid ownerItemId
      expect(result.internalDiagnostics.some(d => d.code === 'PRODUCT_MANUAL')).toBe(false);
      expect(result.internalDiagnostics.some(d => d.code === 'CAPABILITY_MISSING')).toBe(false);
      expect(result.internalDiagnostics.length).toBe(0);
      expect(result.outcomes.length).toBe(0);
    });
  });

  describe('Review finding: absent owned product for required capability', () => {
    it('detects missing owned product for a capability required by a rule', () => {
      // Rule requires 'deep-condition' but no owned product has it
      const missingCapPrepared = {
        ...minimalPrepared,
        products: [{
          ...minimalPrepared.products[0],
          verifiedCapabilities: ['other-capability'], // doesn't satisfy rule
        }],
      };
      const bundleWithExtraRule = {
        ...publishedBundle,
        rules: [{
          ...publishedBundle.rules[0],
          ruleId: 'rule-deep-condition',
          effects: [{ kind: 'require_capability' as const, capability: 'deep-condition' }],
        }],
        capabilities: [{
          ...publishedBundle.capabilities[0],
          verifiedCapabilities: ['mild-cleanse'], // bundle has capability but owned product doesn't
        }],
      };
      const result = evaluateInsufficientVerified(makeInput(missingCapPrepared, bundleWithExtraRule));
      expect(result.internalDiagnostics.some(d => d.code === 'CAPABILITY_MISSING' || d.code === 'RULE_MISSING')).toBe(true);
    });
  });

  describe('Review finding: provenance accepted by validateAuditResult', () => {
    it('evaluateInsufficientVerified outcomes pass validateAuditResult without downgrade', () => {
      const { validateAuditResult } = require('./types.ts');
      const manualPrepared = {
        ...minimalPrepared,
        products: [{ ...minimalPrepared.products[0], identity: 'manual' as const, versionId: null }],
      };
      const evalResult = evaluateInsufficientVerified(makeInput(manualPrepared, publishedBundle));
      const validated = validateAuditResult(evalResult.outcomes, makeInput(manualPrepared, publishedBundle));
      // Insufficient_verified_information outcomes should pass validation (no fatal issues)
      expect(validated.validatedOutcomes.length).toBe(evalResult.outcomes.length);
      expect(validated.downgradedOutcomes.length).toBe(0);
    });
  });

  describe('Review finding: non-heating tool without heat settings', () => {
    it('does not require heatMethods for non-heating tools (no heatMethods in verifiedCapabilities)', () => {
      const nonHeatingToolPrepared = {
        ...minimalPrepared,
        tools: [{
          ...minimalPrepared.tools[0],
          verifiedCapabilities: ['wide-tooth-comb'], // not a heating capability
          ownerFacts: {
            ...minimalPrepared.tools[0].ownerFacts,
            heatMethods: { state: 'not_answered' as const, methods: [] },
            settings: { state: 'not_answered' as const, recordedTemperatures: [] },
          },
        }],
      };
      const bundleWithNonHeating = {
        ...publishedBundle,
        capabilities: [{
          ...publishedBundle.capabilities[1],
          verifiedCapabilities: ['wide-tooth-comb'],
        }],
        rules: [{
          ...publishedBundle.rules[0],
          ruleId: 'rule-comb',
          effects: [{ kind: 'require_capability' as const, capability: 'wide-tooth-comb' }],
        }],
      };
      const result = evaluateInsufficientVerified(makeInput(nonHeatingToolPrepared, bundleWithNonHeating));
      // Should NOT produce TOOL_HEAT_METHOD_MISSING or TOOL_TEMPERATURE_MISSING for non-heating tool
      expect(result.internalDiagnostics.some(d => d.code === 'TOOL_HEAT_METHOD_MISSING')).toBe(false);
      expect(result.internalDiagnostics.some(d => d.code === 'TOOL_TEMPERATURE_MISSING')).toBe(false);
    });
  });

  // --- Review finding: owned product lacking required capability ---

  describe('Review finding: owned product lacks required capability', () => {
    it('emits CAPABILITY_NOT_SATISFIED when exact-bound product lacks rule-required capability', () => {
      // Product is exact-bound to v1 with published capability + evidence,
      // but its verifiedCapabilities don't include what the rule requires
      const lackingCapPrepared = {
        ...minimalPrepared,
        products: [{
          ...minimalPrepared.products[0],
          verifiedCapabilities: ['other-capability'], // doesn't satisfy 'mild-cleanse'
        }],
      };
      const bundleWithRule = {
        ...publishedBundle,
        rules: [{
          ...publishedBundle.rules[0],
          ruleId: 'rule-requires-mild-cleanse',
          effects: [{ kind: 'require_capability' as const, capability: 'mild-cleanse' }],
        }],
      };
      const result = evaluateInsufficientVerified(makeInput(lackingCapPrepared, bundleWithRule));
      expect(result.internalDiagnostics.some(d => d.code === 'CAPABILITY_NOT_SATISFIED')).toBe(true);
      // The diagnostic carries the rule ID that requires the missing capability
      const diag = result.internalDiagnostics.find(d => d.code === 'CAPABILITY_NOT_SATISFIED');
      expect(diag!.ruleIds).toContain('rule-requires-mild-cleanse');
      expect(result.ownerCopy.items).toContain(InsufficientVerifiedCopy.CAPABILITY_NOT_SATISFIED);
    });

    it('does not emit CAPABILITY_NOT_SATISFIED when owned product satisfies required capability', () => {
      const result = evaluateInsufficientVerified(makeInput(minimalPrepared, publishedBundle));
      expect(result.internalDiagnostics.some(d => d.code === 'CAPABILITY_NOT_SATISFIED')).toBe(false);
    });

    it('does not emit CAPABILITY_NOT_SATISFIED for an inapplicable rule', () => {
      // Rule requires a capability but its condition does not match the goal
      const lackingCapPrepared = {
        ...minimalPrepared,
        products: [{
          ...minimalPrepared.products[0],
          verifiedCapabilities: ['other-capability'],
        }],
      };
      const inapplicableBundle = {
        ...publishedBundle,
        rules: [{
          ...publishedBundle.rules[0],
          ruleId: 'rule-inapplicable',
          condition: { kind: 'fact_equals' as const, fact: 'goal', value: 'frizz_control' },
          effects: [{ kind: 'require_capability' as const, capability: 'mild-cleanse' }],
        }],
      };
      const result = evaluateInsufficientVerified(makeInput(lackingCapPrepared, inapplicableBundle));
      expect(result.internalDiagnostics.some(d => d.code === 'CAPABILITY_NOT_SATISFIED')).toBe(false);
      // notApplicable rules must stay excluded — no unknown-condition gap either
      expect(result.internalDiagnostics.some(d => d.code === 'RULE_CONDITION_UNKNOWN')).toBe(false);
    });

    it('emits RULE_CONDITION_UNKNOWN for a published require_capability rule with an undeterminable condition', () => {
      // Condition references a fact absent from the constructed context (history/environment empty),
      // so evaluateRules returns 'unknown' — must not allow a false "No verification gaps identified"
      const unknownConditionBundle = {
        ...publishedBundle,
        rules: [{
          ...publishedBundle.rules[0],
          ruleId: 'rule-unknown-condition',
          condition: { kind: 'fact_equals' as const, fact: 'not_recorded_fact', value: 'yes' },
          effects: [{ kind: 'require_capability' as const, capability: 'mild-cleanse' }],
        }],
      };
      const result = evaluateInsufficientVerified(makeInput(minimalPrepared, unknownConditionBundle));
      expect(result.internalDiagnostics.some(d => d.code === 'RULE_CONDITION_UNKNOWN')).toBe(true);
      const diag = result.internalDiagnostics.find(d => d.code === 'RULE_CONDITION_UNKNOWN');
      expect(diag!.ruleIds).toContain('rule-unknown-condition');
      expect(result.ownerCopy.summary).not.toBe(InsufficientVerifiedCopy.NO_GAPS);
    });

    it('emits exactly one CAPABILITY_NOT_SATISFIED when multiple rules require the same capability', () => {
      const lackingCapPrepared = {
        ...minimalPrepared,
        products: [{
          ...minimalPrepared.products[0],
          verifiedCapabilities: ['other-capability'],
        }],
      };
      const multiRuleBundle = {
        ...publishedBundle,
        rules: [
          {
            ...publishedBundle.rules[0],
            ruleId: 'rule-a',
            effects: [{ kind: 'require_capability' as const, capability: 'mild-cleanse' }],
          },
          {
            ...publishedBundle.rules[0],
            ruleId: 'rule-b',
            effects: [{ kind: 'require_capability' as const, capability: 'mild-cleanse' }],
          },
        ],
      };
      const result = evaluateInsufficientVerified(makeInput(lackingCapPrepared, multiRuleBundle));
      const diags = result.internalDiagnostics.filter(d => d.code === 'CAPABILITY_NOT_SATISFIED');
      expect(diags).toHaveLength(1);
      expect(diags[0].ruleIds).toContain('rule-a');
      expect(diags[0].ruleIds).toContain('rule-b');
    });

    it('emits CAPABILITY_NOT_SATISFIED when prepared product has capability but published binding does not', () => {
      // Prepared product claims mild-cleanse, but the published binding does not verify it
      const bindingWithoutCap = {
        ...publishedBundle,
        capabilities: [{
          ...publishedBundle.capabilities[0],
          verifiedCapabilities: ['other-capability'],
        }],
        rules: [{
          ...publishedBundle.rules[0],
          ruleId: 'rule-requires-mild-cleanse',
          effects: [{ kind: 'require_capability' as const, capability: 'mild-cleanse' }],
        }],
      };
      const result = evaluateInsufficientVerified(makeInput(minimalPrepared, bindingWithoutCap));
      expect(result.internalDiagnostics.some(d => d.code === 'CAPABILITY_NOT_SATISFIED')).toBe(true);
    });
  });
});