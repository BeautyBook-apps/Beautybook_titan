// Session storage must never fall back silently to process memory: a browser
// closing would then look exactly like a logout. IndexedDB has a separate
// quota from localStorage (which also contains the app's temporary photos).
export function createIndexedDbAuthStore(indexedDB = globalThis.indexedDB) {
  let opening;
  const open = () => {
    if (!opening) opening = new Promise((resolve, reject) => {
      if (!indexedDB) return reject(new Error('IndexedDB unavailable'));
      const request = indexedDB.open('beautybook-auth', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('sessions');
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('Session storage blocked'));
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => { db.close(); opening = null; };
        resolve(db);
      };
    }).catch(error => { opening = null; throw error; });
    return opening;
  };
  const transaction = async (mode, action) => {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('sessions', mode);
      const request = action(tx.objectStore('sessions'));
      // Resolve writes only after the transaction commits, before login ends.
      tx.oncomplete = () => resolve(request.result ?? null);
      tx.onabort = tx.onerror = () => reject(tx.error || new Error('Session storage unavailable'));
    });
  };
  return {
    getItem: key => transaction('readonly', store => store.get(key)),
    setItem: (key, value) => transaction('readwrite', store => store.put(value, key)),
  };
}

export class AuthPersistenceError extends Error {
  constructor() {
    super('Le navigateur ne permet pas de conserver votre connexion. Autorisez le stockage du site puis réessayez.');
    this.name = 'AuthPersistenceError';
  }
}

export function createPersistentAuthStorage({
  durable = createIndexedDbAuthStore(),
  local = {
    getItem: key => globalThis.localStorage.getItem(key),
    setItem: (key, value) => globalThis.localStorage.setItem(key, value),
    removeItem: key => globalThis.localStorage.removeItem(key),
  },
  now = Date.now,
} = {}) {
  const stores = [durable, local];
  const recordKey = key => `${key}:bb-persisted-v1`;
  let queue = Promise.resolve();
  const serialize = action => {
    const result = queue.then(action);
    queue = result.catch(() => {});
    return result;
  };
  const read = async key => {
    const values = await Promise.allSettled(stores.map(async store => store.getItem(recordKey(key))));
    const records = values.flatMap(value => {
      if (value.status !== 'fulfilled' || value.value === null) return [];
      try {
        const record = JSON.parse(value.value);
        return record?.version === 1 && Number.isFinite(record.updatedAt)
          && (record.value === null || typeof record.value === 'string') ? [record] : [];
      } catch { return []; }
    });
    return { record: records.sort((a, b) => b.updatedAt - a.updatedAt)[0], readable: values.some(v => v.status === 'fulfilled') };
  };
  const write = async (key, value, previous) => {
    const record = JSON.stringify({ version: 1, value, updatedAt: Math.max(now(), (previous?.updatedAt || 0) + 1) });
    const writes = await Promise.allSettled(stores.map(async store => store.setItem(recordKey(key), record)));
    if (!writes.some(v => v.status === 'fulfilled')) throw new AuthPersistenceError();
    // Keep the SDK's former key out of future migrations. The tombstone in
    // both stores prevents an older copy from resurrecting a logged-out user.
    try { local.removeItem(key); } catch { /* read-only localStorage */ }
  };
  return {
    getItem: key => serialize(async () => {
      const { record, readable } = await read(key);
      if (record) return record.value;
      let legacy;
      try { legacy = await local.getItem(key); }
      catch { if (!readable) throw new AuthPersistenceError(); }
      if (legacy != null) {
        await write(key, legacy);
        return legacy;
      }
      return null;
    }),
    setItem: (key, value) => serialize(async () => {
      const { record } = await read(key);
      await write(key, value, record);
    }),
    removeItem: key => serialize(async () => {
      const { record } = await read(key);
      await write(key, null, record);
    }),
  };
}
