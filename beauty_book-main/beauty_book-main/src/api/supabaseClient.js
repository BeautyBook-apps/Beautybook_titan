import { createClient } from '@supabase/supabase-js';

const rawSupabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const rawSupabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

// Supabase JS attend l'origine du projet (https://xxx.supabase.co).
// On retire un éventuel suffixe /rest/v1 hérité d'une variable serveur.
function normalizeSupabaseUrl(value) {
  const url = String(value || '').trim().replace(/\/+$/, '');
  return url.replace(/\/rest\/v1$/, '');
}

const supabaseUrl = normalizeSupabaseUrl(rawSupabaseUrl);
const supabaseAnonKey = String(rawSupabaseAnonKey || '').trim();

export const isSupabaseConfigured =
  /^https?:\/\//i.test(supabaseUrl) && supabaseAnonKey.length > 0;

if (!isSupabaseConfigured) {
  console.error("[Supabase] VITE_SUPABASE_URL ou VITE_SUPABASE_ANON_KEY manque ou est invalide. L'application démarre en mode dégradé.");
}

// Ne jamais lever d'exception à l'import : sans configuration valide, on utilise
// un client factice pour que l'application s'affiche au lieu d'une page blanche.
export const supabase = createClient(
  isSupabaseConfigured ? supabaseUrl : 'https://placeholder.supabase.co',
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
  return (import.meta.env.VITE_PUBLIC_APP_URL || 'http://localhost:5173').replace(/\/$/, '');
})();
export const authCallbackUrl = `${appOrigin}/auth/callback`;
