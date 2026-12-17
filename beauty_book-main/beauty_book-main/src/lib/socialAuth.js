export const OAUTH_INTENT_KEY = 'bb_oauth_intent';
export const OAUTH_INTENT_TTL = 30 * 60 * 1000;

function mirrorOAuthIntent(storage, value) {
  try { storage?.setItem(OAUTH_INTENT_KEY, value); } catch { /* storage can be unavailable in private mode */ }
  try {
    if (typeof window !== 'undefined' && window.localStorage && window.localStorage !== storage) {
      window.localStorage.setItem(OAUTH_INTENT_KEY, value);
    }
  } catch { /* ignore storage restrictions */ }
}

export function clearStoredOAuthIntent(storage) {
  try { storage?.removeItem(OAUTH_INTENT_KEY); } catch { /* ignore storage restrictions */ }
  try {
    if (typeof window !== 'undefined' && window.localStorage && window.localStorage !== storage) {
      window.localStorage.removeItem(OAUTH_INTENT_KEY);
    }
  } catch { /* ignore storage restrictions */ }
}

export function readOAuthIntent(storage, now = Date.now()) {
  try {
    const intent = JSON.parse(storage.getItem(OAUTH_INTENT_KEY) || 'null');
    if (!intent || !['google','apple'].includes(intent.provider) || !['login','signup'].includes(intent.mode) ||
      !Number.isFinite(intent.createdAt) || now < intent.createdAt || now - intent.createdAt > OAUTH_INTENT_TTL) return null;
    return intent;
  } catch { return null; }
}

export async function getSocialProviders(client, fetchImpl = fetch) {
  try {
    const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(6000) : undefined;
    const response = await fetchImpl(client.supabaseUrl + '/auth/v1/settings', {
      headers: { apikey: client.supabaseKey }, ...(signal ? { signal } : {}),
    });
    if (response.ok) {
      const settings = await response.json();
      return { 
        google: settings.external?.google ?? true, 
        apple: settings.external?.apple ?? false 
      };
    }
  } catch {
    // Fallback if settings endpoint fails
  }
  return { google: true, apple: false };
}

export async function startSocialAuth(client, provider, { mode = 'login', origin, callbackUrl, storage, redirect, fetchImpl } = {}) {
  if (!['google','apple'].includes(provider)) throw new Error('Connexion non prise en charge.');
  
  // Force HTTP pour localhost — Google OAuth autorise explicitement http://localhost
  let safeOrigin = origin || (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173');
  if (safeOrigin.includes('localhost:') || safeOrigin.includes('127.0.0.1:')) {
    safeOrigin = safeOrigin.replace(/^https:/i, 'http:');
  }
  const callback = callbackUrl ? new URL(callbackUrl) : new URL('/auth/callback', safeOrigin);
  if (storage) {
    mirrorOAuthIntent(storage, JSON.stringify({ provider, mode, createdAt: Date.now() }));
  }

  const { data, error } = await client.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: callback.href,
      // SocialAuthButtons performs the browser navigation with the returned URL.
      // Avoid letting Supabase start a second navigation at the same time.
      skipBrowserRedirect: true,
      ...(provider === 'google' ? { queryParams: { prompt: 'select_account' } } : {}),
      // Apple only exposes the user's name on the first consent when these
      // scopes are requested. The callback still collects the name when Apple
      // does not return it (for example on a later sign-in).
      ...(provider === 'apple' ? { scopes: 'name email' } : {}),
    }
  });

  if (error) {
    if (storage) storage.removeItem(OAUTH_INTENT_KEY);
    throw new Error('Impossible de démarrer la connexion. Réessayez.');
  }

  if (data?.url) {
    if (redirect) {
      await redirect(data.url);
    } else {
      window.location.assign(data.url);
    }
  }
}

