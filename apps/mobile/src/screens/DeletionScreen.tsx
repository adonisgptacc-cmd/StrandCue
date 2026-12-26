import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import {
  cancelDeletion,
  deletionCancelMessage,
  deletionStatusMessage,
  recentAuthMessage,
  requestDeletion,
  statusDeletion,
  type DeletionStatus,
} from '../deletion-api';
import { deletionGraceDays } from '../deletion-grace';
import { clearCheckInDraft } from '../guidance/current-condition-state';
import { clearOwnerDeviceData } from '../owner-device-data';
import { Button, styles } from '../ui';

const CONFIRM_TEXT = 'DELETE MY ACCOUNT';

// onCancelled is passed by the start-up gate, where the account is already
// deleting: there is no delete form there, and the app reloads after a cancel.
type Props = { owner: string; onCancelled?: () => void };

export function DeletionScreen({ owner, onCancelled }: Props) {
  return <OwnerDeletionScreen key={owner} owner={owner} onCancelled={onCancelled} />;
}

function OwnerDeletionScreen({ owner, onCancelled }: Props) {
  const [status, setStatus] = useState<DeletionStatus | null>(null);
  const [reason, setReason] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const [operationId, setOperationId] = useState(() => Crypto.randomUUID());
  const pendingRequest = useRef<Readonly<{ operationId: string; reason: string | null }> | null>(null);
  const [retryPending, setRetryPending] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const alive = useRef(true);
  const generation = useRef(0);
  const loadStatus = useCallback(() => {
    const request = ++generation.current;
    return statusDeletion().then(next => {
      if (alive.current && request === generation.current) setStatus(next);
    }, (caught: unknown) => {
      // A reload after a failed cancel keeps the cancel message; refresh() clears it first.
      if (alive.current && request === generation.current) setError(previous => previous || recentAuthMessage((caught as { message?: string })?.message ?? 'Account status could not be loaded.'));
    }).finally(() => { if (alive.current && request === generation.current) setBusy(false); });
  }, []);
  const refresh = () => {
    setBusy(true); setError('');
    return loadStatus();
  };
  const invalidate = useCallback(() => {
    alive.current = false;
    ++generation.current;
  }, []);
  useEffect(() => {
    alive.current = true;
    void loadStatus();
    return invalidate;
  }, [loadStatus, invalidate]);
  // At the start-up gate an active account has nothing to do here: a cancel
  // whose response was lost, or one made on another device, lands on this.
  useEffect(() => {
    if (status?.accountStatus === 'active') onCancelled?.();
  }, [status, onCancelled]);

  const request = async () => {
    if (confirmText !== CONFIRM_TEXT) {
      setError(`Type "${CONFIRM_TEXT}" to confirm.`);
      return;
    }
    setBusy(true); setError('');
    try {
      // Freeze both the operation and its payload until a receipt is known.
      // A lost response must retry the exact request already sent.
      const payload = pendingRequest.current ?? { operationId, reason: reason.trim() ? reason : null };
      pendingRequest.current = payload;
      setRetryPending(true);
      await requestDeletion(payload.operationId, payload.reason);
      // The account is going away, so the temporary check-in and the
      // resolver state that belonged to it go with it, whether or not this
      // screen is still on the way out.
      clearCheckInDraft(owner);
      const deviceCleared = await clearOwnerDeviceData(owner).then(() => true, () => false);
      if (!alive.current) return;
      pendingRequest.current = null;
      setRetryPending(false);
      setOperationId(Crypto.randomUUID());
      setReason('');
      setConfirmText('');
      await refresh();
      if (!deviceCleared && alive.current) setError('Your deletion request was accepted, but saved drafts could not be cleared from this device. Sign out before sharing it.');
    } catch (caught) {
      if (!alive.current) return;
      setError(recentAuthMessage((caught as { message?: string })?.message ?? 'Deletion could not be requested.'));
    } finally { if (alive.current) setBusy(false); }
  };

  const cancel = async () => {
    setBusy(true); setError('');
    try {
      await cancelDeletion();
      if (!alive.current) return;
      if (onCancelled) { onCancelled(); return; }
      pendingRequest.current = null;
      setRetryPending(false);
      setOperationId(Crypto.randomUUID());
      setReason('');
      setConfirmText('');
      await refresh();
    } catch (caught) {
      if (!alive.current) return;
      setError(deletionCancelMessage((caught as { message?: string })?.message ?? ''));
      // The server may have cancelled or purged regardless, so ask again.
      if (onCancelled) await loadStatus();
    } finally { if (alive.current) setBusy(false); }
  };

  return <ScrollView style={styles.page} contentContainerStyle={styles.content}>
    <View style={styles.card}>
      <Text style={styles.heading}>Delete account</Text>
      <Text style={styles.body}>Deleting removes your Hair Passport, services, activities, shelf, tools and history. Catalogue facts stay. You can cancel for {deletionGraceDays} days; after that your records are permanently deleted and this cannot be undone. Drafts and reminders on this device are removed as soon as you ask.</Text>
      {status && <Text style={styles.body}>{deletionStatusMessage(status)}</Text>}
    </View>
    {status?.accountStatus === 'deleting' && <>
      <Button title={busy ? 'Working…' : 'Cancel deletion'} disabled={busy} onPress={() => void cancel()} />
    </>}
    {!onCancelled && (!status || status.accountStatus === 'active') && <>
      <View style={styles.card}>
        <Text style={styles.label}>Reason (optional, at most 500 characters)</Text>
        <TextInput accessibilityLabel="Reason for deletion" value={reason} onChangeText={setReason} editable={!retryPending} maxLength={500} multiline style={styles.input} />
        <Text style={styles.label}>Type &quot;{CONFIRM_TEXT}&quot; to confirm</Text>
        <TextInput accessibilityLabel="Deletion confirmation" value={confirmText} onChangeText={setConfirmText} autoCapitalize="characters" style={styles.input} />
      </View>
      {retryPending && <Text style={styles.body}>Your previous request may still be processing. Retry it or refresh the account status.</Text>}
      <Button title={busy ? 'Working…' : retryPending ? 'Retry deletion' : 'Delete my account'} disabled={busy} onPress={() => void request()} />
    </>}
    <Button title="Refresh status" secondary disabled={busy} onPress={() => void refresh()} />
    {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
  </ScrollView>;
}

export default DeletionScreen;
