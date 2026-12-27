import type { ComponentRef, ReactNode, RefObject } from 'react';
import { Text, View } from 'react-native';

import type { ProtocolExecution as ProtocolExecutionRecord } from '../../../packages/domain/src/index';
import {
  EXECUTION_ACTUAL_HEADING,
  extraUseSummary,
  EXECUTION_ENDED_BY_SAFETY_STOP,
  EXECUTION_NOTHING_CONFIRMED,
  EXECUTION_PLANNED_HEADING,
  EXECUTION_STATUS_LABELS,
  HEAT_PROTOCOL_BOUNDARY,
  markDoneLabel,
  modifyLabel,
  skipLabel,
  stepActionLabel,
  stepLabel,
  substituteLabel,
} from './guidance/guidance-copy';
import { Button, styles } from './ui';
import type { ArmedFlow } from './useProtocolExecutionController';

export function positionOf(execution: ProtocolExecutionRecord, stepId: string): number {
  return execution.steps.find(step => step.stepId === stepId)?.position ?? 0;
}

export function deviationSummary(step: ProtocolExecutionRecord['steps'][number]): string | null {
  if (step.state === 'confirmed') return `Done ${stepLabel(step.position).toLowerCase()}`;
  const deviation = step.deviation;
  if (deviation === null) return null;
  switch (deviation.kind) {
    case 'skip':
      return `Skipped ${stepLabel(step.position).toLowerCase()}: ${deviation.reason}`;
    case 'substitute':
      return `Substituted ${stepLabel(step.position).toLowerCase()}: ${deviation.reason}`;
    case 'modify':
      return `Changed ${stepLabel(step.position).toLowerCase()}: ${deviation.reason} — ${deviation.detail}`;
  }
}

export interface ExecutionProgressProps {
  readonly execution: ProtocolExecutionRecord;
  readonly busy: boolean;
  readonly terminal: boolean;
  /** While a save failed, step actions hide until the retry resolves. */
  readonly actionsHidden: boolean;
  readonly stepsHeadingRef: RefObject<ComponentRef<typeof Text> | null>;
  readonly onArmStep: (flow: ArmedFlow) => void;
  /** The armed step-flow form, rendered between planned steps and actuals. */
  readonly stepFormSlot?: ReactNode;
  /** Names for the planned product or tool ids, from the plan's own context. */
  readonly itemNames?: ReadonlyMap<string, string>;
  /** Withdrawn content: a planned step can be skipped but not followed. */
  readonly withdrawn?: boolean;
}

export function ExecutionProgress({
  execution,
  busy,
  terminal,
  actionsHidden,
  stepsHeadingRef,
  onArmStep,
  stepFormSlot,
  itemNames,
  withdrawn = false,
}: ExecutionProgressProps) {
  const extras = execution.extras ?? [];
  const itemName = (planned: { productId: string | null; toolId: string | null }) =>
    itemNames?.get(planned.productId ?? planned.toolId ?? '');
  const ordered = [...execution.steps].sort((left, right) => left.position - right.position);
  const handledSteps = execution.steps.filter(step => step.state !== 'pending');
  return <>
    <Text
      ref={stepsHeadingRef}
      style={styles.heading}
      accessibilityRole="header"
      accessibilityLabel={EXECUTION_PLANNED_HEADING}
    >
      {EXECUTION_PLANNED_HEADING}
    </Text>
    <Text style={styles.body}>{EXECUTION_STATUS_LABELS[execution.status]}</Text>

    {ordered.map(step => (
      <View key={step.stepId} style={styles.notice}>
        <Text style={styles.label}>{stepLabel(step.position)}</Text>
        <Text style={styles.body}>{stepActionLabel(step.planned.action)}</Text>
        {itemName(step.planned) !== undefined && <Text style={styles.body}>{`Use ${itemName(step.planned)}.`}</Text>}
        {step.planned.waitSeconds !== null && <Text style={styles.body}>{`Wait ${step.planned.waitSeconds} seconds.`}</Text>}
        {step.planned.heatPrescription !== undefined && <>
          <Text style={styles.body}>Method: {step.planned.heatPrescription.method.replaceAll('-', ' ')}</Text>
          <Text style={styles.body}>Temperature: {step.planned.heatPrescription.temperature.value}°{step.planned.heatPrescription.temperature.unit}</Text>
          <Text style={styles.body}>Named setting: {step.planned.heatPrescription.setting ?? 'Not recorded'}</Text>
          <Text style={styles.body}>Passes: {step.planned.heatPrescription.passes}</Text>
          <Text style={styles.body}>Duration: {step.planned.heatPrescription.durationMinutes} minutes</Text>
          <Text style={styles.body}>Areas: {step.planned.heatPrescription.zones.map(zone =>
            `${zone.region.replaceAll('_', ' ')} · ${zone.segment.replaceAll('_', ' ')}`).join(', ')}</Text>
          <Text style={styles.subtitle}>{HEAT_PROTOCOL_BOUNDARY}</Text>
        </>}
        {!terminal && step.state === 'pending' && !actionsHidden && (
          <View style={{ gap: 8 }}>
            {!withdrawn && <Button
              title={markDoneLabel(step.position)}
              accessibilityLabel={markDoneLabel(step.position)}
              secondary
              disabled={busy}
              onPress={() => onArmStep({ flow: 'complete', stepId: step.stepId })}
            />}
            <Button
              title={skipLabel(step.position)}
              accessibilityLabel={skipLabel(step.position)}
              secondary
              disabled={busy}
              onPress={() => onArmStep({ flow: 'skip', stepId: step.stepId })}
            />
            {!withdrawn && <Button
              title={substituteLabel(step.position)}
              accessibilityLabel={substituteLabel(step.position)}
              secondary
              disabled={busy}
              onPress={() => onArmStep({ flow: 'substitute', stepId: step.stepId })}
            />}
            {!withdrawn && <Button
              title={modifyLabel(step.position)}
              accessibilityLabel={modifyLabel(step.position)}
              secondary
              disabled={busy}
              onPress={() => onArmStep({ flow: 'modify', stepId: step.stepId })}
            />}
          </View>
        )}
      </View>
    ))}

    {stepFormSlot}

    <Text style={styles.heading} accessibilityRole="header" accessibilityLabel={EXECUTION_ACTUAL_HEADING}>
      {EXECUTION_ACTUAL_HEADING}
    </Text>
    {handledSteps.length === 0 && extras.length === 0
      ? <Text style={styles.body}>{EXECUTION_NOTHING_CONFIRMED}</Text>
      : handledSteps.map(step => (
        <Text key={step.stepId} style={styles.body}>{deviationSummary(step) ?? stepLabel(step.position)}</Text>
      ))}
    {extras.map((extra, index) => (
      <Text key={`extra-${index}`} style={styles.body}>{extraUseSummary(extra.itemName, extra.reason)}</Text>
    ))}
    {execution.closeReason !== null && (
      <Text style={styles.body}>{`Stopped: ${execution.closeReason === 'safety-stop' ? EXECUTION_ENDED_BY_SAFETY_STOP : execution.closeReason}`}</Text>
    )}
  </>;
}
