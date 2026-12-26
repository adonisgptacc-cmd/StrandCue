import { useEffect } from 'react';
import { Platform } from 'react-native';
import { useRouter } from 'expo-router';

import Home from '../index';

/**
 * The route a recovery link opens. On a device the Home screen reads the link
 * itself (its listener when the app is running, the launch URL otherwise), so
 * this route only gets out of the way. Rendering a second Home here covered the
 * first one, and with it the new-password form.
 */
export default function AuthCallback() {
  const router = useRouter();
  const native = Platform.OS !== 'web';
  useEffect(() => {
    if (!native) return;
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, [native, router]);
  return native ? null : <Home />;
}
