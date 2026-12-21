export const AUTH_SESSION_BACKUP_KEY = 'bb_auth_session_backup_v2';

export function persistAuthSessionBackup(session) {
  if (!session?.access_token || !session?.refresh_token) return false;
  try {
    localStorage.setItem(AUTH_SESSION_BACKUP_KEY, JSON.stringify({
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      expires_at: session.expires_at || null,
      saved_at: Date.now(),
    }));
    localStorage.removeItem('bb_auth_session_backup_v1');
    return true;
  } catch {
    return false;
  }
}

export function clearAuthSessionBackup() {
  try {
    localStorage.removeItem(AUTH_SESSION_BACKUP_KEY);
    // Remove the previous key introduced by the first persistence patch.
    localStorage.removeItem('bb_auth_session_backup_v1');
  } catch { /* storage unavailable */ }
}

export function readAuthSessionBackup() {
  for (const key of [AUTH_SESSION_BACKUP_KEY, 'bb_auth_session_backup_v1']) {
    try {
      const backup = JSON.parse(localStorage.getItem(key) || 'null');
      if (backup?.access_token && backup?.refresh_token) return backup;
    } catch { /* Try the migration source if this record is corrupt. */ }
  }
  return null;
}

export async function restoreAuthSessionBackup(auth) {
  const backup = readAuthSessionBackup();
  if (!backup) return null;
  const { data, error } = await auth.setSession({
    access_token: backup.access_token,
    refresh_token: backup.refresh_token,
  });
  // A network failure is not a missing session. Let the caller retry without
  // deleting the refresh token or presenting a sign-in screen.
  if (error) throw error;
  return data?.session || null;
}
