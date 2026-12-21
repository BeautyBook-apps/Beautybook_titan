import { createClient } from '@supabase/supabase-js';
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';

const rawUrl = import.meta.env.VITE_SUPABASE_URL || 'https://vimusrczrjvefsbljtmf.supabase.co';
const supabaseUrl = String(rawUrl).trim().replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '');
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZpbXVzcmN6cmp2ZWZzYmxqdG1mIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE5ODg1MDksImV4cCI6MjA5NzU2NDUwOX0.2fSiqWfYKs3fadwRkS9Nvdq9b9JqnsmtMTHg-wN5m6k';

function isNativeRuntime() {
  return Boolean(Capacitor.isNativePlatform?.());
}

function isMobileBrowser() {
  if (typeof navigator === 'undefined' || isNativeRuntime()) return false;
  const userAgent = navigator.userAgent || '';
  const iPadDesktopMode = /Macintosh/i.test(userAgent) && navigator.maxTouchPoints > 1;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(userAgent) || iPadDesktopMode;
}

// Safari/Chrome mobile can isolate the PKCE verifier when returning from the
// external Google page. Implicit handles the browser-only case reliably;
// desktop and native Capacitor keep the stronger PKCE flow.
const browserAuthFlow = isMobileBrowser() ? 'implicit' : 'pkce';

// Capacitor's WebView localStorage is usually persistent, but it can be lost
// when the mobile OS kills the WebView while the app is in the background.
// Preferences is backed by the native key-value store and survives that
// lifecycle. Keep localStorage as a fallback and migrate an existing session
// the first time the native app starts after this change.
const nativeAuthStorage = isNativeRuntime() ? {
  async getItem(key) {
    try {
      const { value } = await Preferences.get({ key });
      if (value !== null && value !== undefined) return value;

      const fallback = window.localStorage.getItem(key);
      if (fallback !== null) {
        await Preferences.set({ key, value: fallback });
      }
      return fallback;
    } catch {
      try { return window.localStorage.getItem(key); } catch { return null; }
    }
  },
  async setItem(key, value) {
    try { await Preferences.set({ key, value }); } catch {}
    try { window.localStorage.setItem(key, value); } catch {}
  },
  async removeItem(key) {
    try { await Preferences.remove({ key }); } catch {}
    try { window.localStorage.removeItem(key); } catch {}
  },
} : undefined;

// Match Supabase's default key so existing installed sessions are preserved.
const authStorageKey = `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token`;

export async function clearPersistedAuthSession() {
  for (const key of [authStorageKey, `${authStorageKey}-user`, `${authStorageKey}-code-verifier`]) {
    if (nativeAuthStorage) await nativeAuthStorage.removeItem(key);
    else { try { window.localStorage.removeItem(key); } catch { /* storage unavailable */ } }
  }
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey,
  {
    auth: {
      persistSession: true,
      storageKey: authStorageKey,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: browserAuthFlow,
      ...(nativeAuthStorage ? { storage: nativeAuthStorage } : {}),
    },
    realtime: {
      params: {
        eventsPerSecond: 10,
      },
    },
  }
);

// Origine de l'application : toujours HTTP en local pour éviter les problèmes SSL
export const appOrigin = (() => {
  if (typeof window !== 'undefined') {
    let origin = window.location.origin;
    // Force HTTP pour localhost (Google OAuth autorise http://localhost)
    if (origin.includes('localhost:') || origin.includes('127.0.0.1:')) {
      origin = origin.replace(/^https:/i, 'http:');
    }
    return origin.replace(/\/$/, '');
  }
  return (import.meta.env.VITE_PUBLIC_APP_URL || 'http://localhost:5173').replace(/\/$/, '');
})();
export const authCallbackUrl = `${appOrigin}/auth/callback`;
