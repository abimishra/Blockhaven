import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { createLocalId } from '../src/local-id.js';

test('world and rover IDs work on insecure LAN origins without randomUUID', () => {
  const crypto = { getRandomValues: array => webcrypto.getRandomValues(array) };
  const ids = Array.from({ length: 100 }, () => createLocalId(crypto));
  assert.equal(new Set(ids).size, 100);
  for (const id of ids) assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});
