import { useEffect, useRef } from 'react';
import { Text, View } from 'react-native';

import { focusOn } from '../focus';
import { Button, styles } from '../ui';
import type { SafetyContent } from './safety-content';
import { useSafetyDetails } from './safety-details';

export interface SafetyProductChoice {
  readonly userProductId: string;
  readonly label: string;
  /** Used in the plan that was running, so it is offered first. */
  readonly inPlan: boolean;
}

export interface SafetyStopScreenProps {
  readonly ownerId: string;
  readonly content: SafetyContent;
  /** Null until the stop has reached the server. */
  readonly reportId: string | null;
  readonly productChoices: readonly SafetyProductChoice[];
  readonly executionId: string | null;
}

/**
 * Shown while stopped. The urgent-care wording comes first; the only other
 * thing here is the choice to save what happened. No plan or product advice.
 */
export function SafetyStopScreen({ ownerId, content, reportId, productChoices, executionId }: SafetyStopScreenProps) {
  const { step, accept, decline, choose, send } = useSafetyDetails(ownerId, reportId);
  const wordingRef = useRef<unknown>(null);
  useEffect(() => { focusOn(wordingRef); }, []);
  // Sends a yes that was waiting for the report id. A failure waits for the person.
  useEffect(() => { if (step === 'waiting') send(); }, [step, send]);

  const products = [...productChoices].sort((a, b) => Number(b.inPlan) - Number(a.inPlan));

  return <View style={styles.card}>
    <Text ref={wordingRef as never} accessibilityRole="alert" style={styles.heading}>{content.urgentCare}</Text>
    {(step === 'asking' || step === 'choosing') && <>
      <View style={styles.divider} />
      <Text style={styles.body}>{content.savePrompt}</Text>
    </>}
    {step === 'asking' && <View style={styles.row}>
      <Button title="Yes" accessibilityLabel="Yes, save" secondary onPress={accept} />
      <Button title="No" accessibilityLabel="No, do not save" secondary onPress={decline} />
    </View>}
    {step === 'choosing' && <View style={{ gap: 8 }}>
      <Text style={styles.label}>Which product were you using?</Text>
      {products.map(product => <Button
        key={product.userProductId}
        title={product.label}
        accessibilityLabel={`Product: ${product.label}`}
        secondary
        onPress={() => choose(product.userProductId, executionId)}
      />)}
      <Button title="Not sure" accessibilityLabel="Product: Not sure" secondary onPress={() => choose(null, executionId)} />
      <Button title="Do not save" secondary onPress={decline} />
    </View>}
    <View accessibilityLiveRegion="polite">
      {step === 'waiting' && <Text style={styles.body}>Not saved yet. It will be saved once your stop reaches your account. If the app closes first, it is not saved.</Text>}
      {step === 'saving' && <Text style={styles.body}>Saving…</Text>}
      {step === 'saved' && <Text style={styles.body}>Saved to your account.</Text>}
      {step === 'failed' && <Text style={styles.error}>We could not confirm that it was saved. Check your connection and try again.</Text>}
    </View>
    {step === 'failed' && reportId !== null && <Button title="Try again" secondary onPress={send} />}
    {(step === 'waiting' || step === 'failed') && <Button title="Do not save" secondary onPress={decline} />}
  </View>;
}
