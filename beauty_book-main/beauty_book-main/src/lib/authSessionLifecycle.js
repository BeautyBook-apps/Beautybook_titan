import {
  clearAuthSessionBackup,
  persistAuthSessionBackup,
  restoreAuthSessionBackup,
} from './authSessionBackup.js';

function isSessionRejected(error) {
  return ['refresh_token_not_found', 'refresh_token_already_used', 'session_not_found',
    'session_expired', 'user_not_found', 'user_banned', 'bad_jwt', 'invalid_jwt'].includes(error?.code)
    || ([400, 401, 403].includes(error?.status) && error?.name === 'AuthApiError');
}

// Keep auth lifecycle independent of React so startup, resume, token rotation
// and logout races can be exercised with the same code used in production.
export function createAuthSessionLifecycle({
  auth, onSession, onUnavailable, clearPersistedSession = async () => {},
  backup = { save: persistAuthSessionBackup, clear: clearAuthSessionBackup, restore: restoreAuthSessionBackup },
  schedule = setTimeout, cancel = clearTimeout,
}) {
  let disposed = false;
  let loggingOut = false;
  let revision = 0;
  let pending = null;
  let timer = null;
  let retryDelay = 1000;
  let logoutPromise = null;

  const clearTimer = () => { if (timer !== null) cancel(timer); timer = null; };
  const apply = session => {
    if (disposed || loggingOut) return;
    if (session) backup.save(session);
    retryDelay = 1000;
    clearTimer();
    onSession(session);
  };
  const retryLater = (delay) => {
    clearTimer();
    timer = schedule(() => { timer = null; void reconcile(); }, delay);
  };

  function reconcile() {
    if (disposed || loggingOut) return Promise.resolve();
    if (pending) return pending;
    clearTimer();
    const requestRevision = revision;
    const current = () => !disposed && !loggingOut && requestRevision === revision;
    pending = (async () => {
      try {
        // Always read Supabase's latest rotating token first; a backup is
        // only a migration/recovery source, never the active source of truth.
        const { data, error } = await auth.getSession();
        if (!current()) return;
        if (error) throw error;
        const session = data?.session || await backup.restore(auth);
        if (current()) apply(session);
      } catch (error) {
        if (!current()) return;
        if (isSessionRejected(error)) {
          backup.clear();
          apply(null);
        } else {
          onUnavailable(error);
          retryLater(retryDelay);
          retryDelay = Math.min(retryDelay * 2, 30000);
        }
      } finally {
        // Do not cache a resolved promise: future resumes must re-read auth.
        pending = null;
      }
    })();
    return pending;
  }

  const { data: { subscription } } = auth.onAuthStateChange((event, session) => {
    if (disposed || loggingOut) return;
    if (session) {
      ++revision; // Invalidate any older startup/recovery result.
      apply(session);
    } else {
      // Run outside Supabase's auth notification. A null INITIAL_SESSION can
      // arrive while the browser is resuming or the network is unavailable.
      // When our own recovery triggers SIGNED_OUT, let that request classify
      // its error; restarting here would loop on a revoked refresh token.
      if (pending) return;
      if (event === 'SIGNED_OUT') ++revision;
      retryLater(0);
    }
  });

  return {
    resume: reconcile,
    signOut() {
      if (logoutPromise) return logoutPromise;
      loggingOut = true;
      ++revision;
      clearTimer();
      backup.clear();
      onSession(null);
      logoutPromise = (async () => {
        // Finish a recovery already in flight before clearing it. It must
        // never sign the user back in after a deliberate logout.
        await pending;
        try { await auth.signOut({ scope: 'local' }); }
        catch { /* Local logout must also work without a network. */ }
        finally {
          await clearPersistedSession();
          backup.clear();
          loggingOut = false;
          logoutPromise = null;
        }
      })();
      return logoutPromise;
    },
    dispose() {
      disposed = true;
      ++revision;
      clearTimer();
      subscription.unsubscribe();
    },
  };
}
