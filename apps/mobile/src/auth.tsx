import { useEffect, useRef, useState } from 'react';
import { AppState, Pressable, Text, View } from 'react-native';
import * as Linking from 'expo-linking';
import type { User } from '@supabase/supabase-js';
import { RECOVERY_ACTIVE_KEY, RECOVERY_KEY, secureStorage, supabase } from './client';
import { authNeedsLoading, isApprovedAuthCallback, isRefusedRecoveryCallback, isSessionRevokedError, maxOfflineRefreshAttempts, parseRecoveryCallback, recoveryFailureMessage, resolveAuthRefresh, resolvedRefreshUser } from './contracts';
import { clearAllCheckInDrafts } from './guidance/current-condition-state';
import { transitionServiceDraftOwner } from './service-form';
import { clearOwnerDeviceData } from './owner-device-data';
import { clearReminderOwnerState } from './reminder-owner-lifecycle';
import { Button, Field, Page, styles } from './ui';

export const serviceDraftCleanupNotice = 'Device drafts from the previous account could not be cleared. Sign out before sharing this device.';
// The server rejected this session (revoked, deleted, expired or invalid):
// retaining the prior user would keep rendering another account's record.
export const sessionRevokedNotice = 'Your session is no longer valid. This device has been signed out.';
// Transient failures are retained only up to maxOfflineRefreshAttempts; past
// that the device signs out rather than presenting a stale account forever.
export const sessionUnverifiableNotice = 'Your session could not be verified after several attempts. This device has been signed out.';
const refreshDeferredNotice = 'Your session could not be refreshed yet. Your open record is unchanged.';
const sessionCheckFailedNotice = 'Your session could not be verified. Check your connection and try again.';
/** Wait before the nth automatic session check after an offline start. */
export const reconnectDelayMs = (attempt: number) => Math.min(3_000 * 2 ** (attempt - 1), 15_000);
const deviceCleanupNotice = 'Saved drafts and reminders could not be cleared from this device. Please try signing out again before sharing it.';
const authCallbackUrl = 'https://strandcue.adonisgptacc.workers.dev/auth/callback';

type RecoveryAuth = {
  exchangeCodeForSession: (code: string, options: {flowId: string}) => Promise<{data: {session?: unknown; redirectType?: string}; error: unknown}>;
  signOut: (options: {scope: 'local'}) => Promise<unknown>;
};

type RecoveryOutcome = {status: 'ready'} | {status: 'failed'; reason: 'invalid' | 'expired'};

export function createRecoveryCallbackGate() {
  let completed: RecoveryOutcome | null = null;
  let inFlight: Promise<RecoveryOutcome> | null = null;
  return {
    run(operation: () => Promise<RecoveryOutcome>): Promise<RecoveryOutcome> {
      if (completed) return Promise.resolve(completed);
      if (inFlight) return inFlight;
      inFlight = operation().then(result => {
        if (result.status === 'ready') completed = result;
        return result;
      }).finally(() => { inFlight = null; });
      return inFlight;
    },
    reset() { completed = null; inFlight = null; },
  };
}

const recoveryCallbackGate = createRecoveryCallbackGate();

export async function completeRecoveryCallback(options: {
  url: string;
  pending: boolean;
  auth: RecoveryAuth;
  removeRecoveryMarker: () => Promise<void>;
}): Promise<RecoveryOutcome> {
  // Tapping an old, refused email must not cancel a newer request that is still
  // waiting on this device.
  if (options.pending && isRefusedRecoveryCallback(options.url)) return {status: 'failed', reason: 'expired'};
  const callback = parseRecoveryCallback(options.url, options.pending);
  if (!callback) {
    await options.removeRecoveryMarker();
    await options.auth.signOut({scope: 'local'});
    return {status: 'failed', reason: 'invalid'};
  }
  const {data, error} = await options.auth.exchangeCodeForSession(callback.code, {flowId: callback.flowId});
  await options.removeRecoveryMarker();
  if (error || data.redirectType !== 'recovery' || !data.session) {
    await options.auth.signOut({scope: 'local'});
    return {status: 'failed', reason: 'expired'};
  }
  return {status: 'ready'};
}

