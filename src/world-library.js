import { createLocalId } from './local-id.js';

const DATABASE = 'blockhaven-world-library';
const STORES = ['worlds', 'metadata'];
const ACTIVE = 'activeId';

function validName(name) {
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 60) {
    throw new TypeError('World name must contain 1–60 characters.');
  }
  return name.trim();
}

function validSnapshot(snapshot) {
  if (typeof snapshot !== 'string' || !snapshot.length) {
    throw new TypeError('World snapshot must be a nonempty string.');
  }
  return snapshot;
}

function validId(id) {
  if (typeof id !== 'string' || !id.length) throw new TypeError('Invalid world ID.');
  return id;
}

function validRecord(record, id) {
  if (!record) throw new Error(`World not found: ${id}`);
  validId(record.id);
  if (id !== undefined && record.id !== id) throw new Error('World ID mismatch.');
  if (validName(record.name) !== record.name) throw new Error('Malformed world name.');
  validSnapshot(record.snapshot);
  if (!Number.isFinite(record.updatedAt) || record.updatedAt < 0) {
    throw new Error('Malformed world timestamp.');
  }
  return record;
}

/**
 * Persistent, opaque world snapshots. All mutations resolve only after commit;
 * errors (including blocked opens, quota failures, and corrupt state) propagate.
 * The caller owns snapshot validation and any legacy localStorage cleanup.
 */
export async function openWorldLibrary({ indexedDB = globalThis.indexedDB } = {}) {
  if (!indexedDB) throw new Error('IndexedDB is unavailable.');
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    let abandoned = false;
    request.onupgradeneeded = (event) => {
      if (event.oldVersion === 0) {
        request.result.createObjectStore('worlds', { keyPath: 'id' });
        request.result.createObjectStore('metadata');
      }
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      abandoned = true;
      reject(new Error('World library upgrade is blocked by another tab.'));
    };
    request.onsuccess = () => {
      if (abandoned) request.result.close();
      else resolve(request.result);
    };
  });
  try {
    const tx = db.transaction(STORES, 'readonly');
    if (tx.objectStore('worlds').keyPath !== 'id' ||
        tx.objectStore('worlds').autoIncrement ||
        tx.objectStore('metadata').keyPath !== null ||
        tx.objectStore('metadata').autoIncrement) {
      throw new Error('Malformed world library schema.');
    }
  } catch (error) {
    db.close();
    throw error;
  }
  db.onversionchange = () => db.close();

  function transact(mode, operation) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORES, mode);
      let result;
      let failure;
      const fail = (error) => {
        failure = error;
        tx.abort();
      };
      const read = (request, next) => {
        request.onerror = () => { failure = request.error; };
        request.onsuccess = () => {
          try { next(request.result); } catch (error) { fail(error); }
        };
      };
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(failure || tx.error || new Error('World transaction aborted.'));
      try {
        operation({
          worlds: tx.objectStore('worlds'),
          metadata: tx.objectStore('metadata'),
          read,
          done: (value) => { result = value; },
        });
      } catch (error) { fail(error); }
    });
  }

  function readActive(context, next) {
    const { worlds, metadata, read } = context;
    read(metadata.openCursor(ACTIVE), (cursor) => {
      if (!cursor) {
        read(worlds.count(), (count) => {
          if (count) throw new Error('World library has no active world.');
          next(null);
        });
      } else {
        const id = cursor.value;
        validId(id);
        read(worlds.get(id), (record) => next(validRecord(record, id)));
      }
    });
  }

  function insert(context, name, snapshot) {
    const record = { id: createLocalId(), name, snapshot, updatedAt: Date.now() };
    context.worlds.add(record);
    context.metadata.put(record.id, ACTIVE);
    context.done(record);
  }

  return {
    async list() {
      return transact('readonly', (context) => {
        readActive(context, () => {
          context.read(context.worlds.getAll(), (records) => {
            context.done(records.map((record) => {
              const { id, name, updatedAt } = validRecord(record);
              return { id, name, updatedAt };
            }));
          });
        });
      });
    },
    async get(id) {
      validId(id);
      return transact('readonly', ({ worlds, read, done }) => {
        read(worlds.get(id), (record) => done(validRecord(record, id)));
      });
    },
    async create(name, snapshot) {
      name = validName(name);
      validSnapshot(snapshot);
      return transact('readwrite', (context) => {
        readActive(context, () => insert(context, name, snapshot));
      });
    },
    async backup() {
      return transact('readonly', context => {
        readActive(context, active => {
          context.read(context.worlds.getAll(), records => {
            records.forEach(record => validRecord(record));
            context.done({ activeId: active?.id ?? null, worlds: records });
          });
        });
      });
    },
    async importMany(entries) {
      if (!Array.isArray(entries) || !entries.length || entries.length > 1000) throw new Error('A backup must contain 1–1000 worlds.');
      const records = entries.map(entry => ({
        id: createLocalId(), name: validName(entry.name), snapshot: validSnapshot(entry.snapshot), updatedAt: Date.now(),
      }));
      return transact('readwrite', context => {
        readActive(context, () => {
          records.forEach(record => context.worlds.add(record));
          context.metadata.put(records[0].id, ACTIVE);
          context.done(records);
        });
      });
    },
    async save(id, snapshot) {
      validId(id);
      validSnapshot(snapshot);
      return transact('readwrite', ({ worlds, read }) => {
        read(worlds.get(id), (record) => {
          validRecord(record, id);
          worlds.put({ ...record, snapshot, updatedAt: Date.now() });
        });
      });
    },
    async activate(id) {
      validId(id);
      return transact('readwrite', ({ worlds, metadata, read, done }) => {
        read(worlds.get(id), (record) => {
          validRecord(record, id);
          metadata.put(id, ACTIVE);
          done(record);
        });
      });
    },
    async rename(id, name) {
      validId(id);
      name = validName(name);
      return transact('readwrite', ({ worlds, read, done }) => {
        read(worlds.get(id), (record) => {
          validRecord(record, id);
          const renamed = { ...record, name, updatedAt: Date.now() };
          worlds.put(renamed);
          done(renamed);
        });
      });
    },
    async active() {
      return transact('readonly', (context) => readActive(context, context.done));
    },
    // Returns the existing active world on subsequent calls, never overwriting it.
    async migrateLegacy(snapshot) {
      validSnapshot(snapshot);
      return transact('readwrite', (context) => {
        readActive(context, (record) => {
          if (record) context.done(record);
          else insert(context, 'My original island', snapshot);
        });
      });
    },
    close() { db.close(); },
  };
}
