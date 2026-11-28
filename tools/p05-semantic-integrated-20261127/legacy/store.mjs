import { assertEpisode, assertContinuation, exportEpisode } from './core.mjs';

export const DATABASE = 'outageatlas-evidence-manual-m004';
export const DATABASE_VERSION = 1;
const storageError = () => new Error('Local storage could not commit this change. Keep this page open, export the current episode, and check browser storage permissions or free space.');

export function createRepository(db) {
  function read(store, key, all = false) {
    return new Promise((resolve,reject) => {
      let tx, request;
      try { tx = db.transaction(store,'readonly'); request = all ? tx.objectStore(store).getAll() : tx.objectStore(store).get(key); }
      catch { reject(storageError()); return; }
      tx.oncomplete = () => { try { resolve(request.result); } catch { reject(storageError()); } };
      tx.onabort = tx.onerror = () => reject(storageError());
    });
  }
  return {
    async list() { const rows = await read('episodes',null,true); return rows.map(assertEpisode).sort((a,b) => b.updatedAt.localeCompare(a.updatedAt)); },
    async get(id) { const ep = await read('episodes',id); return ep ? assertEpisode(ep) : null; },
    async selected() { return (await read('settings','selected'))?.value ?? null; },
    save(episode, expected = null) {
      // Snapshot both caller-owned objects before any async boundary. Validate,
      // commit and return the same immutable-by-ownership transaction input.
      const next = structuredClone(episode); const prior = structuredClone(expected);
      assertEpisode(next);
      // Refuse a new state that would no longer fit the portable JSON contract.
      exportEpisode(next);
      if (prior) assertContinuation(prior,next);
      return new Promise((resolve,reject) => {
        let tx; let reason = null;
        try {
          tx = db.transaction(['episodes','settings'],'readwrite');
          const store = tx.objectStore('episodes');
          const request = store.get(next.id);
          request.onsuccess = () => {
            try {
              if (JSON.stringify(request.result ?? null) !== JSON.stringify(prior)) {
                reason = new Error('This episode changed in another tab. Export your current copy, then reopen the saved episode before editing.'); tx.abort(); return;
              }
              store.put(next); tx.objectStore('settings').put({ key:'selected', value:next.id });
            } catch { reason = storageError(); tx.abort(); }
          };
        } catch { reject(storageError()); return; }
        tx.oncomplete = () => resolve(structuredClone(next));
        tx.onabort = tx.onerror = () => reject(reason ?? storageError());
      });
    },
    select(id) {
      return new Promise((resolve,reject) => {
        let tx;
        try { tx = db.transaction(['episodes','settings'],'readwrite'); const r = tx.objectStore('episodes').get(id); r.onsuccess = () => { try { if (!r.result) { tx.abort(); return; } tx.objectStore('settings').put({ key:'selected',value:id }); } catch { tx.abort(); } }; }
        catch { reject(storageError()); return; }
        tx.oncomplete = () => resolve(); tx.onabort = tx.onerror = () => reject(storageError());
      });
    },
    close() { db.close(); }
  };
}

export function openStore(factory = globalThis.indexedDB) {
  if (!factory) return Promise.reject(new Error('IndexedDB is unavailable. Allow local browser storage and reload. No observations have been saved.'));
  return new Promise((resolve,reject) => {
    let request; let abandoned = false;
    try { request = factory.open(DATABASE,DATABASE_VERSION); } catch { reject(storageError()); return; }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('episodes')) db.createObjectStore('episodes',{ keyPath:'id' });
      if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings',{ keyPath:'key' });
    };
    request.onblocked = () => { abandoned = true; reject(new Error('Storage upgrade is blocked by another product tab. Close that tab and reload.')); };
    request.onerror = () => reject(storageError());
    request.onsuccess = () => { if (abandoned) { request.result.close(); return; } request.result.onversionchange = () => request.result.close(); resolve(createRepository(request.result)); };
  });
}
