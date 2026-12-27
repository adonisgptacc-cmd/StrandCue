import { Text, View } from 'react-native';

import { MAX_EXTRA_USES, type ProtocolExecution as ProtocolExecutionRecord } from '../../../packages/domain/src/index';
import {
  EXECUTION_ABANDON_LABEL,
  EXECUTION_EXTRA_LABEL,
  EXECUTION_FINISH_HINT,
  EXECUTION_FINISH_LABEL,
  EXECUTION_PAUSE_LABEL,
  EXECUTION_RESUME_LABEL,
  EXECUTION_RETRY_LABEL,
  EXECUTION_SAVE_UNCONFIRMED,
  SAFETY_REPORT_LABEL,
} from './guidance/guidance-copy';
import { Button, styles } from './ui';

export interface ExecutionActionsProps {
  readonly execution: ProtocolExecutionRecord;
  readonly busy: boolean;
  readonly terminal: boolean;
  readonly saveFailed: boolean;
  readonly saveError: string | null;
  readonly onPause: () => void;
  readonly onResume: () => void;
  readonly onFinish: () => void;
  readonly onArmAbandon: () => void;
  readonly onArmExtra: () => void;
  /** Withdrawn content: nothing may continue the plan, only hold or end it. */
  readonly withdrawn?: boolean;
  readonly onRetry: () => void;
  /** Absent when a warning sign cannot be reported here. */
  readonly onReportSafety?: () => void;
}

export function ExecutionActions({
  execution,
  busy,
  terminal,
  saveFailed,
  saveError,
  onPause,
  onResume,
  onFinish,
  onArmAbandon,
  onArmExtra,
  withdrawn = false,
  onRetry,
  onReportSafety,
}: ExecutionActionsProps) {
  const pendingSteps = execution.steps.filter(step => step.state === 'pending');
  return <>
    {/* Never disabled: a save in progress must not hold up a report. */}
    {onReportSafety !== undefined && <Button title={SAFETY_REPORT_LABEL} secondary onPress={onReportSafety} />}
    {!saveFailed && saveError !== null && (
      <View style={styles.notice}>
        <Text accessibilityRole="alert" style={styles.error}>{saveError}</Text>
      </View>
    )}
    {saveFailed && (
      <View style={styles.notice}>
        <Text accessibilityRole="alert" style={styles.error}>{saveError ?? EXECUTION_SAVE_UNCONFIRMED}</Text>
        <Button
          title={EXECUTION_RETRY_LABEL}
          accessibilityLabel={EXECUTION_RETRY_LABEL}
          onPress={onRetry}
        />
      </View>
    )}

    {!terminal && (
      <View style={{ gap: 8 }}>
        {execution.status === 'in_progress' && (
          <Button
            title={EXECUTION_PAUSE_LABEL}
            accessibilityLabel={EXECUTION_PAUSE_LABEL}
            secondary
            disabled={busy}
            onPress={onPause}
          />
        )}
        {execution.status === 'paused' && !withdrawn && (
          <Button
            title={EXECUTION_RESUME_LABEL}
            accessibilityLabel={EXECUTION_RESUME_LABEL}
            secondary
            disabled={busy}
            onPress={onResume}
          />
        )}
        {pendingSteps.length === 0 && execution.status === 'in_progress' && (
          <Button
            title={EXECUTION_FINISH_LABEL}
            accessibilityLabel={EXECUTION_FINISH_LABEL}
            disabled={busy}
            onPress={onFinish}
          />
        )}
        {pendingSteps.length > 0 && execution.status === 'in_progress' && (
          <Text style={styles.body}>{EXECUTION_FINISH_HINT}</Text>
        )}
        {execution.status === 'in_progress' && !saveFailed && (execution.extras?.length ?? 0) < MAX_EXTRA_USES && (
          <Button
            title={EXECUTION_EXTRA_LABEL}
            accessibilityLabel={EXECUTION_EXTRA_LABEL}
            secondary
            disabled={busy}
            onPress={onArmExtra}
          />
        )}
        <Button
          title={EXECUTION_ABANDON_LABEL}
          accessibilityLabel={EXECUTION_ABANDON_LABEL}
          secondary
          disabled={busy}
          onPress={onArmAbandon}
        />
      </View>
    )}
  </>;
}
