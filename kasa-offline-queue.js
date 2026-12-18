/* Offline report queue for Parishkar (zero-dependency IndexedDB).
 * Queues civic report drafts + photo blobs when connectivity drops in
 * low-signal areas, and flushes them in FIFO order once back online.
 */
(function (root) {
  'use strict';

  const DB_NAME = 'kasa-offline-queue';
  const DB_VERSION = 1;
  const STORE = 'reports';

  function openDb() {
    return new Promise((resolve, reject) => {
      if (!root.indexedDB) {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      const req = root.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Failed to open queue DB'));
    });
  }

  function makeId() {
    if (root.crypto && typeof root.crypto.randomUUID === 'function') {
      return root.crypto.randomUUID();
    }
    return 'q-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10);
  }

  function txDone(tx) {
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Queue transaction failed'));
      tx.onabort = () => reject(tx.error || new Error('Queue transaction aborted'));
    });
  }

  async function enqueue(payload) {
    const db = await openDb();
    const record = {
      id: payload && payload.id ? String(payload.id) : makeId(),
      created_at: new Date().toISOString(),
      attempts: 0,
      last_error: null,
      payload: payload || {},
    };
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(record);
    await txDone(tx);
    db.close();
    dispatch('enqueue', { id: record.id });
    return record;
  }

  async function list() {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).getAll();
      req.onsuccess = () => {
        db.close();
        const items = (req.result || []).sort((a, b) =>
          String(a.created_at).localeCompare(String(b.created_at))
        );
        resolve(items);
      };
      req.onerror = () => {
        db.close();
        reject(req.error || new Error('Failed to read queue'));
      };
    });
  }

  async function count() {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).count();
      req.onsuccess = () => {
        db.close();
        resolve(req.result || 0);
      };
      req.onerror = () => {
        db.close();
        reject(req.error || new Error('Failed to count queue'));
      };
    });
  }

  async function remove(id) {
    const db = await openDb();
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(String(id));
    await txDone(tx);
    db.close();
    dispatch('remove', { id: String(id) });
  }

  async function markFailed(record, err) {
    const db = await openDb();
    const updated = Object.assign({}, record, {
      attempts: (record.attempts || 0) + 1,
      last_error: String(err && err.message ? err.message : err).slice(0, 200),
    });
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(updated);
    await txDone(tx);
    db.close();
    return updated;
  }

  let flushing = false;

  async function flush(submitFn) {
    if (flushing || typeof submitFn !== 'function') {
      return { sent: 0, failed: 0, skipped: true };
    }
    if (root.navigator && root.navigator.onLine === false) {
      return { sent: 0, failed: 0, offline: true };
    }
    flushing = true;
    let sent = 0;
    let failed = 0;
    try {
      const items = await list();
      for (const item of items) {
        try {
          await submitFn(item.payload, item);
          await remove(item.id);
          sent += 1;
        } catch (err) {
          await markFailed(item, err);
          failed += 1;
        }
      }
      dispatch('flush', { sent, failed });
      return { sent, failed };
    } finally {
      flushing = false;
    }
  }

  function dispatch(action, detail) {
    if (typeof root.dispatchEvent === 'function' && typeof root.CustomEvent === 'function') {
      root.dispatchEvent(new root.CustomEvent('kasa:offline-queue', {
        detail: Object.assign({ action }, detail),
      }));
    }
  }

  root.KasaOfflineQueue = { enqueue, list, count, remove, flush };
})(typeof globalThis !== 'undefined' ? globalThis : window);
