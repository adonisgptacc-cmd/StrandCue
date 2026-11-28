/**
 * Routine Audit domain contract tests.
 * These tests define the expected contracts before implementation.
 * Negative tests verify that invalid inputs are rejected.
 */

import { describe, expect, it } from 'vitest';
import {
  RoutineAuditOutcomeKindSchema,
  AuditProvenanceSchema,
  FactValueSchema,
  KeepOutcomeSchema,
  UseLessOftenOutcomeSchema,
  ChangeOrderOutcomeSchema,
  FunctionalDuplicateOutcomeSchema,
  UnsupportedCombinationOutcomeSchema,
  MissingPrerequisiteOutcomeSchema,
  MissingCategoryOutcomeSchema,
  NoPurchaseNeededOutcomeSchema,
  InsufficientVerifiedInformationOutcomeSchema,
  RoutineAuditOutcomeSchema,
  RoutineAuditInputSchema,
  RoutineAuditResultSchema,
  RoutineAuditRuleEffectKindSchema,
  toRoutineAuditInput,
  type RoutineAuditOutcome,
  type RoutineAuditInput,
  type RoutineAuditResult,
} from './types.ts';
import type { PreparedGuidanceInput } from '../guidance/types.ts';
import type { ReviewedGuidanceBundle } from '../guidance/types.ts';

