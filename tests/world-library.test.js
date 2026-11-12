import test from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory, IDBObjectStore } from 'fake-indexeddb';
import { openWorldLibrary } from '../src/world-library.js';

async function fixture(t) {
  const indexedDB = new IDBFactory();
  const library = await openWorldLibrary({ indexedDB });
  t.after(() => library.close());
  return { indexedDB, library };
}

async function changeDatabase(indexedDB, change) {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('blockhaven-world-library', 1);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(['worlds', 'metadata'], 'readwrite');
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
      change(tx);
    });
  } finally { db.close(); }
}

test('named worlds persist independently across connections and old-tab saves', async (t) => {
  const { indexedDB, library } = await fixture(t);
  assert.deepEqual(await library.list(), []);
  assert.equal(await library.active(), null);
  const original = await library.create('  Original  ', 'opaque original');
  const otherTab = await openWorldLibrary({ indexedDB });
  t.after(() => otherTab.close());
  const imported = await otherTab.create('Imported', 'opaque import');
  assert.notEqual(original.id, imported.id);
  assert.match(original.id, /^[0-9a-f-]{36}$/);
  assert.equal(original.name, 'Original');
  assert.ok(Number.isFinite(original.updatedAt));
  assert.equal(await library.save(original.id, 'changed original'), undefined);
  assert.deepEqual(await library.active(), imported);
  const renamed = await library.rename(original.id, '  Renamed  ');
  assert.equal(renamed.name, 'Renamed');
  assert.equal(renamed.snapshot, 'changed original');
  assert.ok(renamed.updatedAt >= original.updatedAt);
  assert.deepEqual(await library.activate(original.id), renamed);
  library.close();
  const reopened = await openWorldLibrary({ indexedDB });
  t.after(() => reopened.close());
  assert.deepEqual(await reopened.active(), renamed);
  assert.deepEqual(await reopened.get(imported.id), imported);
  assert.deepEqual(new Set((await reopened.list()).map(({ id, name, updatedAt }) =>
    JSON.stringify({ id, name, updatedAt }))), new Set([renamed, imported].map(
    ({ id, name, updatedAt }) => JSON.stringify({ id, name, updatedAt }))));
  assert.ok((await reopened.list()).every((record) => !('snapshot' in record)));
  await assert.rejects(library.list(), { name: 'InvalidStateError' });
});

test('legacy migration is atomic and idempotent even across racing tabs', async (t) => {
  const { indexedDB, library } = await fixture(t);
  const otherTab = await openWorldLibrary({ indexedDB });
  t.after(() => otherTab.close());
  const [first, second] = await Promise.all([
    library.migrateLegacy('original serialized string'),
    otherTab.migrateLegacy('must not replace original'),
  ]);
  assert.deepEqual(first, second);
  assert.equal(first.name, 'My original island');
  assert.equal(first.snapshot, 'original serialized string');
  assert.equal((await library.list()).length, 1);
  const newer = await library.create('New island', 'new');
  assert.deepEqual(await library.migrateLegacy('legacy'), newer);
  assert.equal((await library.list()).length, 2);
});

test('invalid input and missing IDs reject without changing selection or worlds', async (t) => {
  const { library } = await fixture(t);
  for (const name of ['', '  ', 'x'.repeat(61), null, 123]) {
    await assert.rejects(library.create(name, 'snapshot'), TypeError);
  }
  for (const snapshot of ['', null, {}, 123]) {
    await assert.rejects(library.create('Valid', snapshot), TypeError);
    await assert.rejects(library.migrateLegacy(snapshot), TypeError);
  }
  const world = await library.create('x'.repeat(60), ' ');
  for (const operation of [
    () => library.get('missing'),
    () => library.save('missing', 'snapshot'),
    () => library.rename('missing', 'Name'),
    () => library.activate('missing'),
    () => library.get(null),
    () => library.save(world.id, ''),
    () => library.rename(world.id, ' '),
  ]) await assert.rejects(operation());
  assert.deepEqual(await library.active(), world);
  assert.equal((await library.list()).length, 1);
});

test('write failures reject and roll back both the new world and active ID', async (t) => {
  const { library } = await fixture(t);
  const first = await library.create('First', 'original');
  const put = IDBObjectStore.prototype.put;
  const mocked = t.mock.method(IDBObjectStore.prototype, 'put', function (...args) {
    if (this.name === 'metadata') {
      // A failing IndexedDB request aborts all earlier writes in this transaction.
      this.transaction.objectStore('worlds').add(first);
    }
    return put.apply(this, args);
  });
  await assert.rejects(library.create('Failed', 'snapshot'), { name: 'ConstraintError' });
  await assert.rejects(library.activate(first.id), { name: 'ConstraintError' });
  mocked.mock.restore();
  assert.deepEqual(await library.active(), first);
  assert.equal((await library.list()).length, 1);
  const quota = t.mock.method(IDBObjectStore.prototype, 'put', () => {
    throw new DOMException('Storage full', 'QuotaExceededError');
  });
  await assert.rejects(library.create('Full', 'snapshot'), { name: 'QuotaExceededError' });
  await assert.rejects(library.save(first.id, 'changed'), { name: 'QuotaExceededError' });
  await assert.rejects(library.rename(first.id, 'changed'), { name: 'QuotaExceededError' });
  quota.mock.restore();
  assert.deepEqual(await library.get(first.id), first);
  assert.equal((await library.list()).length, 1);
});

test('malformed records and dangling or missing active IDs are never silently discarded', async (t) => {
  const { indexedDB, library } = await fixture(t);
  const world = await library.create('Original', 'snapshot');
  await changeDatabase(indexedDB, (tx) => {
    tx.objectStore('worlds').put({ ...world, snapshot: '' });
  });
  for (const operation of [
    () => library.list(), () => library.get(world.id), () => library.active(),
    () => library.save(world.id, 'replacement'), () => library.rename(world.id, 'Replacement'),
    () => library.activate(world.id), () => library.migrateLegacy('legacy'),
  ]) await assert.rejects(operation());
  await changeDatabase(indexedDB, (tx) => {
    tx.objectStore('worlds').put(world);
    tx.objectStore('metadata').put('missing', 'activeId');
  });
  await assert.rejects(library.active(), /World not found/);
  await assert.rejects(library.migrateLegacy('legacy'), /World not found/);
  await changeDatabase(indexedDB, (tx) => tx.objectStore('metadata').delete('activeId'));
  await assert.rejects(library.active(), /no active world/);
  await assert.rejects(library.create('Replacement', 'snapshot'), /no active world/);
  assert.deepEqual(await library.get(world.id), world);
  await changeDatabase(indexedDB, (tx) => {
    tx.objectStore('worlds').clear();
    tx.objectStore('metadata').put(undefined, 'activeId');
  });
  await assert.rejects(library.active(), /Invalid world ID/);
  await assert.rejects(library.migrateLegacy('legacy'), /Invalid world ID/);
});

test('unavailable storage and malformed database schemas explicitly reject', async () => {
  await assert.rejects(openWorldLibrary({ indexedDB: null }), /unavailable/);
  const indexedDB = new IDBFactory();
  await new Promise((resolve, reject) => {
    const request = indexedDB.open('blockhaven-world-library', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('worlds');
      request.result.createObjectStore('metadata');
    };
    request.onsuccess = () => { request.result.close(); resolve(); };
    request.onerror = () => reject(request.error);
  });
  await assert.rejects(openWorldLibrary({ indexedDB }), /Malformed.*schema/);
});
