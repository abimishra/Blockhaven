import test from 'node:test';
import assert from 'node:assert/strict';
import { createGameAudio } from '../src/audio.js';

function richAudio(t) {
  const contexts = [];
  class Param {
    setValueAtTime(value) { this.value = value; }
    linearRampToValueAtTime(value) { this.value = value; }
    exponentialRampToValueAtTime(value) { this.value = value; }
    setTargetAtTime(value) { this.target = value; }
  }
  class Node {
    gain = new Param();
    frequency = new Param();
    Q = new Param();
    connect() {}
    disconnect() {}
    start() { this.started = true; }
    stop() { this.stopped = true; }
  }
  class Context {
    state = 'suspended';
    currentTime = 0;
    sampleRate = 8000;
    destination = {};
    gains = []; oscillators = []; sources = []; filters = [];
    constructor() { contexts.push(this); }
    createGain() { const node = new Node(); this.gains.push(node); return node; }
    createOscillator() { const node = new Node(); this.oscillators.push(node); return node; }
    createBiquadFilter() { const node = new Node(); this.filters.push(node); return node; }
    createBufferSource() { const node = new Node(); this.sources.push(node); return node; }
    createBuffer(channels, length) { return { duration: length / 8000, getChannelData: () => new Float32Array(length) }; }
    async resume() { this.state = 'running'; }
    async suspend() { this.state = 'suspended'; }
    async close() { this.state = 'closed'; }
  }
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  Object.defineProperty(globalThis, 'AudioContext', { configurable: true, writable: true, value: Context });
  t.after(() => { if (saved) Object.defineProperty(globalThis, 'AudioContext', saved); else delete globalThis.AudioContext; });
  return contexts;
}

const run = (audio, seconds, call) => { for (let t = 0; t < seconds; t += 0.5) call(0.5); };

test('a soft wind bed swells with the level and stops when silent, muted or underground', async t => {
  const contexts = richAudio(t);
  const audio = createGameAudio();
  audio.setWindAmbience(0.6);
  assert.equal(contexts.length, 0, 'nothing plays before the first tap');
  await audio.enable();
  const context = contexts[0];
  audio.setWindAmbience(0.6);
  assert.equal(context.sources.length, 1);
  assert.equal(context.sources[0].loop, true);
  assert.equal(context.sources[0].started, true);
  const gain = context.gains.at(-1).gain;
  assert.ok(Math.abs(gain.target - 0.03) < 1e-9, 'level scales the loudness gently');
  audio.setWindAmbience(1);
  assert.equal(context.sources.length, 1, 'the same loop keeps going');
  assert.ok(gain.target <= 0.05 + 1e-9);
  audio.setWindAmbience(0);
  assert.equal(context.sources[0].stopped, true);
  audio.setWindAmbience(0.5);
  assert.equal(context.sources.length, 2, 'it can start again');
  audio.setMuted(true);
  assert.equal(context.sources[1].stopped, true);
  audio.setWindAmbience(0.5);
  assert.equal(context.sources.length, 2, 'muted audio stays quiet');
  await audio.dispose();
});

test('water laps only when the player is near it, with a pause between ripples', async t => {
  const contexts = richAudio(t);
  const audio = createGameAudio();
  await audio.enable();
  const context = contexts[0];
  run(audio, 10, dt => audio.updateWaterAmbience(dt, false));
  assert.equal(context.sources.length, 0);
  run(audio, 2.5, dt => audio.updateWaterAmbience(dt, true));
  const first = context.sources.length;
  assert.ok(first >= 2, 'a lap and a bubble');
  audio.updateWaterAmbience(0.5, true);
  assert.equal(context.sources.length, first, 'not again immediately');
  run(audio, 7, dt => audio.updateWaterAmbience(dt, true));
  assert.ok(context.sources.length > first, 'it keeps lapping');
  await audio.dispose();
});

test('caves drip, even in rain, while the surface stays quiet in the rain', async t => {
  const contexts = richAudio(t);
  const audio = createGameAudio();
  await audio.enable();
  const context = contexts[0];
  run(audio, 6.5, dt => audio.updateNatureAmbience(dt, { phase: 'day', underground: true }));
  assert.equal(context.oscillators.length, 2, 'a droplet and its echo');
  assert.ok(context.oscillators.every(node => node.started));
  const before = context.oscillators.length;
  run(audio, 9, dt => audio.updateNatureAmbience(dt, { phase: 'day', underground: true, raining: true }));
  assert.ok(context.oscillators.length > before, 'more drips later');
  const count = context.oscillators.length;
  run(audio, 30, dt => audio.updateNatureAmbience(dt, { phase: 'day', underground: false, raining: true }));
  assert.equal(context.oscillators.length, count, 'the surface is silent while it rains');
  await audio.dispose();
});

test('birds and crickets still sing on the surface', async t => {
  const contexts = richAudio(t);
  const audio = createGameAudio();
  await audio.enable();
  const context = contexts[0];
  run(audio, 6.5, dt => audio.updateNatureAmbience(dt, { phase: 'day' }));
  assert.equal(context.oscillators.length, 2);
  run(audio, 20, dt => audio.updateNatureAmbience(dt, { phase: 'night' }));
  assert.ok(context.oscillators.length >= 4);
  await audio.dispose();
});
