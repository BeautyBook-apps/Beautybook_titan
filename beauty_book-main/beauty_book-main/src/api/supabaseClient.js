import { createClient } from '@supabase/supabase-js';

export function normalizeSupabaseUrl(raw) {
  if (!raw) return '';
  const trimmed = String(raw).trim().replace(/\/+$/, '');
  try {
    const parsed = new URL(trimmed);
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return trimmed.replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
  }
}

const rawSupabaseUrl =
  (typeof import.meta !== 'undefined' && import.meta.env && (import.meta.env.VITE_SUPABASE_URL || import.meta.env.SUPABASE_URL)) ||
  (typeof process !== 'undefined' && process.env && (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL)) ||
  '';

export const supabaseUrl = normalizeSupabaseUrl(rawSupabaseUrl);

export const supabaseAnonKey =
  (typeof import.meta !== 'undefined' && import.meta.env && (import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.SUPABASE_ANON_KEY)) ||
  (typeof process !== 'undefined' && process.env && (process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY)) ||
  '';

if ((!supabaseUrl || !supabaseAnonKey) && typeof import.meta !== 'undefined' && import.meta.env?.PROD) {
  console.error('[Supabase] VITE_SUPABASE_URL / SUPABASE_URL ou VITE_SUPABASE_ANON_KEY / SUPABASE_ANON_KEY manque dans l’environnement de production.');
}

// Client Supabase avec configuration résiliente
export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder-anon-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: 'pkce',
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
  const appUrl = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_PUBLIC_APP_URL) ||
    (typeof process !== 'undefined' && (process.env?.VITE_PUBLIC_APP_URL || process.env?.PUBLIC_APP_URL)) ||
    'http://localhost:5173';
  return appUrl.replace(/\/$/, '');
})();
export const authCallbackUrl = `${appOrigin}/auth/callback`;
