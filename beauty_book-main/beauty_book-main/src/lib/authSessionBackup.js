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

export async function restoreAuthSessionBackup(auth) {
  let backup;
  try {
    // Keep the first backup key as a migration source for users who were
    // already signed in before the stronger persistence patch was deployed.
    backup = JSON.parse(
      localStorage.getItem(AUTH_SESSION_BACKUP_KEY) ||
      localStorage.getItem('bb_auth_session_backup_v1') ||
      'null'
    );
  } catch {
    return null;
  }
  if (!backup?.access_token || !backup?.refresh_token) return null;
  try {
    const { data, error } = await auth.setSession({
      access_token: backup.access_token,
      refresh_token: backup.refresh_token,
    });
    if (error || !data?.session) return null;
    persistAuthSessionBackup(data.session);
    return data.session;
  } catch {
    return null;
  }
}
