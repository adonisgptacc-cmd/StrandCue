import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { focusOn } from '../focus';
import { Button, colors, styles } from '../ui';
import type { SafetyContent } from './safety-content';
import { useSafetyStop } from './use-safety-stop';

export interface SafetyStopLiftProps {
  readonly ownerId: string;
  readonly content: SafetyContent;
  readonly onLifted: () => void;
  readonly onCancel: () => void;
}

/** Lifting is deliberate: one reviewed confirmation, unchecked to begin with. */
export function SafetyStopLift({ ownerId, content, onLifted, onCancel }: SafetyStopLiftProps) {
  const { lift } = useSafetyStop(ownerId);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const headingRef = useRef<unknown>(null);
  const errorRef = useRef<unknown>(null);
  useEffect(() => { focusOn(headingRef); }, []);
  useEffect(() => { if (failed) focusOn(errorRef); }, [failed]);

  const submit = async () => {
    if (!confirmed || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await lift();
    } catch {
      setFailed(true);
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
      onPress={() => setConfirmed(value => !value)}
      style={[styles.pill, confirmed && styles.selected]}
    >
      <Text style={[styles.body, confirmed && { color: colors.white }]}>{confirmed ? '✓ ' : ''}{content.liftConfirmation}</Text>
    </Pressable>
    {failed && <Text ref={errorRef as never} accessibilityRole="alert" style={styles.error}>The stop could not be lifted. It is still in place. Check your connection and try again.</Text>}
    <View style={styles.row}>
      <Button title={busy ? 'Lifting…' : 'Lift the stop'} accessibilityLabel="Lift the stop" disabled={!confirmed || busy} onPress={() => void submit()} />
      <Button title="Keep the stop" secondary disabled={busy} onPress={onCancel} />
    </View>
  </View>;
}