export function useAccount() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(!!supabase);
  const [recovery, setRecovery] = useState(false);
  const [notice, setNotice] = useState('');
  // A stored session that could not be checked yet: nothing is shown from it,
  // and it is kept until the server accepts or rejects it.
  const [unverified, setUnverified] = useState(false);
  const retryRef = useRef<() => void>(() => undefined);
  const chooseSignInRef = useRef<() => void>(() => undefined);
  const resumeRef = useRef<() => void>(() => undefined);
  const verifiedUser = useRef<User | null>(null);
  const recoveryRef = useRef(false);
  const offlineFailures = useRef(0);
  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    let mounted = true;
    let epoch = 0;
    let initialLinkChecked = false;
    let reconnecting = false;
    let reconnectAttempt = 0;
    let signInChosen = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    const stopReconnecting = () => {
      clearTimeout(reconnectTimer);
      reconnecting = false;
      reconnectAttempt = 0;
      if (mounted) setUnverified(false);
    };
    const clearAccountState = (message: string, request: number) => {
      const departingOwner = verifiedUser.current?.id;
      stopReconnecting();
      offlineFailures.current = 0;
      verifiedUser.current = null;
      setUser(null);
      setRecovery(false);
      setNotice(message);
      setLoading(false);
      // Purge the dead local session so it does not persist in storage and
      // auto-refresh does not keep retrying a dead refresh token. The
      // resulting SIGNED_OUT event re-enters the same clearing path
      // idempotently: same null state, no notice change, no extra sign-out.
      client.auth.stopAutoRefresh();
      void client.auth.signOut({scope: 'local'}).catch(() => undefined);
      if (departingOwner) {
        void clearOwnerDeviceData(departingOwner).catch(() => {
          if (mounted && request === epoch) setNotice(deviceCleanupNotice);
        });
      }
      // The temporary check-in and the resolver state belong to the account
      // that is going away. They live in memory only, and they go with it.
      clearAllCheckInDrafts();
      void transitionServiceDraftOwner(secureStorage, null, () => mounted && request === epoch, clearOwnerDeviceData).catch(() => {
        if (mounted && request === epoch) setNotice(serviceDraftCleanupNotice);
      });
    };
    const refresh = (hideExisting = false, quiet = false) => {
      clearTimeout(reconnectTimer);
      const request = ++epoch;
      // A background reconnect leaves the reconnect screen where it is.
      if (!quiet) setLoading(hideExisting || authNeedsLoading(!!verifiedUser.current));
      const isCurrent = () => mounted && request === epoch;
      void client.auth.getUser()
        .then(result => {
          if (!isCurrent()) return null;
          if (result.error && isSessionRevokedError(result.error)) {
            clearAccountState(sessionRevokedNotice, request);
            return null;
          }
          return resolveAuthRefresh(result, (owner, guard) => transitionServiceDraftOwner(secureStorage, owner, guard, clearOwnerDeviceData), isCurrent);
        })
        .then(async outcome => {
        if (outcome && isCurrent()) {
          const departingOwner = verifiedUser.current?.id;
          if (departingOwner && departingOwner !== outcome.user?.id) {
            try { await clearOwnerDeviceData(departingOwner); }
            catch {
              if (!isCurrent()) return;
              clearAccountState(deviceCleanupNotice, request);
              return;
            }
          }
          if (!isCurrent()) return;
          stopReconnecting();
          offlineFailures.current = 0;
          verifiedUser.current = outcome.user;
          setUser(outcome.user);
          setNotice(current => outcome.cleanupFailed ? serviceDraftCleanupNotice
            : [serviceDraftCleanupNotice, refreshDeferredNotice, sessionCheckFailedNotice].includes(current) ? '' : current);
          setLoading(false);
        }
      }).catch(() => {
        if (mounted && request === epoch) {
          // The bound limits how long a record stays on screen unverified. With
          // no verified user nothing is shown, so the stored session is kept.
          if (verifiedUser.current) offlineFailures.current += 1;
          if (offlineFailures.current > maxOfflineRefreshAttempts) {
            clearAccountState(sessionUnverifiableNotice, request);
            return;
          }
          const retained = resolvedRefreshUser(verifiedUser.current, null, true);
          verifiedUser.current = retained;
          setUser(retained);
          setNotice(retained ? refreshDeferredNotice : sessionCheckFailedNotice);
          setLoading(false);
          if (!retained) {
            reconnecting = true;
            reconnectAttempt += 1;
            setUnverified(true);
            reconnectTimer = setTimeout(reconnect, reconnectDelayMs(reconnectAttempt));
          }
        }
      });
    };
    function reconnect() {
      if (!mounted || !reconnecting) return;
      // A link is being checked: look again later instead of dropping the retry.
      if (recoveryRef.current) {
        clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(reconnect, reconnectDelayMs(reconnectAttempt));
        return;
      }
      refresh(false, true);
    }
    retryRef.current = reconnect;
    // A finished recovery reports PASSWORD_RECOVERY rather than SIGNED_IN, so
    // the new session is checked here instead of waiting for an event.
    resumeRef.current = () => { signInChosen = false; refresh(true); };
    // The person asked for the sign-in form: the stored session must not replace it.
    chooseSignInRef.current = () => {
      signInChosen = true;
      clearTimeout(reconnectTimer);
      reconnecting = false;
      ++epoch;
    };
    // True while a recovery link is being exchanged.
    let processing = false;
    const {data: {subscription}} = client.auth.onAuthStateChange(event => {
      if (event === 'SIGNED_IN') signInChosen = false;
      if (event === 'SIGNED_OUT') {
        const request = ++epoch;
        const departingOwner = verifiedUser.current?.id;
        stopReconnecting();
        // A reset screen with no session behind it cannot finish, and while it
        // counts as open every later sign-in is ignored.
        if (recoveryRef.current && !processing) {
          recoveryRef.current = false;
          signInChosen = false;
          recoveryCallbackGate.reset();
          void secureStorage.removeItem(RECOVERY_ACTIVE_KEY);
          setNotice(sessionRevokedNotice);
        }
        // The open sign-in form belongs to the reconnect screen. Leaving that
        // screen would remount it as sign-up and drop what was typed.
        if (signInChosen) setUnverified(true);
        setNotice(current => current === sessionCheckFailedNotice ? sessionRevokedNotice : current);
        offlineFailures.current = 0;
        verifiedUser.current = null; setUser(null); setRecovery(false); setLoading(false);
        // The session ended, so the check-in and the resolver state that
        // belonged to it are cleared with it.
        clearAllCheckInDrafts();
        if (departingOwner) {
          void clearOwnerDeviceData(departingOwner).catch(() => {
            if (mounted && request === epoch) setNotice(deviceCleanupNotice);
          });
        }
        void transitionServiceDraftOwner(secureStorage, null, () => mounted && request === epoch, clearOwnerDeviceData).catch(() => {
          if (mounted && request === epoch) setNotice(serviceDraftCleanupNotice);
        });
      } else setTimeout(() => { if (mounted && initialLinkChecked && !recoveryRef.current && !signInChosen) refresh(event === 'SIGNED_IN'); }, 0);
    });
    const state = AppState.addEventListener('change', value => {
      if (value === 'active') { client.auth.startAutoRefresh(); reconnect(); } else client.auth.stopAutoRefresh();
    });
    const callback = async (url: string) => {
      if (processing) return;
      processing = true;
      // Exchanging the recovery code emits SIGNED_IN before the promise resolves.
      // Gate normal profile routing for the whole exchange, not only afterwards.
      recoveryRef.current = true;
      try {
        if (await secureStorage.getItem(RECOVERY_ACTIVE_KEY) === '1') {
          if (mounted) {setRecovery(true); setLoading(false); setNotice('');}
          return;
        }
        const raw = await secureStorage.getItem(RECOVERY_KEY);
        // An approved URL is not proof that this device requested recovery.
        // Ignore unsolicited links and resume ordinary account verification.
        if (raw === null) {
          recoveryRef.current = false;
          if (!initialLinkChecked) refresh();
          return;
        }
        const started = raw ? Number(raw) : 0;
        const outcome = await recoveryCallbackGate.run(() => completeRecoveryCallback({
          url,
          pending: started > 0 && Date.now() - started < 3_600_000 && Date.now() >= started,
          auth: client.auth,
          removeRecoveryMarker: () => secureStorage.removeItem(RECOVERY_KEY),
        }));
        if (outcome.status === 'failed') {
          recoveryRef.current = false;
          const departingOwner = verifiedUser.current?.id;
          verifiedUser.current = null;
          if (departingOwner) void clearReminderOwnerState(departingOwner).catch(() => { if (mounted) setNotice(deviceCleanupNotice); });
          if (mounted) { setUser(null); setRecovery(false); setLoading(false); setNotice(recoveryFailureMessage(outcome.reason)); }
          return;
        }
        await secureStorage.setItem(RECOVERY_ACTIVE_KEY, '1');
        if (mounted) {setRecovery(true); setLoading(false); setNotice('');}
      } catch {
        recoveryRef.current = false;
        const departingOwner = verifiedUser.current?.id;
        verifiedUser.current = null;
        await secureStorage.removeItem(RECOVERY_KEY).catch(() => undefined);
        await client.auth.signOut({scope: 'local'}).catch(() => undefined);
        if (departingOwner) void clearReminderOwnerState(departingOwner).catch(() => { if (mounted) setNotice(deviceCleanupNotice); });
        if (mounted) { setUser(null); setRecovery(false); setLoading(false); setNotice(recoveryFailureMessage('failure')); }
      }
      finally { processing = false; }
    };
    void secureStorage.getItem(RECOVERY_ACTIVE_KEY).then(async active => {
      if (!mounted) return;
      if (active === '1') {
        recoveryRef.current = true;
        initialLinkChecked = true;
        setRecovery(true);
        setLoading(false);
        // The session may have ended elsewhere, for example by a sign-out just
        // before the app closed. A read that fails says nothing about that.
        try {
          const stored = await client.auth.getSession();
          if (!mounted || !recoveryRef.current || stored.error || stored.data.session) return;
        } catch { return; }
        recoveryRef.current = false;
        await secureStorage.removeItem(RECOVERY_ACTIVE_KEY);
        if (!mounted) return;
        setRecovery(false);
        refresh(true);
        return;
      }
      const url = await Linking.getInitialURL();
      if (!mounted) return;
      if (url && isApprovedAuthCallback(url)) await callback(url);
      else refresh();
      initialLinkChecked = true;
    }).catch(() => {
      if (mounted) { initialLinkChecked = true; refresh(); }
    });
    const links = Linking.addEventListener('url', ({url}) => { if (isApprovedAuthCallback(url)) void callback(url); });
    return () => {mounted = false; ++epoch; clearTimeout(reconnectTimer); subscription.unsubscribe(); state.remove(); links.remove();};
  }, []);
  return {user, loading, recovery, notice, unverified, retry: () => retryRef.current(), chooseSignIn: () => chooseSignInRef.current(), finishRecovery: () => {
    recoveryCallbackGate.reset();
    recoveryRef.current = false;
    void secureStorage.removeItem(RECOVERY_ACTIVE_KEY);
    setRecovery(false);
    resumeRef.current();
  }};
}

