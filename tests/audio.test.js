import test from 'node:test';
import assert from 'node:assert/strict';
import { createGameAudio } from '../src/audio.js';

function fakeAudio(t, { safari = false, resumeError, suspendError, closeError } = {}) {
  const instances = [];
  class Param {
    setValueAtTime(value) { this.value = value; }
    linearRampToValueAtTime(value) { this.value = value; }
    exponentialRampToValueAtTime(value) { this.value = value; }
  }
  class Node {
    gain = new Param();
    frequency = new Param();
    connect() { this.connected = true; }
    disconnect() { this.connected = false; }
    start() { this.started = true; }
    stop(time) { this.stoppedAt = time ?? 0; }
  }
  class Context {
    state = 'suspended';
    currentTime = 0;
    destination = {};
    oscillators = [];
    gains = [];
    constructor() { instances.push(this); }
    createGain() { const gain = new Node(); this.gains.push(gain); return gain; }
    createOscillator() { const oscillator = new Node(); this.oscillators.push(oscillator); return oscillator; }
    async resume() {
      if (resumeError) throw resumeError;
      this.state = 'running';
    }
    async suspend() {
      if (suspendError) throw suspendError;
      this.state = 'suspended';
    }
    async close() {
      if (closeError) throw closeError;
      this.state = 'closed';
    }
  }
  for (const name of ['AudioContext', 'webkitAudioContext']) {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value: name === (safari ? 'webkitAudioContext' : 'AudioContext') ? Context : undefined });
    t.after(() => {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    });
  }
  return instances;
}

test('audio is lazy, muted by default, Safari-compatible and gesture-enabled', async t => {
  const instances = fakeAudio(t, { safari: true });
  const audio = createGameAudio();
  audio.play('build');
  audio.step(1, true, true);
  audio.setMuted(false);
  assert.equal(instances.length, 0);
  assert.equal(await audio.enable(), true);
  const context = instances[0];
  assert.equal(context.state, 'running');
  for (const kind of ['mine', 'build', 'door', 'undo', 'friend', 'call']) assert.equal(audio.play(kind), true);
  assert.equal(audio.play('unknown'), false);
  assert.equal(audio.play('toString'), false);
  audio.setMuted(true);
  assert.equal(audio.play('build'), false);
  assert.ok(context.oscillators.every(node => !node.connected && node.stoppedAt === 0));
  assert.equal(context.gains[0].gain.value, 0);
  audio.setMuted(false);
  assert.equal(audio.play('mine'), true);
  await audio.suspend();
  assert.equal(audio.play('mine'), false);
  assert.equal(context.state, 'suspended');
  await audio.enable();
  assert.equal(audio.play('mine'), true);
  await audio.dispose();
  await audio.dispose();
  assert.equal(context.state, 'closed');
  assert.equal(context.gains[0].connected, false);
  assert.equal(await audio.enable(), false);
  assert.equal(audio.play('mine'), false);
});

test('rate and voice limits bound rapid calls and ended voices disconnect', async t => {
  const instances = fakeAudio(t);
  const audio = createGameAudio();
  await audio.enable();
  const context = instances[0];
  for (let i = 0; i < 100; i++) audio.play('build');
  assert.equal(context.oscillators.length, 1);
  for (let i = 0; i < 100; i++) {
    context.currentTime += 0.1;
    audio.play('mine');
  }
  assert.equal(context.oscillators.length, 12);
  context.oscillators[0].onended();
  assert.equal(context.oscillators[0].connected, false);
  context.currentTime += 1;
  assert.equal(audio.play('mine'), true);
  assert.equal(audio.play('friend'), false);
  await audio.dispose();
});

test('walking cadence is independent of frame rate, silent airborne, and never catches up in a burst', async t => {
  const instances = fakeAudio(t);
  async function walk(fps) {
    const audio = createGameAudio();
    await audio.enable();
    const context = instances.at(-1);
    for (let i = 0; i < fps * 5; i++) {
      context.currentTime += 1 / fps;
      audio.step(1 / fps, true, true);
      for (const oscillator of context.oscillators) oscillator.onended?.();
    }
    assert.equal(context.oscillators.length, 11);
    context.currentTime += 1;
    audio.step(1, true, false);
    audio.step(1, false, true);
    audio.step(NaN, true, true);
    assert.equal(context.oscillators.length, 11);
    audio.step(30, true, true);
    assert.equal(context.oscillators.length, 12);
    await audio.dispose();
  }
  await walk(30);
  await walk(60);
  await walk(120);
});

test('creation, resume and close failures are reported without rejected background promises', async t => {
  const errors = [];
  const failure = new Error('device unavailable');
  fakeAudio(t, { resumeError: failure, closeError: failure });
  const audio = createGameAudio({ onError: error => errors.push(error) });
  assert.equal(await audio.enable(), false);
  assert.equal(audio.play('build'), false);
  assert.equal(await audio.dispose(), false);
  assert.deepEqual(errors, [failure, failure]);
  globalThis.AudioContext = class { constructor() { throw failure; } };
  const broken = createGameAudio({ onError: error => errors.push(error) });
  assert.equal(await broken.enable(), false);
  assert.equal(errors.at(-1), failure);
  globalThis.AudioContext = undefined;
  const unsupported = createGameAudio({ onError: error => errors.push(error) });
  assert.equal(await unsupported.enable(), false);
  assert.match(errors.at(-1).message, /not supported/);
});

test('muting or disposal while enable is pending cannot reactivate sound', async t => {
  const instances = fakeAudio(t);
  const audio = createGameAudio();
  const enabling = audio.enable();
  audio.setMuted(true);
  assert.equal(await enabling, false);
  assert.equal(audio.play('build'), false);
  const context = instances[0];
  context.state = 'suspended';
  let resume;
  context.resume = () => new Promise(resolve => { resume = resolve; });
  const pending = audio.enable();
  await audio.dispose();
  resume();
  assert.equal(await pending, false);
  assert.equal(context.gains[0].gain.value, 0);
});

test('suspend rejection is reported and audio is still silenced immediately', async t => {
  const failure = new Error('suspend failed');
  const instances = fakeAudio(t, { suspendError: failure });
  const errors = [];
  const audio = createGameAudio({ onError: error => errors.push(error) });
  await audio.enable();
  audio.play('call');
  assert.equal(await audio.suspend(), false);
  assert.equal(audio.play('build'), false);
  audio.setMuted(false);
  assert.equal(audio.play('build'), false);
  assert.deepEqual(errors, [failure]);
  assert.equal(instances[0].gains[0].gain.value, 0);
  assert.ok(instances[0].oscillators.every(node => !node.connected));
  await audio.dispose();
});
