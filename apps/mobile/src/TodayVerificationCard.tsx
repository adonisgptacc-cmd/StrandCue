import { Text, View } from 'react-native';

import {
  VERIFICATION_CARD_HEADING,
  VERIFICATION_GAP_COUNT,
  VERIFICATION_SCOPE,
  VERIFICATION_ZERO_GAP,
} from './guidance/guidance-copy';
import type { TodayAdvisory } from './guidance/today-guidance-server-api';
import { styles } from './ui';

/**
 * Item 8 Task 4: an optional, advisory-only note about the verification
 * checks made for this plan. It receives only the neutral owner copy and the
 * gap count the client boundary allowlisted. It never receives — and therefore
 * cannot render — internal diagnostics, outcome kinds, product names, rule or
 * version ids, scores, or a completion claim.
 */
export function TodayVerificationCard({ audit }: { readonly audit: TodayAdvisory }) {
  return <View style={styles.card}>
    <Text
      style={styles.heading}
      accessibilityRole="header"
      accessibilityLabel={VERIFICATION_CARD_HEADING}
    >
      {VERIFICATION_CARD_HEADING}
    </Text>
    <Text style={styles.body} accessibilityLabel={VERIFICATION_SCOPE}>
      {VERIFICATION_SCOPE}
    </Text>
    {audit.gapCount === 0 ? (
      <Text style={styles.body} accessibilityLabel={VERIFICATION_ZERO_GAP}>
        {VERIFICATION_ZERO_GAP}
      </Text>
    ) : (
      <>
        <Text style={styles.body} accessibilityLabel={VERIFICATION_GAP_COUNT(audit.gapCount)}>
          {VERIFICATION_GAP_COUNT(audit.gapCount)}
        </Text>
        <Text style={styles.body} accessibilityLabel={audit.ownerCopy.summary}>
          {audit.ownerCopy.summary}
        </Text>
        {audit.ownerCopy.items.map((item, index) => (
          <Text key={`${index}:${item}`} style={styles.body} accessibilityLabel={item}>
            {item}
          </Text>
        ))}
      </>
    )}
  </View>;
}