describe('Routine Audit domain contracts', () => {
  describe('Outcome kinds (RA-01)', () => {
    it('defines exactly nine canonical outcome kinds', () => {
      const kinds = RoutineAuditOutcomeKindSchema.options;
      expect(kinds).toHaveLength(9);
      expect(kinds).toEqual([
        'keep',
        'use_less_often',
        'change_order',
        'functional_duplicate',
        'unsupported_combination',
        'missing_prerequisite',
        'missing_category',
        'no_purchase_needed',
        'insufficient_verified_information',
      ]);
    });

    it('rejects unknown outcome kinds', () => {
      expect(() => RoutineAuditOutcomeKindSchema.parse('unknown_kind')).toThrow();
      expect(() => RoutineAuditOutcomeKindSchema.parse('score')).toThrow();
      expect(() => RoutineAuditOutcomeKindSchema.parse('fit_percentage')).toThrow();
    });
  });

  describe('FactValueSchema', () => {
    it('accepts valid FactValue types', () => {
      expect(FactValueSchema.parse('string')).toBe('string');
      expect(FactValueSchema.parse(42)).toBe(42);
      expect(FactValueSchema.parse(true)).toBe(true);
      expect(FactValueSchema.parse(false)).toBe(false);
      expect(FactValueSchema.parse(null)).toBeNull();
    });

    it('rejects invalid FactValue types', () => {
      expect(() => FactValueSchema.parse({})).toThrow();
      expect(() => FactValueSchema.parse([])).toThrow();
      expect(() => FactValueSchema.parse(undefined)).toThrow();
      expect(() => FactValueSchema.parse(NaN)).toThrow();
      expect(() => FactValueSchema.parse(Infinity)).toThrow();
    });
  });

  describe('AuditProvenance (RA-02)', () => {
    it('accepts complete provenance', () => {
      const provenance = AuditProvenanceSchema.parse({
        ruleId: 'rule-001',
        ruleVersionId: 'v1',
        factPath: 'passport.facts.pattern',
        productId: 'prod-123',
        productVersionId: 'v2',
      });
      expect(provenance.ruleId).toBe('rule-001');
      expect(provenance.ruleVersionId).toBe('v1');
      expect(provenance.factPath).toBe('passport.facts.pattern');
      expect(provenance.productId).toBe('prod-123');
      expect(provenance.productVersionId).toBe('v2');
    });

    it('allows nullable fields when not applicable', () => {
      const provenance = AuditProvenanceSchema.parse({
        ruleId: null,
        ruleVersionId: null,
        factPath: null,
        productId: null,
        productVersionId: null,
      });
      expect(provenance.ruleId).toBeNull();
      expect(provenance.productId).toBeNull();
    });
  });

  describe('Individual outcome payloads - positive cases', () => {
    const baseProvenance = {
      ruleId: 'rule-001',
      ruleVersionId: 'v1',
      factPath: 'passport.facts.pattern',
      productId: 'prod-123',
      productVersionId: 'v2',
    };

    it('keep outcome requires provenance with ruleId or factPath', () => {
      // Valid: has ruleId
      const valid1 = KeepOutcomeSchema.parse({
        kind: 'keep',
        productId: 'prod-123',
        productVersionId: 'v2',
        productName: 'Gentle Cleanser',
        provenance: { ...baseProvenance, ruleId: 'rule-001', factPath: null },
        reason: 'Satisfies mild-cleanse requirement for basic_wash via rule-001',
      });
      expect(valid1.provenance.ruleId).toBe('rule-001');

      // Valid: has factPath
      const valid2 = KeepOutcomeSchema.parse({
        kind: 'keep',
        productId: 'prod-123',
        productVersionId: 'v2',
        productName: 'Gentle Cleanser',
        provenance: { ...baseProvenance, ruleId: null, factPath: 'products[0].verifiedCapabilities' },
        reason: 'Verified capability mild-cleanse present',
      });
      expect(valid2.provenance.factPath).toBe('products[0].verifiedCapabilities');
    });

    it('use_less_often outcome requires ruleId provenance', () => {
      const outcome = UseLessOftenOutcomeSchema.parse({
        kind: 'use_less_often',
        productId: 'prod-123',
        productVersionId: 'v2',
        productName: 'Protein Treatment',
        provenance: { ...baseProvenance, ruleId: 'rule-freq-001' },
        recommendedFrequency: 'at most 1 per wash_session',
        reason: 'Frequency rule limits protein to weekly',
      });
      expect(outcome.provenance.ruleId).toBe('rule-freq-001');
    });

    it('change_order outcome requires ruleId provenance and non-empty orderingRuleIds', () => {
      const outcome = ChangeOrderOutcomeSchema.parse({
        kind: 'change_order',
        productId: 'prod-123',
        productVersionId: 'v2',
        productName: 'Conditioner',
        provenance: { ...baseProvenance, ruleId: 'rule-order-001' },
        currentPosition: 3,
        recommendedPosition: 1,
        orderingRuleIds: ['rule-order-001'],
        reason: 'Conditioner must come before leave-in per rule-order-001',
      });
      expect(outcome.orderingRuleIds).toHaveLength(1);
    });

    it('functional_duplicate outcome requires non-empty duplicates and provenance', () => {
      const outcome = FunctionalDuplicateOutcomeSchema.parse({
        kind: 'functional_duplicate',
        productId: 'prod-123',
        productVersionId: 'v2',
        productName: 'Cleanser A',
        duplicates: [{
          productId: 'prod-456',
          productVersionId: 'v1',
          productName: 'Cleanser B',
        }],
        provenance: { ...baseProvenance, ruleId: 'rule-cap-001' },
        sharedCapability: 'mild-cleanse',
        reason: 'Both provide mild-cleanse for basic_wash per rule-cap-001',
      });
      expect(outcome.duplicates).toHaveLength(1);
      expect(outcome.sharedCapability).toBe('mild-cleanse');
    });

    it('unsupported_combination outcome requires conflictRuleId', () => {
      const outcome = UnsupportedCombinationOutcomeSchema.parse({
        kind: 'unsupported_combination',
        productId: 'prod-123',
        productVersionId: 'v2',
        productName: 'Retinol Serum',
        provenance: { ...baseProvenance, ruleId: 'rule-incompat-001' },
        conflictingProductId: 'prod-456',
        conflictingProductVersionId: 'v1',
        conflictingProductName: 'AHA Toner',
        conflictRuleId: 'rule-incompat-001',
        reason: 'Retinol and AHA cannot be combined per rule-incompat-001',
      });
      expect(outcome.conflictRuleId).toBe('rule-incompat-001');
    });

    it('missing_prerequisite outcome requires requiringRuleId', () => {
      const outcome = MissingPrerequisiteOutcomeSchema.parse({
        kind: 'missing_prerequisite',
        requiredCapability: 'heat_protection',
        provenance: { ...baseProvenance, ruleId: 'rule-heat-001' },
        requiringRuleId: 'rule-heat-001',
        dependentProductId: 'prod-123',
        dependentProductVersionId: 'v2',
        reason: 'Flat iron requires heat protection per rule-heat-001',
      });
      expect(outcome.requiringRuleId).toBe('rule-heat-001');
    });

    it('missing_category outcome requires non-empty requiringRuleIds', () => {
      const outcome = MissingCategoryOutcomeSchema.parse({
        kind: 'missing_category',
        missingCategory: 'deep_conditioner',
        provenance: { ...baseProvenance, ruleId: 'rule-routine-001' },
        requiringRuleIds: ['rule-routine-001'],
        reason: 'Weekly deep conditioning required but no product covers it',
      });
      expect(outcome.requiringRuleIds).toHaveLength(1);
    });

    it('no_purchase_needed outcome requires provenance and non-empty satisfiedCapabilities', () => {
      const outcome = NoPurchaseNeededOutcomeSchema.parse({
        kind: 'no_purchase_needed',
        provenance: { ...baseProvenance, ruleId: 'rule-routine-001' },
        goal: 'basic_wash',
        satisfiedCapabilities: ['mild-cleanse', 'condition', 'leave_in'],
        reason: 'All required capabilities covered by owned products per rule-routine-001',
      });
      expect(outcome.satisfiedCapabilities).toHaveLength(3);
    });

    it('insufficient_verified_information outcome requires non-empty missingFacts and blockedRuleIds', () => {
      const outcome = InsufficientVerifiedInformationOutcomeSchema.parse({
        kind: 'insufficient_verified_information',
        productId: 'prod-123',
        productVersionId: 'v2',
        productName: 'Unknown Product',
        provenance: { ...baseProvenance, ruleId: 'rule-clean-001' },
        missingFacts: ['verifiedCapabilities', 'directions'],
        blockedRuleIds: ['rule-clean-001', 'rule-condition-001'],
        reason: 'Product has no reviewed capabilities; cannot verify suitability',
      });
      expect(outcome.missingFacts).toHaveLength(2);
      expect(outcome.blockedRuleIds).toHaveLength(2);
    });
  });

  describe('Individual outcome payloads - negative cases (provenance requirements)', () => {
    const baseProvenance = {
      ruleId: null,
      ruleVersionId: null,
      factPath: null,
      productId: 'prod-123',
      productVersionId: 'v2',
    };

    it('keep outcome REJECTED when provenance has neither ruleId nor factPath', () => {
      expect(() => KeepOutcomeSchema.parse({
        kind: 'keep',
        productId: 'prod-123',
        productVersionId: 'v2',
        productName: 'Gentle Cleanser',
        provenance: baseProvenance, // Both null
        reason: 'Satisfies mild-cleanse requirement',
      })).toThrow(/keep outcome requires ruleId or factPath provenance/);
    });

    it('use_less_often outcome REJECTED when provenance lacks ruleId', () => {
      expect(() => UseLessOftenOutcomeSchema.parse({
        kind: 'use_less_often',
        productId: 'prod-123',
        productVersionId: 'v2',
        productName: 'Protein Treatment',
        provenance: baseProvenance, // ruleId null
        recommendedFrequency: 'at most 1 per wash_session',
        reason: 'Frequency rule limits protein to weekly',
      })).toThrow(/use_less_often outcome requires ruleId provenance/);
    });

    it('change_order outcome REJECTED when provenance lacks ruleId', () => {
      expect(() => ChangeOrderOutcomeSchema.parse({
        kind: 'change_order',
        productId: 'prod-123',
        productVersionId: 'v2',
        productName: 'Conditioner',
        provenance: baseProvenance,
        currentPosition: 3,
        recommendedPosition: 1,
        orderingRuleIds: ['rule-order-001'],
        reason: 'Conditioner must come before leave-in',
      })).toThrow(/change_order outcome requires ruleId provenance/);
    });

    it('change_order outcome REJECTED when orderingRuleIds is empty', () => {
      expect(() => ChangeOrderOutcomeSchema.parse({
        kind: 'change_order',
        productId: 'prod-123',
        productVersionId: 'v2',
        productName: 'Conditioner',
        provenance: { ...baseProvenance, ruleId: 'rule-order-001' },
        currentPosition: 3,
        recommendedPosition: 1,
        orderingRuleIds: [], // Empty
        reason: 'Conditioner must come before leave-in',
      })).toThrow(/orderingRuleIds/);
    });

    it('functional_duplicate outcome REJECTED when duplicates is empty', () => {
      expect(() => FunctionalDuplicateOutcomeSchema.parse({
        kind: 'functional_duplicate',
        productId: 'prod-123',
        productVersionId: 'v2',
        productName: 'Cleanser A',
        duplicates: [], // Empty
        provenance: { ...baseProvenance, ruleId: 'rule-cap-001' },
        sharedCapability: 'mild-cleanse',
        reason: 'Both provide mild-cleanse',
      })).toThrow(/duplicates/);
    });

    it('unsupported_combination outcome REJECTED when conflictRuleId missing', () => {
      expect(() => UnsupportedCombinationOutcomeSchema.parse({
        kind: 'unsupported_combination',
        productId: 'prod-123',
        productVersionId: 'v2',
        productName: 'Retinol Serum',
        provenance: { ...baseProvenance, ruleId: 'rule-incompat-001' },
        conflictingProductId: 'prod-456',
        conflictingProductVersionId: 'v1',
        conflictingProductName: 'AHA Toner',
        conflictRuleId: '', // Empty string
        reason: 'Retinol and AHA cannot be combined',
      })).toThrow(); // conflictRuleId is z.string() which requires non-empty
    });

    it('missing_prerequisite outcome REJECTED when requiringRuleId missing', () => {
      expect(() => MissingPrerequisiteOutcomeSchema.parse({
        kind: 'missing_prerequisite',
        requiredCapability: 'heat_protection',
        provenance: { ...baseProvenance, ruleId: 'rule-heat-001' },
        requiringRuleId: '', // Empty
        dependentProductId: 'prod-123',
        dependentProductVersionId: 'v2',
        reason: 'Flat iron requires heat protection',
      })).toThrow();
    });

    it('missing_category outcome REJECTED when requiringRuleIds is empty', () => {
      expect(() => MissingCategoryOutcomeSchema.parse({
        kind: 'missing_category',
        missingCategory: 'deep_conditioner',
        provenance: { ...baseProvenance, ruleId: 'rule-routine-001' },
        requiringRuleIds: [], // Empty
        reason: 'Weekly deep conditioning required',
      })).toThrow(/requiringRuleIds/);
    });

    it('no_purchase_needed outcome REJECTED when provenance has neither ruleId nor factPath', () => {
      expect(() => NoPurchaseNeededOutcomeSchema.parse({
        kind: 'no_purchase_needed',
        provenance: baseProvenance, // Both null
        goal: 'basic_wash',
        satisfiedCapabilities: ['mild-cleanse'],
        reason: 'All required capabilities covered',
      })).toThrow(/no_purchase_needed outcome requires ruleId or factPath provenance/);
    });

    it('no_purchase_needed outcome REJECTED when satisfiedCapabilities is empty', () => {
      expect(() => NoPurchaseNeededOutcomeSchema.parse({
        kind: 'no_purchase_needed',
        provenance: { ...baseProvenance, ruleId: 'rule-routine-001' },
        goal: 'basic_wash',
        satisfiedCapabilities: [], // Empty
        reason: 'All required capabilities covered',
      })).toThrow(/satisfiedCapabilities/);
    });

    it('insufficient_verified_information outcome REJECTED when missingFacts is empty', () => {
      expect(() => InsufficientVerifiedInformationOutcomeSchema.parse({
        kind: 'insufficient_verified_information',
        productId: 'prod-123',
        productVersionId: 'v2',
        productName: 'Unknown Product',
        provenance: { ...baseProvenance, ruleId: 'rule-clean-001' },
        missingFacts: [], // Empty
        blockedRuleIds: ['rule-clean-001'],
        reason: 'Product has no reviewed capabilities',
      })).toThrow(/missingFacts/);
    });

    it('insufficient_verified_information outcome REJECTED when blockedRuleIds is empty', () => {
      expect(() => InsufficientVerifiedInformationOutcomeSchema.parse({
        kind: 'insufficient_verified_information',
        productId: 'prod-123',
        productVersionId: 'v2',
        productName: 'Unknown Product',
        provenance: { ...baseProvenance, ruleId: 'rule-clean-001' },
        missingFacts: ['verifiedCapabilities'],
        blockedRuleIds: [], // Empty
        reason: 'Product has no reviewed capabilities',
      })).toThrow(/blockedRuleIds/);
    });
  });

  describe('RoutineAuditOutcome discriminated union', () => {
    it('accepts all nine outcome kinds with correct payloads', () => {
      const baseProvenance = {
        ruleId: 'rule-001',
        ruleVersionId: 'v1',
        factPath: 'passport.facts.pattern',
        productId: 'prod-123',
        productVersionId: 'v2',
      };

      const outcomes: Array<{ kind: string; payload: unknown }> = [
        { kind: 'keep', payload: { kind: 'keep', productId: 'p1', productVersionId: 'v1', productName: 'A', provenance: { ...baseProvenance, ruleId: 'r1' }, reason: 'ok' } },
        { kind: 'use_less_often', payload: { kind: 'use_less_often', productId: 'p1', productVersionId: 'v1', productName: 'A', provenance: { ...baseProvenance, ruleId: 'r1' }, recommendedFrequency: 'weekly', reason: 'ok' } },
        { kind: 'change_order', payload: { kind: 'change_order', productId: 'p1', productVersionId: 'v1', productName: 'A', provenance: { ...baseProvenance, ruleId: 'r1' }, currentPosition: 1, recommendedPosition: 2, orderingRuleIds: ['r1'], reason: 'ok' } },
        { kind: 'functional_duplicate', payload: { kind: 'functional_duplicate', productId: 'p1', productVersionId: 'v1', productName: 'A', duplicates: [{ productId: 'p2', productVersionId: 'v1', productName: 'B' }], provenance: { ...baseProvenance, ruleId: 'r1' }, sharedCapability: 'cap', reason: 'ok' } },
        { kind: 'unsupported_combination', payload: { kind: 'unsupported_combination', productId: 'p1', productVersionId: 'v1', productName: 'A', provenance: { ...baseProvenance, ruleId: 'r1' }, conflictingProductId: 'p2', conflictingProductVersionId: 'v1', conflictingProductName: 'B', conflictRuleId: 'r1', reason: 'ok' } },
        { kind: 'missing_prerequisite', payload: { kind: 'missing_prerequisite', requiredCapability: 'cap', provenance: { ...baseProvenance, ruleId: 'r1' }, requiringRuleId: 'r1', dependentProductId: null, dependentProductVersionId: null, reason: 'ok' } },
        { kind: 'missing_category', payload: { kind: 'missing_category', missingCategory: 'cat', provenance: { ...baseProvenance, ruleId: 'r1' }, requiringRuleIds: ['r1'], reason: 'ok' } },
        { kind: 'no_purchase_needed', payload: { kind: 'no_purchase_needed', provenance: { ...baseProvenance, ruleId: 'r1' }, goal: 'g', satisfiedCapabilities: ['c1'], reason: 'ok' } },
        { kind: 'insufficient_verified_information', payload: { kind: 'insufficient_verified_information', productId: 'p1', productVersionId: 'v1', productName: 'A', provenance: { ...baseProvenance, ruleId: 'r1' }, missingFacts: ['f1'], blockedRuleIds: ['r1'], reason: 'ok' } },
      ];

      for (const { payload } of outcomes) {
        const parsed = RoutineAuditOutcomeSchema.parse(payload);
        expect(parsed.kind).toBeDefined();
      }
    });

    it('rejects outcomes with missing required fields', () => {
      expect(() => RoutineAuditOutcomeSchema.parse({
        kind: 'keep',
        productId: 'p1',
        // missing productVersionId, productName, provenance, reason
      })).toThrow();
    });

    it('rejects universal score or fit percentage fields', () => {
      expect(() => RoutineAuditOutcomeSchema.parse({
        kind: 'keep',
        productId: 'p1',
        productVersionId: 'v1',
        productName: 'A',
        provenance: { ruleId: 'r1', ruleVersionId: 'v1', factPath: 'f', productId: 'p1', productVersionId: 'v1' },
        reason: 'ok',
        score: 95, // should not be allowed
      })).toThrow();

      expect(() => RoutineAuditOutcomeSchema.parse({
        kind: 'keep',
        productId: 'p1',
        productVersionId: 'v1',
        productName: 'A',
        provenance: { ruleId: 'r1', ruleVersionId: 'v1', factPath: 'f', productId: 'p1', productVersionId: 'v1' },
        reason: 'ok',
        fitPercentage: 87, // should not be allowed
      })).toThrow();
    });
  });

  describe('RoutineAuditInput (PreparedGuidanceInput + ReviewedGuidanceBundle)', () => {
    const minimalBundle = {
      bundleId: 'bundle-1',
      version: '1',
      status: 'published' as const,
      reviewedAt: '2026-01-01T00:00:00Z',
      reviewedBy: 'reviewer-1',
      goals: [{ id: 'basic_wash', label: 'Basic Wash', requiredProfileFacts: ['pattern'] }],
      capabilities: [{
        kind: 'product' as const,
        versionId: 'v1',
        displayName: 'Cleanser',
        verifiedCapabilities: ['mild-cleanse'],
        evidenceIds: ['ev-1'],
        status: 'published' as const,
        reviewedAt: '2026-01-01T00:00:00Z',
        reviewedBy: 'reviewer-1',
      }],
      rules: [{
        ruleId: 'rule-clean',
        versionId: 'v1',
        status: 'published' as const,
        strength: 'hard' as const,
        condition: { kind: 'fact_equals', fact: 'goal', value: 'basic_wash' },
        effects: [{ kind: 'require_capability', capability: 'mild-cleanse' }],
        reason: 'Basic wash requires mild cleanse',
        evidenceIds: ['ev-1'],
      }],
    };

    it('accepts valid audit input with bundle', () => {
      const input = {
        prepared: {
          goal: { id: 'basic_wash', label: 'Basic Wash' },
          availableMinutes: 30,
          passport: { facts: { pattern: 'curly', diameter: 'medium' } },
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
          tools: [],
          completeness: { passport: 'complete', services: 'complete', activities: 'complete', products: 'complete', tools: 'complete' },
        },
        bundle: minimalBundle,
      };
      const parsed = RoutineAuditInputSchema.parse(input);
      expect(parsed.bundle).not.toBeNull();
      expect(parsed.bundle!.rules).toHaveLength(1);
    });

    it('accepts valid audit input with null bundle (fail-closed mode)', () => {
      const input = {
        prepared: {
          goal: { id: 'basic_wash', label: 'Basic Wash' },
          availableMinutes: 30,
          passport: { facts: { pattern: 'curly' } },
          currentCondition: null,
          effectiveFacts: [],
          chemicalServices: [],
          heatHistory: [],
          activities: [],
          products: [],
          tools: [],
          completeness: { passport: 'complete', services: 'complete', activities: 'complete', products: 'complete', tools: 'complete' },
        },
        bundle: null,
      };
      const parsed = RoutineAuditInputSchema.parse(input);
      expect(parsed.bundle).toBeNull();
    });

    it('rejects invalid FactValue in passport facts', () => {
      const input = {
        prepared: {
          goal: { id: 'basic_wash', label: 'Basic Wash' },
          availableMinutes: 30,
          passport: { facts: { pattern: { invalid: 'object' } } }, // Not a FactValue
          currentCondition: null,
          effectiveFacts: [],
          chemicalServices: [],
          heatHistory: [],
          activities: [],
          products: [],
          tools: [],
          completeness: { passport: 'complete', services: 'complete', activities: 'complete', products: 'complete', tools: 'complete' },
        },
        bundle: minimalBundle,
      };
      expect(() => RoutineAuditInputSchema.parse(input)).toThrow();
    });

    it('rejects NaN/Infinity in FactValue', () => {
      const input = {
        prepared: {
          goal: { id: 'basic_wash', label: 'Basic Wash' },
          availableMinutes: 30,
          passport: { facts: { temperature: NaN } },
          currentCondition: null,
          effectiveFacts: [],
          chemicalServices: [],
          heatHistory: [],
          activities: [],
          products: [],
          tools: [],
          completeness: { passport: 'complete', services: 'complete', activities: 'complete', products: 'complete', tools: 'complete' },
        },
        bundle: minimalBundle,
      };
      expect(() => RoutineAuditInputSchema.parse(input)).toThrow();
    });
  });

  describe('RoutineAuditResult', () => {
    const validOutcomes = [
      { kind: 'keep' as const, productId: 'p1', productVersionId: 'v1', productName: 'A', provenance: { ruleId: 'r1', ruleVersionId: 'v1', factPath: 'f', productId: 'p1', productVersionId: 'v1' }, reason: 'ok' },
      { kind: 'no_purchase_needed' as const, provenance: { ruleId: 'r1', ruleVersionId: 'v1', factPath: 'f', productId: null, productVersionId: null }, goal: 'basic_wash', satisfiedCapabilities: ['c1'], reason: 'ok' },
    ];

    it('accepts result with matching summary and noPurchaseNeeded', () => {
      const result = RoutineAuditResultSchema.parse({
        outcomes: validOutcomes,
        summary: {
          keep: 1,
          use_less_often: 0,
          change_order: 0,
          functional_duplicate: 0,
          unsupported_combination: 0,
          missing_prerequisite: 0,
          missing_category: 0,
          no_purchase_needed: 1,
          insufficient_verified_information: 0,
        },
        noPurchaseNeeded: true,
      });
      expect(result.summary.keep).toBe(1);
      expect(result.noPurchaseNeeded).toBe(true);
    });

    it('REJECTS result when summary counts mismatch outcomes', () => {
      expect(() => RoutineAuditResultSchema.parse({
        outcomes: validOutcomes,
        summary: {
          keep: 2, // Wrong: should be 1
          use_less_often: 0,
          change_order: 0,
          functional_duplicate: 0,
          unsupported_combination: 0,
          missing_prerequisite: 0,
          missing_category: 0,
          no_purchase_needed: 1,
          insufficient_verified_information: 0,
        },
        noPurchaseNeeded: true,
      })).toThrow(/summary counts must match outcomes array/);
    });

    it('REJECTS result when noPurchaseNeeded flag mismatches outcome presence', () => {
      expect(() => RoutineAuditResultSchema.parse({
        outcomes: validOutcomes,
        summary: {
          keep: 1,
          use_less_often: 0,
          change_order: 0,
          functional_duplicate: 0,
          unsupported_combination: 0,
          missing_prerequisite: 0,
          missing_category: 0,
          no_purchase_needed: 1,
          insufficient_verified_information: 0,
        },
        noPurchaseNeeded: false, // Wrong: should be true
      })).toThrow(/noPurchaseNeeded flag must match presence/);
    });

    it('REJECTS result with no_purchase_needed: true flag but no such outcome', () => {
      expect(() => RoutineAuditResultSchema.parse({
        outcomes: [
          { kind: 'keep' as const, productId: 'p1', productVersionId: 'v1', productName: 'A', provenance: { ruleId: 'r1', ruleVersionId: 'v1', factPath: 'f', productId: 'p1', productVersionId: 'v1' }, reason: 'ok' },
        ],
        summary: {
          keep: 1,
          use_less_often: 0,
          change_order: 0,
          functional_duplicate: 0,
          unsupported_combination: 0,
          missing_prerequisite: 0,
          missing_category: 0,
          no_purchase_needed: 0,
          insufficient_verified_information: 0,
        },
        noPurchaseNeeded: true, // Wrong: no no_purchase_needed outcome
      })).toThrow(/noPurchaseNeeded flag must match presence/);
    });
  });

  describe('RoutineAuditRuleEffectKind mapping', () => {
    it('maps only verifiable effect kinds to audit outcomes', () => {
      const kinds = RoutineAuditRuleEffectKindSchema.options;
      expect(kinds).toContain('require_capability');
      expect(kinds).toContain('exclude_capability');
      expect(kinds).toContain('order_before');
      expect(kinds).toContain('order_after');
      expect(kinds).toContain('wait');
      expect(kinds).toContain('rinse');
      expect(kinds).toContain('frequency');
      expect(kinds).toContain('activation');
      expect(kinds).toContain('heat_restriction');
      expect(kinds).toContain('prefer_capability');
      expect(kinds).toContain('assessed_heat_action');
    });

    it('does not assume every RecommendationEffect supports an audit conclusion', () => {
      // prefer_capability is advisory only — does not produce a hard outcome
      // assessed_heat_action produces keep (verified step) but not other outcomes
      expect(RoutineAuditRuleEffectKindSchema.safeParse('prefer_capability').success).toBe(true);
    });
  });

  describe('toRoutineAuditInput conversion', () => {
    it('converts PreparedGuidanceInput + bundle to RoutineAuditInput', () => {
      const mockPrepared: PreparedGuidanceInput = {
        schemaVersion: 1,
        goal: { id: 'basic_wash', label: 'Basic Wash' },
        availableMinutes: 30,
        passport: { facts: { pattern: 'curly' } },
        currentCondition: null,
        effectiveFacts: [],
        chemicalServices: [],
        heatHistory: [],
        activities: [],
        products: [],
        tools: [],
        completeness: { passport: 'complete', services: 'complete', activities: 'complete', products: 'complete', tools: 'complete' },
      };

      const mockBundle: ReviewedGuidanceBundle = {
        bundleId: 'bundle-1',
        version: '1',
        status: 'published',
        reviewedAt: '2026-01-01T00:00:00Z',
        reviewedBy: 'reviewer-1',
        authoredBy: 'author-1',
        goals: [{ id: 'basic_wash', label: 'Basic Wash', requiredProfileFacts: ['pattern'] }],
        capabilities: [],
        rules: [],
      };

      const auditInput = toRoutineAuditInput(mockPrepared, mockBundle);
      expect(auditInput.prepared.goal.id).toBe('basic_wash');
      expect(auditInput.prepared.availableMinutes).toBe(30);
      expect(auditInput.bundle).not.toBeNull();
      expect(auditInput.bundle!.bundleId).toBe('bundle-1');
    });

    it('handles null bundle (fail-closed mode)', () => {
      const mockPrepared: PreparedGuidanceInput = {
        schemaVersion: 1,
        goal: { id: 'basic_wash', label: 'Basic Wash' },
        availableMinutes: 30,
        passport: { facts: { pattern: 'curly' } },
        currentCondition: null,
        effectiveFacts: [],
        chemicalServices: [],
        heatHistory: [],
        activities: [],
        products: [],
        tools: [],
        completeness: { passport: 'complete', services: 'complete', activities: 'complete', products: 'complete', tools: 'complete' },
      };

      const auditInput = toRoutineAuditInput(mockPrepared, null);
      expect(auditInput.bundle).toBeNull();
    });
  });
});