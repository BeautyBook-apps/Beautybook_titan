import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { createAuthSessionLifecycle } from '../../src/lib/authSessionLifecycle.js';
import { AUTH_SESSION_BACKUP_KEY, readAuthSessionBackup, restoreAuthSessionBackup, persistAuthSessionBackup, clearAuthSessionBackup } from '../../src/lib/authSessionBackup.js';

const session = token => ({ user: { id: 'fixture-user' }, access_token: `access-${token}`, refresh_token: token });
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
const flush = () => new Promise(resolve => setImmediate(resolve));
function fixture() {
  let handler;
  const timers = new Map(), states = [], errors = [], saved = [];
  let nextTimer = 0, backupSession = null;
  const auth = {
    onAuthStateChange(fn) { handler = fn; return { data: { subscription: { unsubscribe() { handler = () => {}; } } } }; },
    getSession: async () => ({ data: { session: null }, error: null }),
    signOut: async () => { handler('SIGNED_OUT', null); return { error: null }; },
  };
  const backup = {
    save: s => { backupSession = s; saved.push(s); },
    clear: () => { backupSession = null; },
    restore: async () => backupSession,
  };
  const lifecycle = createAuthSessionLifecycle({ auth, backup, onSession: s => states.push(s), onUnavailable: () => errors.push(true),
    schedule: fn => { timers.set(++nextTimer, fn); return nextTimer; }, cancel: id => timers.delete(id) });
  return { lifecycle, auth, backup, states, errors, saved,
    emit: (event, s) => handler(event, s),
    async tick() { const queued = [...timers.values()]; timers.clear(); queued.forEach(fn => fn()); await flush(); },
  };
}

test('a late empty startup result cannot erase a successful sign-in', async () => {
  const f = fixture(), waiting = deferred();
  f.auth.getSession = () => waiting.promise;
  const boot = f.lifecycle.resume();
  f.emit('SIGNED_IN', session('new'));
  waiting.resolve({ data: { session: null }, error: null });
  await boot;
  assert.deepEqual(f.states, [session('new')]);
  f.lifecycle.dispose();
});

test('every resume re-reads auth, including after an initial guest visit and token rotation', async () => {
  const f = fixture();
  await f.lifecycle.resume();
  f.emit('SIGNED_IN', session('first'));
  f.auth.getSession = async () => ({ data: { session: session('rotated') }, error: null });
  await f.lifecycle.resume();
  assert.deepEqual(f.states.at(-1), session('rotated'));
  assert.deepEqual(f.saved.at(-1), session('rotated'));
  f.lifecycle.dispose();
});

test('a null initial event waits for recovery instead of exposing a guest state', async () => {
  const f = fixture(), waiting = deferred();
  f.backup.restore = () => waiting.promise;
  f.emit('INITIAL_SESSION', null);
  await f.tick();
  assert.deepEqual(f.states, []);
  waiting.resolve(session('restored'));
  await flush();
  assert.deepEqual(f.states, [session('restored')]);
  f.lifecycle.dispose();
});

test('offline startup retries when the connection returns without reporting a logout', async () => {
  const f = fixture();
  f.backup.save(session('saved'));
  f.backup.restore = async () => { throw new TypeError('Failed to fetch'); };
  await f.lifecycle.resume();
  assert.deepEqual(f.states, []);
  assert.equal(f.errors.length, 1);
  f.backup.restore = async () => session('renewed');
  await f.lifecycle.resume();
  assert.deepEqual(f.states, [session('renewed')]);
  f.lifecycle.dispose();
});

test('a temporary background refresh failure keeps the current account and retries', async () => {
  const f = fixture();
  f.emit('SIGNED_IN', session('active'));
  f.auth.getSession = async () => ({ data: { session: null }, error: { status: 503 } });
  await f.lifecycle.resume();
  assert.deepEqual(f.states, [session('active')]);
  f.auth.getSession = async () => ({ data: { session: session('refreshed') } });
  await f.tick();
  assert.deepEqual(f.states.at(-1), session('refreshed'));
  f.lifecycle.dispose();
});

test('manual logout wins over recovery already in flight and uses local scope', async () => {
  const f = fixture(), waiting = deferred();
  let scope;
  f.backup.restore = () => waiting.promise;
  f.auth.signOut = async options => { scope = options.scope; f.emit('SIGNED_OUT', null); };
  const recovery = f.lifecycle.resume();
  await flush();
  const logout = f.lifecycle.signOut();
  f.emit('SIGNED_IN', session('too-late'));
  waiting.resolve(session('too-late'));
  await Promise.all([recovery, logout]);
  assert.deepEqual(f.states, [null]);
  assert.deepEqual(f.saved, []);
  assert.equal(scope, 'local');
  f.lifecycle.dispose();
});