/**
 * Shown when this device holds a session that cannot be checked yet. It paints
 * no record. The check repeats by itself; signing in instead replaces the
 * stored session.
 */
export function ReconnectScreen({notice, onRetry, onSignIn}: {notice: string; onRetry: () => void; onSignIn: () => void}) {
  const [signIn, setSignIn] = useState(false);
  if (signIn) return <AuthScreen notice={notice} initialMode="signin"/>;
  return <Page><Text style={styles.title}>Waiting for a connection.</Text><View style={styles.card}>
    <Text accessibilityRole="alert" style={styles.body}>{notice}</Text>
    <Text style={styles.body}>StrandCue will try again by itself. Your records stay hidden until your session is checked.</Text>
    <Button title="Try again" onPress={onRetry}/>
    <Button title="Sign in instead" secondary onPress={() => { onSignIn(); setSignIn(true); }}/>
  </View></Page>;
}

export function AuthScreen({notice = '', initialMode = 'signup'}: {notice?: string; initialMode?: 'signin'|'signup'}) {
  const [mode, setMode] = useState<'signin'|'signup'|'recovery'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [adult, setAdult] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [messageState, setMessageState] = useState({notice, message: notice});
  const [busy, setBusy] = useState(false);
  if (messageState.notice !== notice) setMessageState({notice, message: notice});
  const message = messageState.notice === notice ? messageState.message : notice;
  const setMessage = (nextMessage: string) => setMessageState({notice, message: nextMessage});
  const submit = async () => {
    if (!supabase) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {setMessage('Enter a valid email address.'); return;}
    if (mode === 'signup' && (!adult || password.length < 12)) {setMessage('Confirm you are 18 or older and use a password with at least 12 characters.'); return;}
    if (mode === 'signup' && !agreed) {setMessage('Read and agree to the Privacy Notice and Terms of Use before creating an account.'); return;}
    setBusy(true); setMessage('');
    try {
      if (mode === 'recovery') {
        await secureStorage.setItem(RECOVERY_KEY, String(Date.now()));
        const {error} = await supabase.auth.resetPasswordForEmail(email.trim(), {redirectTo: authCallbackUrl});
        if (error) throw error;
        setMessage('If that account exists, a recovery email is on its way. Open the link on this device.');
      } else if (mode === 'signup') {
        const {error} = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {emailRedirectTo: authCallbackUrl},
        });
        if (error) throw error;
        setMessage('Check your email to confirm your account, then sign in here.');
        setMode('signin'); setPassword(''); setAgreed(false);
      } else {
        const {error} = await supabase.auth.signInWithPassword({email: email.trim(), password});
        if (error) throw error;
      }
    } catch {setMessage('We could not complete that request. Check your details and connection, then try again.');}
    finally {setBusy(false);}
  };
  return <Page><Text style={styles.kicker}>YOUR HAIR. YOUR PRODUCTS. YOUR NEXT BEST STEP.</Text><Text style={styles.title}>Your hair’s story,{ '\n' }and what to do next.</Text><Text style={styles.subtitle}>Colour, salon visits, heat, the products you own — all of it kept straight, all of it yours. Start wherever you are.</Text>
    <View style={styles.card}><Text style={styles.heading}>{mode === 'signup' ? 'Start your hair record' : mode === 'signin' ? 'Welcome back' : 'Recover your account'}</Text>
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email"/>
      {mode !== 'recovery' && <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} />}
      {mode === 'signup' && <Button title={adult ? '✓ I am 18 or older' : 'Confirm: I am 18 or older'} secondary onPress={() => setAdult(!adult)} />}
      {mode === 'signup' && <View style={{gap: 8}}>
        <Text style={styles.body}>Read how StrandCue uses your private hair record and the terms for this service.</Text>
        <View style={styles.row}>
          <Button title="Read privacy notice" secondary onPress={() => { void Linking.openURL('https://strandcue.co.za/privacy').catch(() => setMessage('The privacy notice could not open. Please try again.')); }} />
          <Button title="Read terms of use" secondary onPress={() => { void Linking.openURL('https://strandcue.co.za/terms').catch(() => setMessage('The terms could not open. Please try again.')); }} />
        </View>
        <Pressable accessibilityRole="checkbox" accessibilityLabel="I agree to the Privacy Notice and Terms of Use" accessibilityState={{checked: agreed}} onPress={() => setAgreed(value => !value)} style={styles.pill}>
          <Text style={styles.body}>{agreed ? '✓ ' : ''}I agree to the Privacy Notice and Terms of Use.</Text>
        </Pressable>
      </View>}
      {!!message && <Text accessibilityRole="alert" style={styles.body}>{message}</Text>}
      <Button title={busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : mode === 'signin' ? 'Sign in' : 'Send recovery link'} disabled={busy || (mode === 'signup' && (!adult || !agreed))} onPress={() => void submit()} />
      <Button title={mode === 'signup' ? 'Already have an account? Sign in' : 'Create an account'} secondary disabled={busy} onPress={() => {setMode(mode === 'signup' ? 'signin' : 'signup'); setAgreed(false); setMessage('');}} />
      {mode === 'signin' && <Button title="Forgot password?" secondary onPress={() => {setMode('recovery'); setMessage('');}}/>}
    </View><Text style={styles.subtitle}>For adults in South Africa. A private cosmetic hair-care record, without diagnosis or medical advice.</Text></Page>;
}

