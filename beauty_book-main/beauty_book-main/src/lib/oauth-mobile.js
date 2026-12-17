import { supabase } from '@/api/supabaseClient';
import { startSocialAuth } from '@/lib/socialAuth';
import { Browser } from '@capacitor/browser';

export const NATIVE_OAUTH_CALLBACK_URL = 'com.appsbeautybook.app://auth/callback';

export function isNativeApp() { return Boolean(window.Capacitor?.isNativePlatform?.()); }

export async function signInWithOAuthMobile(provider, { mode = 'login' } = {}) {
  const native = isNativeApp();
  return startSocialAuth(supabase, provider, {
    mode,
    origin: window.location.origin,
    callbackUrl: native ? NATIVE_OAUTH_CALLBACK_URL : undefined,
    storage: sessionStorage,
    redirect: async url => {
      if (!native) {
        window.location.assign(url);
        return;
      }
      try {
        await Browser.open({ url, presentationStyle: 'fullscreen' });
      } catch {
        // Keep a usable fallback for a native build where the Browser plugin
        // was not synced yet.
        window.location.assign(url);
      }
    },
  });
}

export const signInWithOAuthWeb = signInWithOAuthMobile;
