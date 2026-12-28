import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { focusOn } from '../focus';
import { Button, colors, styles } from '../ui';
import { isSafetyStopNotCovered } from './safety-api';
import type { SafetyContent } from './safety-content';
import { safetyStopMemory } from './safety-stop-store';
import { useSafetyStop } from './use-safety-stop';

export interface SafetyStopLiftProps {
  readonly ownerId: string;
  readonly content: SafetyContent;
  readonly onLifted: () => void;
  readonly onCancel: () => void;
}

const NOT_COVERED = 'The stop was not lifted. There may be a newer report. Check how you are now, then tick the box and try again.';
const NOT_CONFIRMED = 'We could not confirm that the stop was lifted. Treat it as still in place. Check your connection and try again.';

/** Lifting is deliberate: one reviewed confirmation, unchecked to begin with. */
export function SafetyStopLift({ ownerId, content, onLifted, onCancel }: SafetyStopLiftProps) {
  const { lift } = useSafetyStop(ownerId);
  const [confirmed, setConfirmed] = useState(false);
  /** The reports known when the box was ticked: the tick is not about later ones. */
  const [seen, setSeen] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const headingRef = useRef<unknown>(null);
  const errorRef = useRef<unknown>(null);
  useEffect(() => { focusOn(headingRef); }, []);
  useEffect(() => { if (failure) focusOn(errorRef); }, [failure]);

  const toggle = () => {
    setSeen(confirmed ? null : safetyStopMemory(ownerId).serverReports);
    setConfirmed(!confirmed);
  };
  const submit = async () => {
    if (!confirmed || busy) return;
    setBusy(true);
    setFailure(null);
    try {
      await lift(seen);
    } catch (error) {
      setFailure(isSafetyStopNotCovered(error) ? NOT_COVERED : NOT_CONFIRMED);
      setConfirmed(false);
      setSeen(null);
      setBusy(false);
      return;
    }
    onLifted();
  };

  return <View style={styles.card}>
    <Text ref={headingRef as never} accessibilityRole="header" style={styles.heading}>Lift the stop</Text>
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={content.liftConfirmation}
      accessibilityState={{ checked: confirmed, disabled: busy }}
      disabled={busy}
      onPress={toggle}
      style={[styles.pill, confirmed && styles.selected]}
    >
      <Text style={[styles.body, confirmed && { color: colors.white }]}>{confirmed ? '✓ ' : ''}{content.liftConfirmation}</Text>
    </Pressable>
    {failure && <Text ref={errorRef as never} accessibilityRole="alert" style={styles.error}>{failure}</Text>}
    <View style={styles.row}>
      <Button title={busy ? 'Lifting…' : 'Lift the stop'} accessibilityLabel="Lift the stop" disabled={!confirmed || busy} onPress={() => void submit()} />
      <Button title="Keep the stop" secondary disabled={busy} onPress={onCancel} />
    </View>
  </View>;
}
