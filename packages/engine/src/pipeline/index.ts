import type { EngineInput, EngineStageId, EvaluateDecision } from '../contracts.ts';
import { EngineInputSchema, ENGINE_STAGE_IDS } from '../contracts.ts';
import { applySafetyRestrictions } from './stages/apply-safety-restrictions.ts';
import { assembleDecisionStage, toEngineDecision } from './stages/assemble-decision.ts';
import { buildDependencyGraph } from './stages/build-dependency-graph.ts';
import { deriveTreatmentState } from './stages/derive-treatment-state.ts';
import { evaluateHeat } from './stages/evaluate-heat.ts';
import { filterCandidates } from './stages/filter-candidates.ts';
import { loadVerifiedFacts } from './stages/load-verified-facts.ts';
import { orderAndValidate } from './stages/order-and-validate.ts';
import { selectAndRank } from './stages/select-and-rank.ts';
import { createPipelineState, validateSnapshot } from './stages/validate-snapshot.ts';
import type { StageFunction } from './state.ts';

export { ENGINE_EVALUATOR_VERSION, ENGINE_SCHEMA_VERSION } from './state.ts';
export type { PipelineState } from './state.ts';
export { createPipelineState, validateSnapshot } from './stages/validate-snapshot.ts';
export { applySafetyRestrictions } from './stages/apply-safety-restrictions.ts';
export { loadVerifiedFacts } from './stages/load-verified-facts.ts';
export { deriveTreatmentState } from './stages/derive-treatment-state.ts';
export { filterCandidates } from './stages/filter-candidates.ts';
export { evaluateHeat } from './stages/evaluate-heat.ts';
export { selectAndRank } from './stages/select-and-rank.ts';
export { buildDependencyGraph } from './stages/build-dependency-graph.ts';
export { orderAndValidate, topologicalOrder } from './stages/order-and-validate.ts';
export { assembleDecisionStage, toEngineDecision, rankQuestions, DECISION_SCOPE } from './stages/assemble-decision.ts';

/** One pure function per stage, keyed by the public stage id. */
export const PIPELINE_STAGES: Readonly<Record<EngineStageId, StageFunction>> = {
  validate_snapshot: validateSnapshot,
  apply_safety_restrictions: applySafetyRestrictions,
  load_verified_facts: loadVerifiedFacts,
  derive_treatment_state: deriveTreatmentState,
  filter_candidates: filterCandidates,
  evaluate_heat: evaluateHeat,
  select_and_rank: selectAndRank,
  build_dependency_graph: buildDependencyGraph,
  order_and_validate: orderAndValidate,
  assemble_decision: assembleDecisionStage,
};

/** Raised when input fails the public schema; no trustworthy audit can be produced for it. */
export class EngineInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EngineInputError';
  }
}

export const evaluateDecision: EvaluateDecision = (input: EngineInput) => {
  const parsed = EngineInputSchema.safeParse(input);
  if (!parsed.success) throw new EngineInputError(parsed.error.message);
  const finalState = ENGINE_STAGE_IDS.reduce(
    (state, stageId) => PIPELINE_STAGES[stageId](state),
    createPipelineState(parsed.data),
  );
  return toEngineDecision(finalState);
};