// Stable supabase-js identifier surfaced on AuthError.code when a password update
// is rejected because the session is not recent enough. Source:
// node_modules/@supabase/auth-js/src/lib/error-codes.ts ('reauthentication_needed').
export const reauthenticationRequiredCode = 'reauthentication_needed';

export function isReauthenticationRequired(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as {code?: unknown}).code;
  if (typeof code === 'string' && code.toLowerCase() === reauthenticationRequiredCode) return true;
  const message = (error as {message?: unknown}).message;
  return typeof message === 'string' && /reauthenticat/i.test(message);
}

export function ResetPassword({onComplete}: {onComplete: () => void}) {
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (password.length < 12) {setMessage('Use at least 12 characters.'); return;}
    setBusy(true);
    try {const result = await supabase!.auth.updateUser({password}); if (result.error) throw result.error; setPassword(''); onComplete();}
    // Task 10 (secure password change): with secure_password_change enabled, Supabase rejects
    // stale-session password updates with AuthError code 'reauthentication_needed'
    // (see @supabase/auth-js error-codes.ts). Keep the typed password and say so honestly.
    catch (failure) {
      if (isReauthenticationRequired(failure)) {
        setMessage('Your session needs a fresh sign-in before this change. Sign in again or request a new recovery link, then try again — your new password is kept above.');
        return;
      }
      setMessage('Your password could not be changed. Request a new recovery link if this one expired.');
    }
    finally {setBusy(false);}
  };
  return <Page><Text style={styles.title}>A fresh start.</Text><View style={styles.card}><Field label="New password" secureTextEntry autoComplete="new-password" value={password} onChangeText={setPassword}/><Text accessibilityRole="alert" style={styles.body}>{message}</Text><Button title={busy ? 'Saving…' : 'Save new password'} disabled={busy} onPress={() => void submit()}/></View></Page>;
}