test('server-revoked credentials are not repeatedly replayed from the backup', async () => {
  const f = fixture();
  let cleared = false;
  f.backup.restore = async () => {
    f.emit('SIGNED_OUT', null);
    throw { code: 'refresh_token_not_found', status: 400 };
  };
  f.backup.clear = () => { cleared = true; };
  await f.lifecycle.resume();
  assert.equal(cleared, true);
  assert.deepEqual(f.states, [null]);
  assert.deepEqual(f.errors, []);
  await f.tick();
  assert.deepEqual(f.states, [null], 'rejected tokens must not start a sign-out/recovery loop');
  f.lifecycle.dispose();
});

test('concurrent resume events share one recovery instead of rotating the same token twice', async () => {
  const f = fixture(), waiting = deferred();
  let restores = 0;
  f.backup.restore = () => { ++restores; return waiting.promise; };
  const first = f.lifecycle.resume(), second = f.lifecycle.resume();
  await flush();
  assert.equal(restores, 1);
  waiting.resolve(session('once'));
  await Promise.all([first, second]);
  assert.deepEqual(f.states, [session('once')]);
  f.lifecycle.dispose();
});

test('manual logout clears persisted credentials even when the server is unreachable', async () => {
  let cleared = false;
  const lifecycle = createAuthSessionLifecycle({
    auth: {
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signOut: async () => { throw new TypeError('offline'); },
    },
    onSession: value => assert.equal(value, null), onUnavailable: () => assert.fail(),
    backup: { clear() {}, save() {}, restore() {} },
    clearPersistedSession: async () => { cleared = true; },
  });
  await lifecycle.signOut();
  assert.equal(cleared, true);
  lifecycle.dispose();
});

test('unmount ignores pending results and unregisters the auth listener', async () => {
  const f = fixture(), waiting = deferred();
  f.auth.getSession = () => waiting.promise;
  const boot = f.lifecycle.resume();
  f.lifecycle.dispose();
  waiting.resolve({ data: { session: session('late') } });
  await boot;
  f.emit('SIGNED_IN', session('another'));
  assert.deepEqual(f.states, []);
});

test('legacy backup migrates, network errors remain retryable and logout clears both versions', async t => {
  const records = new Map();
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => { if (previous) Object.defineProperty(globalThis, 'localStorage', previous); else delete globalThis.localStorage; });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => records.get(key) ?? null,
    setItem: (key, value) => records.set(key, value), removeItem: key => records.delete(key),
  } });
  records.set('bb_auth_session_backup_v1', JSON.stringify(session('legacy')));
  records.set(AUTH_SESSION_BACKUP_KEY, '{broken');
  assert.equal(readAuthSessionBackup().refresh_token, 'legacy');
  await assert.rejects(restoreAuthSessionBackup({ setSession: async () => ({ error: new TypeError('offline') }) }), /offline/);
  assert.equal(readAuthSessionBackup().refresh_token, 'legacy');
  persistAuthSessionBackup(session('rotated'));
  assert.equal(records.has('bb_auth_session_backup_v1'), false);
  assert.equal(readAuthSessionBackup().refresh_token, 'rotated');
  clearAuthSessionBackup();
  assert.equal(records.size, 0);
});

test('real Supabase SDK restores after restart and renews an expired token in persistent storage', async () => {
  const key = 'fixture-auth-session', records = new Map();
  const storage = { getItem: k => records.get(k) ?? null, setItem: (k, v) => records.set(k, v), removeItem: k => records.delete(k) };
  records.set(key, JSON.stringify({ ...session('previous'), expires_at: 1 }));
  let refreshes = 0;
  const options = { auth: { storage, storageKey: key, persistSession: true, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: async (url, init) => {
      assert.match(String(url), /\/token\?grant_type=refresh_token/);
      assert.equal(JSON.parse(init.body).refresh_token, 'previous');
      ++refreshes;
      return Response.json({ ...session('renewed'), expires_in: 3600, token_type: 'bearer' });
    } } };
  const client = createClient('https://fixture.supabase.co', 'fixture-public-key', options);
  const first = await client.auth.getSession();
  assert.equal(first.error, null);
  assert.equal(first.data.session.refresh_token, 'renewed');
  client.auth.stopAutoRefresh();
  const restarted = createClient('https://fixture.supabase.co', 'fixture-public-key', options);
  const second = await restarted.auth.getSession();
  assert.equal(second.data.session.user.id, 'fixture-user');
  assert.equal(second.data.session.refresh_token, 'renewed');
  assert.equal(refreshes, 1);
  restarted.auth.stopAutoRefresh();
});
