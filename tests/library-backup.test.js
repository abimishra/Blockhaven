import test from 'node:test';
import assert from 'node:assert/strict';
import { IDBFactory, IDBObjectStore } from 'fake-indexeddb';
import { openWorldLibrary } from '../src/world-library.js';
import { World, spawn } from '../src/world.js';
import { parseLibraryBackup } from '../src/library-backup.js';

test('all-world backups restore as separate copies, preserving the active world and existing builds', async t => {
  const library = await openWorldLibrary({ indexedDB: new IDBFactory() });
  t.after(() => library.close());
  const world = new World();
  const snapshot = world.serialize(spawn(world));
  const first = await library.create('Island', snapshot);
  const second = await library.create('Other island', snapshot);
  const file = { format: 'blockhaven-library-backup', version: 1, ...await library.backup() };
  const entries = parseLibraryBackup(file);
  assert.equal(entries[0].id, second.id);
  const imported = await library.importMany(entries);
  assert.equal((await library.list()).length, 4);
  assert.equal((await library.get(first.id)).snapshot, snapshot);
  assert.equal((await library.active()).id, imported[0].id);
  assert.ok(imported.every(record => record.id !== first.id && record.id !== second.id));
  const invalid = structuredClone(file); invalid.worlds[1].snapshot = '{}';
  assert.throws(() => parseLibraryBackup(invalid));
  assert.equal((await library.list()).length, 4);
});
test('a failed batch import rolls back every new world and the active selection', async t => {
  const library = await openWorldLibrary({ indexedDB: new IDBFactory() });
  t.after(() => library.close());
  const original = await library.create('Kept', 'opaque snapshot');
  const add = IDBObjectStore.prototype.add;
  let count = 0;
  IDBObjectStore.prototype.add = function (...args) {
    if (++count === 2) throw new Error('Quota exceeded');
    return add.apply(this, args);
  };
  try {
    await assert.rejects(library.importMany([{ name: 'A', snapshot: 'a' }, { name: 'B', snapshot: 'b' }]), /Quota/);
  } finally { IDBObjectStore.prototype.add = add; }
  assert.deepEqual(await library.active(), original);
  assert.equal((await library.list()).length, 1);
});
