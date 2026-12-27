import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import type { CueCheckApi, ExecutionChange } from './cue-check-api';
import { Button, styles } from './ui';

export const CUE_CHECK_CHANGES_HEADING = 'What differed from the plan';
export const CUE_CHECK_CHANGES_FAILED = 'What differed from the plan could not be loaded.';

function changeLine(change: ExecutionChange): string {
  const step = change.position === null ? '' : `step ${change.position}`;
  switch (change.kind) {
    case 'skip':
      return `Skipped ${step}: ${change.reason}`;
    case 'substitute':
      return `Substituted ${step}: ${change.reason}`;
    case 'modify':
      return `Changed ${step}: ${change.reason} — ${change.detail ?? ''}`;
    case 'extra':
      return `Extra use: ${change.reason}`;
  }
}

/**
 * Deviations and extra uses, kept apart from the confirmed steps and read from
 * the routine itself. No product identity, and nothing is interpreted. Renders
 * nothing when the routine followed its plan.
 */
export function CueCheckChanges({ executionId, load }: {
  readonly executionId: string;
  readonly load: NonNullable<CueCheckApi['getExecutionChanges']>;
}) {
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{ id: string; changes: ExecutionChange[] | null } | null>(null);
  useEffect(() => {
    let cancelled = false;
    void Promise.resolve()
      .then(() => load(executionId))
      .then(
        changes => {
          if (!cancelled) setLoaded({ id: executionId, changes });
        },
        () => {
          if (!cancelled) setLoaded({ id: executionId, changes: null });
        },
      );
    return () => {
      cancelled = true;
    };
  }, [executionId, attempt, load]);
  // Another routine's answer is never painted while this one loads.
  if (loaded === null || loaded.id !== executionId) return null;
  if (loaded.changes === null) {
    return <View style={styles.card}>
      <Text accessibilityRole="alert" style={styles.error}>{CUE_CHECK_CHANGES_FAILED}</Text>
      <Button title="Try again" accessibilityLabel="Try loading what differed again" secondary onPress={() => setAttempt(value => value + 1)} />
    </View>;
  }
  if (loaded.changes.length === 0) return null;
  return <View style={styles.card}>
    <Text accessibilityRole="header" style={styles.heading}>{CUE_CHECK_CHANGES_HEADING}</Text>
    {loaded.changes.map((change, index) => <Text key={index} style={styles.body}>{changeLine(change)}</Text>)}
  </View>;
}
