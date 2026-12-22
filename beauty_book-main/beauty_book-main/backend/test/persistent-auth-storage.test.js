import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { createPersistentAuthStorage, AuthPersistenceError } from '../../src/lib/persistentAuthStorage.js';

function store() {
  const entries = new Map();
  return { entries, getItem: key => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value), removeItem: key => entries.delete(key) };
}
const unavailable = () => { throw new Error('Storage unavailable'); };

test('session survives a new app instance when localStorage is full', async () => {
  const durable = store(), local = store();
  local.setItem = unavailable;
  const before = createPersistentAuthStorage({ durable, local });
  await before.setItem('auth', 'persisted-session');
  const after = createPersistentAuthStorage({ durable, local });
  assert.equal(await after.getItem('auth'), 'persisted-session');
});

test('legacy SDK session is migrated without forcing a new login', async () => {
  const durable = store(), local = store();
  local.setItem('sb-existing-auth-token', 'existing-session');
  const storage = createPersistentAuthStorage({ durable, local });
  assert.equal(await storage.getItem('sb-existing-auth-token'), 'existing-session');
  assert.equal(local.getItem('sb-existing-auth-token'), null);
  local.getItem = unavailable;
  assert.equal(await createPersistentAuthStorage({ durable, local }).getItem('sb-existing-auth-token'), 'existing-session');
});

test('latest rotated token wins when a previously unavailable store recovers', async () => {
  const durable = store(), local = store();
  const storage = createPersistentAuthStorage({ durable, local, now: () => 100 });
  await storage.setItem('auth', 'old');
  const write = durable.setItem;
  durable.setItem = unavailable;
  await storage.setItem('auth', 'new');
  durable.setItem = write;
  assert.equal(await createPersistentAuthStorage({ durable, local }).getItem('auth'), 'new');
});

test('manual logout cannot resurrect an older session left in a read-only store', async () => {
  const durable = store(), local = store();
  const storage = createPersistentAuthStorage({ durable, local, now: () => 100 });
  await storage.setItem('auth', 'old');
  local.setItem = unavailable;
  await storage.removeItem('auth');
  assert.equal(await createPersistentAuthStorage({ durable, local }).getItem('auth'), null);
});

test('total storage failure is reported rather than silently accepting a memory-only login', async () => {
  const blocked = { getItem: unavailable, setItem: unavailable, removeItem: unavailable };
  const storage = createPersistentAuthStorage({ durable: blocked, local: blocked });
  await assert.rejects(storage.setItem('auth', 'value'), AuthPersistenceError);
  await assert.rejects(storage.getItem('auth'), AuthPersistenceError);
});

test('queued save and logout commit in order even if a browser write is slow', async () => {
  const durable = store(), local = store();
  const storage = createPersistentAuthStorage({ durable, local });
  await Promise.all([storage.setItem('auth', 'token'), storage.removeItem('auth')]);
  assert.equal(await createPersistentAuthStorage({ durable, local }).getItem('auth'), null);
});

test('real Supabase password login survives restart with localStorage writes disabled', async () => {
  const durable = store(), local = store();
  local.setItem = unavailable;
  const make = () => createClient('https://fixture.supabase.co', 'test-public-key', {
    auth: { storage: createPersistentAuthStorage({ durable, local }), storageKey: 'fixture-session', persistSession: true, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: async url => {
      assert.match(String(url), /grant_type=password/);
      return Response.json({ access_token: 'fixture-access', refresh_token: 'fixture-refresh', expires_in: 3600,
        token_type: 'bearer', user: { id: 'fixture-user', email: 'fixture@example.invalid' } });
    } },
  });
  const first = make();
  const result = await first.auth.signInWithPassword({ email: 'fixture@example.invalid', password: 'fixture-password' });
  assert.equal(result.error, null);
  first.auth.stopAutoRefresh();
  const restarted = make();
  const restored = await restarted.auth.getSession();
  assert.equal(restored.error, null);
  assert.equal(restored.data.session.user.id, 'fixture-user');
  restarted.auth.stopAutoRefresh();
});
