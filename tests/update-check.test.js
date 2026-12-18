import test from 'node:test';
import assert from 'node:assert/strict';
import { checkForUpdate, UPDATE_MESSAGES } from '../src/update-check.js';

const registration = (overrides = {}) => ({ installing: null, waiting: null, update: async () => {}, ...overrides });

test('a new build that starts installing is reported as downloading', async () => {
  assert.equal(await checkForUpdate(registration({ installing: {} })), 'downloading');
  assert.equal(await checkForUpdate(registration({ waiting: {} })), 'downloading');
});

test('an unchanged build is reported as the latest version', async () => {
  let asked = 0;
  const result = await checkForUpdate(registration({ update: async () => { asked++; } }));
  assert.equal(result, 'latest');
  assert.equal(asked, 1, 'the check really asks the browser to look for a new service worker');
});

test('a failed check never throws and says so kindly', async () => {
  const result = await checkForUpdate(registration({ update: async () => { throw new TypeError('offline'); } }));
  assert.equal(result, 'failed');
  assert.match(UPDATE_MESSAGES.failed, /internet/);
  for (const key of ['downloading', 'latest', 'failed']) assert.ok(UPDATE_MESSAGES[key]);
});
