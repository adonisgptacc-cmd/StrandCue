import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { SafetySignSchema, type SafetySurface } from '../../../../packages/domain/src/safety-stop.ts';
import { focusOn } from '../focus';
import { SAFETY_REPORT_LABEL } from '../guidance/guidance-copy';
import { Button, MultiChoice, styles } from '../ui';
import type { SafetyContent } from './safety-content';
import { holdSigns, type SafetyPlan } from './safety-details';
import { useSafetyStop } from './use-safety-stop';

export interface SafetyStopReportProps {
  readonly ownerId: string;
  readonly content: SafetyContent;
  readonly surface: SafetySurface;
  /** The plan being followed, or checked in on. */
  readonly plan?: SafetyPlan | null;
  readonly onCancel: () => void;
  readonly onStopped: () => void;
}

/** Picking the warning signs. Nothing is recorded until one is chosen and confirmed. */
export function SafetyStopReport({ ownerId, content, surface, plan = null, onCancel, onStopped }: SafetyStopReportProps) {
  const { report } = useSafetyStop(ownerId);
  const [signs, setSigns] = useState<string[]>([]);
  const headingRef = useRef<unknown>(null);
  const sent = useRef(false);
  useEffect(() => { focusOn(headingRef); }, []);

  const confirm = () => {
    if (sent.current || signs.length === 0) return;
    sent.current = true;
    holdSigns(ownerId, signs.map(sign => SafetySignSchema.parse(sign)), plan);
    // Not awaited: the stop is shown at once, however long sending takes.
    void report(surface).catch(() => undefined);
    onStopped();
  };

  return <View style={styles.card}>
    <Text ref={headingRef as never} accessibilityRole="header" style={styles.heading}>{SAFETY_REPORT_LABEL}</Text>
    <MultiChoice
      label="What you noticed"
      value={signs}
      options={SafetySignSchema.options}
      labels={content.signs}
      onChange={setSigns}
      marked
    />
    <View style={styles.row}>
      <Button title="Stop my guidance" disabled={signs.length === 0} onPress={confirm} />
      <Button title="Go back" secondary onPress={onCancel} />
    </View>
  </View>;
}
