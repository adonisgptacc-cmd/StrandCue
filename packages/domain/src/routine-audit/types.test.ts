/**
 * Routine Audit domain contract tests.
 * These tests define the expected contracts before implementation.
 */

import { describe, expect, it } from 'vitest';
import {
  RoutineAuditOutcomeKindSchema,
  AuditProvenanceSchema,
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

  describe('AuditProvenance (RA-02)', () => {
    it('requires traceability fields for exact facts/rules', () => {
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

  describe('Individual outcome payloads', () => {
    const baseProvenance = {
      ruleId: 'rule-001',
      ruleVersionId: 'v1',
      factPath: 'passport.facts.pattern',
      productId: 'prod-123',
      productVersionId: 'v2',
    };

    it('keep outcome carries product identity and reason', () => {
      const outcome = KeepOutcomeSchema.parse({
        kind: 'keep',
        productId: 'prod-123',
        productVersionId: 'v2',
        productName: 'Gentle Cleanser',
        provenance: baseProvenance,
        reason: 'Satisfies mild-cleanse requirement for basic_wash',
      });
      expect(outcome.kind).toBe('keep');
      expect(outcome.productName).toBe('Gentle Cleanser');
      expect(outcome.reason).toContain('mild-cleanse');
    });

    it('use_less_often outcome carries recommended frequency bound', () => {
      const outcome = UseLessOftenOutcomeSchema.parse({
        kind: 'use_less_often',
        productId: 'prod-123',
        productVersionId: 'v2',
        productName: 'Protein Treatment',
        provenance: baseProvenance,
        recommendedFrequency: 'at most 1 per wash_session',
        reason: 'Frequency rule limits protein to weekly',
      });
      expect(outcome.kind).toBe('use_less_often');
      expect(outcome.recommendedFrequency).toContain('at most');
    });

    it('change_order outcome carries current and recommended positions with ordering rule IDs', () => {
      const outcome = ChangeOrderOutcomeSchema.parse({
        kind: 'change_order',
        productId: 'prod-123',
        productVersionId: 'v2',
        productName: 'Conditioner',
        provenance: baseProvenance,
        currentPosition: 3,
        recommendedPosition: 1,
        orderingRuleIds: ['rule-order-001'],
        reason: 'Conditioner must come before leave-in per rule-order-001',
      });
      expect(outcome.kind).toBe('change_order');
      expect(outcome.currentPosition).toBe(3);
      expect(outcome.recommendedPosition).toBe(1);
      expect(outcome.orderingRuleIds).toContain('rule-order-001');
    });

    it('functional_duplicate outcome identifies duplicate products by shared capability', () => {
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
        provenance: baseProvenance,
        sharedCapability: 'mild-cleanse',
        reason: 'Both provide mild-cleanse for basic_wash',
      });
      expect(outcome.kind).toBe('functional_duplicate');
      expect(outcome.duplicates).toHaveLength(1);
      expect(outcome.sharedCapability).toBe('mild-cleanse');
    });

    it('unsupported_combination outcome identifies conflicting product and rule', () => {
      const outcome = UnsupportedCombinationOutcomeSchema.parse({
        kind: 'unsupported_combination',
        productId: 'prod-123',
        productVersionId: 'v2',
        productName: 'Retinol Serum',
        provenance: baseProvenance,
        conflictingProductId: 'prod-456',
        conflictingProductVersionId: 'v1',
        conflictingProductName: 'AHA Toner',
        conflictRuleId: 'rule-incompat-001',
        reason: 'Retinol and AHA cannot be combined per rule-incompat-001',
      });
      expect(outcome.kind).toBe('unsupported_combination');
      expect(outcome.conflictRuleId).toBe('rule-incompat-001');
    });

    it('missing_prerequisite outcome identifies required capability and requiring rule', () => {
      const outcome = MissingPrerequisiteOutcomeSchema.parse({
        kind: 'missing_prerequisite',
        requiredCapability: 'heat_protection',
        provenance: baseProvenance,
        requiringRuleId: 'rule-heat-001',
        dependentProductId: 'prod-123',
        dependentProductVersionId: 'v2',
        reason: 'Flat iron requires heat protection per rule-heat-001',
      });
      expect(outcome.kind).toBe('missing_prerequisite');
      expect(outcome.requiredCapability).toBe('heat_protection');
      expect(outcome.requiringRuleId).toBe('rule-heat-001');
    });

    it('missing_category outcome identifies missing routine step category', () => {
      const outcome = MissingCategoryOutcomeSchema.parse({
        kind: 'missing_category',
        missingCategory: 'deep_conditioner',
        provenance: baseProvenance,
        requiringRuleIds: ['rule-routine-001'],
        reason: 'Weekly deep conditioning required but no product covers it',
      });
      expect(outcome.kind).toBe('missing_category');
      expect(outcome.missingCategory).toBe('deep_conditioner');
      expect(outcome.requiringRuleIds).toContain('rule-routine-001');
    });

    it('no_purchase_needed outcome is summary-level with satisfied capabilities', () => {
      const outcome = NoPurchaseNeededOutcomeSchema.parse({
        kind: 'no_purchase_needed',
        provenance: baseProvenance,
        goal: 'basic_wash',
        satisfiedCapabilities: ['mild-cleanse', 'condition', 'leave_in'],
        reason: 'All required capabilities covered by owned products',
      });
      expect(outcome.kind).toBe('no_purchase_needed');
      expect(outcome.goal).toBe('basic_wash');
      expect(outcome.satisfiedCapabilities).toHaveLength(3);
    });

    it('insufficient_verified_information outcome lists missing facts and blocked rules (fail-closed)', () => {
      const outcome = InsufficientVerifiedInformationOutcomeSchema.parse({
        kind: 'insufficient_verified_information',
        productId: 'prod-123',
        productVersionId: 'v2',
        productName: 'Unknown Product',
        provenance: {
          ...baseProvenance,
          productId: 'prod-123',
        },
        missingFacts: ['verifiedCapabilities', 'directions'],
        blockedRuleIds: ['rule-clean-001', 'rule-condition-001'],
        reason: 'Product has no reviewed capabilities; cannot verify suitability',
      });
      expect(outcome.kind).toBe('insufficient_verified_information');
      expect(outcome.missingFacts).toContain('verifiedCapabilities');
      expect(outcome.blockedRuleIds).toContain('rule-clean-001');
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
        { kind: 'keep', payload: { kind: 'keep', productId: 'p1', productVersionId: 'v1', productName: 'A', provenance: baseProvenance, reason: 'ok' } },
        { kind: 'use_less_often', payload: { kind: 'use_less_often', productId: 'p1', productVersionId: 'v1', productName: 'A', provenance: baseProvenance, recommendedFrequency: 'weekly', reason: 'ok' } },
        { kind: 'change_order', payload: { kind: 'change_order', productId: 'p1', productVersionId: 'v1', productName: 'A', provenance: baseProvenance, currentPosition: 1, recommendedPosition: 2, orderingRuleIds: ['r1'], reason: 'ok' } },
        { kind: 'functional_duplicate', payload: { kind: 'functional_duplicate', productId: 'p1', productVersionId: 'v1', productName: 'A', duplicates: [], provenance: baseProvenance, sharedCapability: 'cap', reason: 'ok' } },
        { kind: 'unsupported_combination', payload: { kind: 'unsupported_combination', productId: 'p1', productVersionId: 'v1', productName: 'A', provenance: baseProvenance, conflictingProductId: 'p2', conflictingProductVersionId: 'v1', conflictingProductName: 'B', conflictRuleId: 'r1', reason: 'ok' } },
        { kind: 'missing_prerequisite', payload: { kind: 'missing_prerequisite', requiredCapability: 'cap', provenance: baseProvenance, requiringRuleId: 'r1', dependentProductId: null, dependentProductVersionId: null, reason: 'ok' } },
        { kind: 'missing_category', payload: { kind: 'missing_category', missingCategory: 'cat', provenance: baseProvenance, requiringRuleIds: ['r1'], reason: 'ok' } },
        { kind: 'no_purchase_needed', payload: { kind: 'no_purchase_needed', provenance: baseProvenance, goal: 'g', satisfiedCapabilities: [], reason: 'ok' } },
        { kind: 'insufficient_verified_information', payload: { kind: 'insufficient_verified_information', productId: 'p1', productVersionId: 'v1', productName: 'A', provenance: baseProvenance, missingFacts: [], blockedRuleIds: [], reason: 'ok' } },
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
        provenance: { ruleId: null, ruleVersionId: null, factPath: null, productId: null, productVersionId: null },
        reason: 'ok',
        score: 95, // should not be allowed
      })).toThrow();

      expect(() => RoutineAuditOutcomeSchema.parse({
        kind: 'keep',
        productId: 'p1',
        productVersionId: 'v1',
        productName: 'A',
        provenance: { ruleId: null, ruleVersionId: null, factPath: null, productId: null, productVersionId: null },
        reason: 'ok',
        fitPercentage: 87, // should not be allowed
      })).toThrow();
    });
  });

  describe('RoutineAuditInput (subset of PreparedGuidanceInput)', () => {
    it('accepts valid audit input with all required fields', () => {
      const input = {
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
          identity: 'exact',
          versionId: 'v1',
          review: 'reviewed',
          verifiedCapabilities: ['mild-cleanse'],
          satisfiesExactCapability: true,
        }],
        tools: [],
        completeness: { passport: 'complete', services: 'complete', activities: 'complete', products: 'complete', tools: 'complete' },
      };
      const parsed = RoutineAuditInputSchema.parse(input);
      expect(parsed.goal.id).toBe('basic_wash');
      expect(parsed.products).toHaveLength(1);
    });

    it('requires goal, passport, products, tools, completeness', () => {
      expect(() => RoutineAuditInputSchema.parse({})).toThrow();
    });
  });

  describe('RoutineAuditResult', () => {
    it('includes outcomes array, summary counts, and noPurchaseNeeded flag', () => {
      const result = RoutineAuditResultSchema.parse({
        outcomes: [
          { kind: 'keep', productId: 'p1', productVersionId: 'v1', productName: 'A', provenance: { ruleId: 'r1', ruleVersionId: 'v1', factPath: 'f', productId: 'p1', productVersionId: 'v1' }, reason: 'ok' },
          { kind: 'no_purchase_needed', provenance: { ruleId: 'r1', ruleVersionId: 'v1', factPath: 'f', productId: null, productVersionId: null }, goal: 'basic_wash', satisfiedCapabilities: ['c1'], reason: 'ok' },
        ],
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
      expect(result.outcomes).toHaveLength(2);
      expect(result.summary.keep).toBe(1);
      expect(result.noPurchaseNeeded).toBe(true);
    });

    it('summary counts must match outcomes', () => {
      // This is a semantic constraint; the schema allows mismatch but evaluator must enforce
      const result = RoutineAuditResultSchema.parse({
        outcomes: [
          { kind: 'keep', productId: 'p1', productVersionId: 'v1', productName: 'A', provenance: { ruleId: 'r1', ruleVersionId: 'v1', factPath: 'f', productId: 'p1', productVersionId: 'v1' }, reason: 'ok' },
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
        noPurchaseNeeded: false,
      });
      expect(result.summary.keep).toBe(1);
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
      // Does not include arbitrary effects
    });

    it('does not assume every RecommendationEffect supports an audit conclusion', () => {
      // prefer_capability is advisory only — does not produce a hard outcome
      // assessed_heat_action produces keep (verified step) but not other outcomes
      // This is a design constraint, not a schema constraint
      expect(RoutineAuditRuleEffectKindSchema.safeParse('prefer_capability').success).toBe(true);
    });
  });

  describe('toRoutineAuditInput conversion', () => {
    it('extracts audit-relevant subset from PreparedGuidanceInput', () => {
      // This test will pass once the function is implemented
      // For now it documents the expected behavior
      const mockPreparedInput = {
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
      } as any;

      const auditInput = toRoutineAuditInput(mockPreparedInput);
      expect(auditInput.goal.id).toBe('basic_wash');
      expect(auditInput.availableMinutes).toBe(30);
      expect(auditInput.passport.facts.pattern).toBe('curly');
    });
  });
});