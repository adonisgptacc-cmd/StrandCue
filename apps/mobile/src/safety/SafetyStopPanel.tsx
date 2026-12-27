import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { clearCheckInDraft } from '../guidance/current-condition-state';
import { useItemNames } from '../guidance/use-item-names';
import { listUserProducts, type ShelfItem } from '../shelf-api';
import { Button } from '../ui';
import { CURRENT_SAFETY_CONTENT, shownSafetyContent } from './safety-content';
import { useSafetyDetails, type SafetyPlan } from './safety-details';
import { SafetyStopLift } from './SafetyStopLift';
import { SafetyStopScreen, type SafetyProductChoice } from './SafetyStopScreen';
import { useSafetyStop } from './use-safety-stop';

/** The shelf and the plan's products. Without the shelf, "Not sure" and the plan's named products remain. */
function useProductChoices(wanted: boolean, plan: SafetyPlan | null): readonly SafetyProductChoice[] {
  const [shelf, setShelf] = useState<readonly ShelfItem[]>([]);
  useEffect(() => {
    if (!wanted) return undefined;
    let live = true;
    void listUserProducts({ limit: 100 }).then(list => { if (live) setShelf(list.items); }, () => undefined);
    return () => { live = false; };
  }, [wanted]);
  const names = useItemNames(shelf.filter(item => !item.manualName).map(item => ({ kind: 'shelf-item' as const, id: item.id })));

  const planned = new Map((plan?.products ?? []).map(product => [product.userProductId, product.label]));
  const choices = shelf.map(item => ({
    userProductId: item.id,
    label: item.manualName || (names.get(item.id) ?? 'Unnamed shelf item'),
    inPlan: planned.has(item.id),
  }));
  const missing = [...planned].flatMap(([userProductId, label]) =>
    label === null || shelf.some(item => item.id === userProductId) ? [] : [{ userProductId, label, inPlan: true }]);
  return [...missing, ...choices];
}

/** The stop screen and the way to lift it. Place it in a scrolling screen: large text needs the room. */
export function SafetyStopPanel({ ownerId }: { readonly ownerId: string }) {
  const { reportId } = useSafetyStop(ownerId);
  const { step, plan } = useSafetyDetails(ownerId, reportId);
  const [lifting, setLifting] = useState(false);
  const products = useProductChoices(step === 'asking' || step === 'choosing', plan);
  const content = shownSafetyContent(CURRENT_SAFETY_CONTENT);
  // The next plan needs a new check-in, wherever the stop was reported.
  useEffect(() => { clearCheckInDraft(ownerId); }, [ownerId]);

  if (lifting) {
    return <SafetyStopLift ownerId={ownerId} content={content} onLifted={() => setLifting(false)} onCancel={() => setLifting(false)} />;
  }
  return <View style={{ gap: 16 }}>
    <SafetyStopScreen
      ownerId={ownerId}
      content={content}
      reportId={reportId}
      productChoices={products}
      executionId={plan?.executionId ?? null}
    />
    <Button title="Lift this stop" secondary onPress={() => setLifting(true)} />
  </View>;
}
