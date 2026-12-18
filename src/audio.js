const sounds = {
  mine: [[160, 90, 0, 0.11, 0.055, 'triangle']],
  build: [[260, 170, 0, 0.12, 0.05, 'sine']],
  door: [[220, 330, 0, 0.17, 0.035, 'triangle']],
  undo: [[440, 290, 0, 0.18, 0.035, 'sine']],
  friend: [[440, 550, 0, 0.16, 0.035, 'sine'], [660, 660, 0.13, 0.2, 0.025, 'sine']],
  call: [[520, 740, 0, 0.20, 0.03, 'sine'], [620, 480, 0.17, 0.22, 0.025, 'sine']],
  step: [[95, 55, 0, 0.075, 0.035, 'triangle']],
  blast: [[110, 45, 0, 0.25, 0.04, 'triangle'], [240, 90, 0.03, 0.2, 0.025, 'sine']],
  cheer: [[523, 523, 0, 0.12, 0.03, 'sine'], [659, 659, 0.1, 0.12, 0.03, 'sine'], [784, 988, 0.2, 0.25, 0.03, 'sine']],
  jump: [[130, 195, 0, 0.09, 0.028, 'sine']],
  land: [[92, 46, 0, 0.11, 0.048, 'triangle']],
  splash: [[190, 110, 0, 0.16, 0.03, 'sine']],
  craft: [[330, 440, 0, 0.14, 0.038, 'triangle'], [523.25, 659.25, 0.08, 0.22, 0.03, 'sine']],
  pickup: [[523.25, 659.25, 0, 0.11, 0.028, 'sine']],
  shutter: [[1900, 1500, 0, 0.03, 0.012, 'sine']],
  fly: [[180, 240, 0, 0.12, 0.022, 'sine']],
};

const MATERIAL_FOLEY = {
  grass: { filter: 1450, q: 0.9, noiseDur: 0.085, noiseGain: 0.13, bodyFrom: 115, bodyTo: 65, bodyGain: 0.04 },
  stone: { filter: 920, q: 1.8, noiseDur: 0.07, noiseGain: 0.15, bodyFrom: 190, bodyTo: 95, bodyGain: 0.065 },
  wood: { filter: 680, q: 2.2, noiseDur: 0.065, noiseGain: 0.11, bodyFrom: 165, bodyTo: 105, bodyGain: 0.085 },
  sand: { filter: 2200, q: 0.7, noiseDur: 0.11, noiseGain: 0.14, bodyFrom: 90, bodyTo: 55, bodyGain: 0.025 },
  snow: { filter: 2600, q: 0.65, noiseDur: 0.1, noiseGain: 0.12, bodyFrom: 105, bodyTo: 68, bodyGain: 0.02 },
  water: { filter: 1150, q: 1.3, noiseDur: 0.18, noiseGain: 0.16, bodyFrom: 240, bodyTo: 120, bodyGain: 0.035 },
  crystal: { filter: 2800, q: 2.6, noiseDur: 0.09, noiseGain: 0.08, bodyFrom: 740, bodyTo: 880, bodyGain: 0.045 },
};

const MUSIC_PHRASES = [
  [[261.63, 329.63, 392.0], [293.66, 392.0, 493.88], [220.0, 329.63, 392.0], [174.61, 261.63, 329.63]],
  [[196.0, 293.66, 392.0], [220.0, 329.63, 440.0], [174.61, 261.63, 392.0], [261.63, 329.63, 493.88]],
  [[329.63, 392.0, 523.25], [293.66, 392.0, 493.88], [261.63, 329.63, 440.0], [196.0, 293.66, 392.0]],
];

/**
 * Natural acoustic Web Audio soundscape & Foley, initially muted. Only gesture-driven
 * enable() opens/resumes audio. enable(), suspend() and dispose() resolve success
 * booleans; failures go to onError (or the console), never rejected background promises.
 * After suspend(), call enable() on the next play gesture.
 */
export function createGameAudio({ onError } = {}) {
  let context, master, noiseBuffer, rainNodes = null, windNodes = null, waterCooldown = 2, muted = true, paused = true, disposed = false, stride = 0, revision = 0;
  let musicEnabled = true, musicCooldown = 3.5, phraseIndex = 0, chordIndex = 0, natureCooldown = 6;
  const voices = new Set();
  const musicVoices = new Set();
  const lastPlayed = new Map();
  function report(error) {
    if (!onError) console.error('Game audio failed', error);
    else {
      try { onError(error); }
      catch (callbackError) { console.error('Game audio error handler failed', callbackError); }
    }
  }
  async function operation(action) {
    try { await action(); return true; }
    catch (error) { report(error); return false; }
  }
  function hasRichWebAudio() {
    return Boolean(context && typeof context.createBiquadFilter === 'function' && typeof context.createBuffer === 'function' && typeof context.createBufferSource === 'function');
  }
  function ensureNoiseBuffer() {
    if (noiseBuffer || !hasRichWebAudio()) return noiseBuffer;
    const rate = context.sampleRate || 44100;
    const length = Math.floor(rate * 1.2);
    const buffer = context.createBuffer(1, length, rate);
    const data = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.12) * 1.6));
    }
    noiseBuffer = buffer;
    return buffer;
  }
  function triggerNoiseFoley({ filter = 1200, q = 1, duration = 0.09, gain = 0.12, filterType = 'bandpass', delay = 0, attack = 0.015 }) {
    if (!hasRichWebAudio()) return;
    try {
      const buffer = ensureNoiseBuffer();
      if (!buffer) return;
      const now = context.currentTime + delay;
      const source = context.createBufferSource();
      source.buffer = buffer;
      const biquad = context.createBiquadFilter();
      biquad.type = filterType;
      const jitter = 0.9 + Math.random() * 0.2;
      biquad.frequency.setValueAtTime(filter * jitter, now);
      biquad.Q.setValueAtTime(q, now);
      const env = context.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(gain, now + Math.min(attack, duration * 0.4));
      env.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      source.connect(biquad);
      biquad.connect(env);
      env.connect(master);
      const offset = Math.random() * Math.max(0, buffer.duration - duration - 0.05);
      source.onended = () => { source.disconnect(); biquad.disconnect(); env.disconnect(); };
      source.start(now, offset, duration + 0.02);
    } catch { /* ignore */ }
  }
  function playPianoNote(freq, delay, duration, volume) {
    if (!hasRichWebAudio() || disposed || muted || paused || !musicEnabled || context?.state !== 'running') return;
    try {
      const now = context.currentTime + delay;
      const osc = context.createOscillator();
      const overtone = context.createOscillator();
      const filter = context.createBiquadFilter();
      const env = context.createGain();
      osc.type = 'triangle';
      overtone.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      overtone.frequency.setValueAtTime(freq * 2, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(1800, freq * 3.4), now);
      filter.frequency.exponentialRampToValueAtTime(Math.max(260, freq * 1.3), now + duration);
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(volume, now + 0.045);
      env.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      const overGain = context.createGain();
      overGain.gain.setValueAtTime(0.22, now);
      osc.connect(filter);
      overtone.connect(overGain);
      overGain.connect(filter);
      filter.connect(env);
      env.connect(master);
      const voice = {
        stop() { try { osc.stop(); overtone.stop(); } catch {} },
        cleanup() {
          osc.onended = null;
          osc.disconnect(); overtone.disconnect(); overGain.disconnect(); filter.disconnect(); env.disconnect();
          musicVoices.delete(voice);
        },
      };
      osc.onended = voice.cleanup;
      osc.start(now); overtone.start(now);
      osc.stop(now + duration + 0.05); overtone.stop(now + duration + 0.05);
      musicVoices.add(voice);
    } catch { /* ignore */ }
  }
  function stopWind() {
    if (!windNodes) return;
    try { windNodes.source.stop(); } catch {}
    windNodes.source.disconnect();
    windNodes.filter.disconnect();
    windNodes.gain.disconnect();
    windNodes = null;
  }
  function stopRain() {
    if (!rainNodes) return;
    try { rainNodes.source.stop(); } catch {}
    rainNodes.source.disconnect();
    rainNodes.filter.disconnect();
    rainNodes.gain.disconnect();
    rainNodes = null;
  }
  function silence() {
    stride = 0;
    lastPlayed.clear();
    stopRain();
    stopWind();
    if (master) master.gain.setValueAtTime(0, context.currentTime);
    for (const voice of [...voices]) {
      voice.oscillator.stop();
      voice.cleanup();
    }
    for (const voice of [...musicVoices]) {
      voice.stop();
      voice.cleanup();
    }
  }
  function play(kind, material = 'grass') {
    const notes = Object.hasOwn(sounds, kind) ? sounds[kind] : null;
    if (disposed || muted || paused || !notes || context?.state !== 'running') return false;
    const now = context.currentTime;
    const interval = kind === 'call' || kind === 'friend' ? 0.7 : kind === 'step' ? 0.2 : 0.065;
    if (now - (lastPlayed.get(kind) ?? -Infinity) < interval || voices.size + notes.length > 12) return false;
    lastPlayed.set(kind, now);

    const rich = hasRichWebAudio();
    const foley = MATERIAL_FOLEY[material] || MATERIAL_FOLEY.grass;
    if (rich) {
      if (kind === 'step') {
        triggerNoiseFoley({ filter: foley.filter, q: foley.q, duration: foley.noiseDur, gain: foley.noiseGain });
      } else if (kind === 'mine') {
        triggerNoiseFoley({ filter: foley.filter * 0.9, q: foley.q + 0.4, duration: foley.noiseDur * 1.35, gain: foley.noiseGain * 1.35 });
        triggerNoiseFoley({ filter: foley.filter * 1.6, q: 1.2, duration: 0.055, gain: foley.noiseGain * 0.65, delay: 0.03 });
      } else if (kind === 'build') {
        triggerNoiseFoley({ filter: foley.filter * 0.75, q: 1.5, duration: 0.065, gain: foley.noiseGain * 1.1 });
      } else if (kind === 'jump') {
        triggerNoiseFoley({ filter: 950, q: 0.6, duration: 0.11, gain: 0.075, filterType: 'lowpass' });
      } else if (kind === 'land') {
        triggerNoiseFoley({ filter: foley.filter * 0.7, q: 0.8, duration: 0.13, gain: foley.noiseGain * 1.35, filterType: 'lowpass' });
      } else if (kind === 'splash') {
        triggerNoiseFoley({ filter: 1200, q: 0.9, duration: 0.22, gain: 0.16 });
        triggerNoiseFoley({ filter: 2100, q: 1.4, duration: 0.16, gain: 0.09, delay: 0.05 });
      } else if (kind === 'door') {
        triggerNoiseFoley({ filter: 620, q: 2.5, duration: 0.14, gain: 0.09 });
      } else if (kind === 'blast') {
        triggerNoiseFoley({ filter: 260, q: 0.6, duration: 0.42, gain: 0.24, filterType: 'lowpass' });
      } else if (kind === 'craft') {
        triggerNoiseFoley({ filter: 1400, q: 1.8, duration: 0.07, gain: 0.1 });
      } else if (kind === 'shutter') {
        triggerNoiseFoley({ filter: 3400, q: 1.3, duration: 0.03, gain: 0.13 });
        triggerNoiseFoley({ filter: 2300, q: 1.6, duration: 0.045, gain: 0.1, delay: 0.09 });
      }
    }

    const jitter = rich ? (0.94 + Math.random() * 0.12) : 1;
    for (const [from, to, delay, duration, volume, type] of notes) {
      let oscillator, envelope, filterNode, voice;
      try {
        oscillator = context.createOscillator();
        envelope = context.createGain();
        const start = now + delay, end = start + duration;
        oscillator.type = type;
        const f0 = (rich && (kind === 'step' || kind === 'mine' || kind === 'build')) ? foley.bodyFrom * jitter : from * jitter;
        const f1 = (rich && (kind === 'step' || kind === 'mine' || kind === 'build')) ? foley.bodyTo * jitter : to * jitter;
        const vol = (rich && kind === 'step') ? foley.bodyGain : volume;
        oscillator.frequency.setValueAtTime(f0, start);
        oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, f1), end);
        envelope.gain.setValueAtTime(0, start);
        envelope.gain.linearRampToValueAtTime(vol, start + 0.012);
        envelope.gain.exponentialRampToValueAtTime(0.0001, end);
        if (rich) {
          filterNode = context.createBiquadFilter();
          filterNode.type = 'lowpass';
          filterNode.frequency.setValueAtTime(kind === 'craft' || kind === 'pickup' || kind === 'cheer' || material === 'crystal' ? 2400 : 1100, start);
          oscillator.connect(filterNode);
          filterNode.connect(envelope);
        } else {
          oscillator.connect(envelope);
        }
        envelope.connect(master);
        voice = {
          oscillator,
          cleanup() {
            oscillator.onended = null;
            oscillator.disconnect();
            filterNode?.disconnect();
            envelope.disconnect();
            voices.delete(voice);
          },
        };
        oscillator.onended = voice.cleanup;
        oscillator.start(start);
        oscillator.stop(end);
        voices.add(voice);
      } catch (error) {
        if (voice) voice.cleanup();
        else { oscillator?.disconnect(); filterNode?.disconnect(); envelope?.disconnect(); }
        report(error);
        return false;
      }
    }
    return true;
  }
  return {
    async enable() {
      if (disposed) return false;
      const request = ++revision;
      const success = await operation(async () => {
        if (!context) {
          const AudioContext = globalThis.AudioContext || globalThis.webkitAudioContext;
          if (!AudioContext) throw new Error('Web Audio is not supported on this device.');
          context = new AudioContext();
        }
        if (!master) {
          const gain = context.createGain();
          try {
            gain.gain.setValueAtTime(0, context.currentTime);
            gain.connect(context.destination);
            master = gain;
          } catch (error) {
            gain.disconnect();
            throw error;
          }
        }
        if (context.state !== 'running') await context.resume();
        if (disposed || request !== revision) return;
        if (context.state !== 'running') throw new Error('Audio could not resume. Try enabling sound again.');
      });
      if (!success || disposed || request !== revision) return false;
      muted = false;
      paused = false;
      master.gain.setValueAtTime(0.65, context.currentTime);
      return true;
    },
    setMuted(value) {
      if (disposed) return;
      revision++;
      muted = Boolean(value);
      if (muted) silence();
      else if (master && !paused) master.gain.setValueAtTime(0.65, context.currentTime);
    },
    setMusicEnabled(value) {
      musicEnabled = Boolean(value);
      if (!musicEnabled) {
        for (const voice of [...musicVoices]) { voice.stop(); voice.cleanup(); }
      }
    },
    play,
    step(dt, moving, grounded, material = 'grass') {
      if (disposed || muted || paused || !moving || !grounded || context?.state !== 'running') { stride = 0; return; }
      if (!Number.isFinite(dt) || dt <= 0) return;
      stride += Math.min(dt, 0.5);
      if (stride + 1e-9 >= 0.42) {
        stride = Math.max(0, stride - 0.42) % 0.42;
        play('step', material);
      }
    },
    setRainAmbience(intensity) {
      if (disposed || muted || paused || !hasRichWebAudio() || context?.state !== 'running') { stopRain(); return; }
      const level = Math.max(0, Math.min(1, Number(intensity) || 0));
      if (level < 0.03) { stopRain(); return; }
      try {
        if (!rainNodes) {
          const buffer = ensureNoiseBuffer();
          if (!buffer) return;
          const source = context.createBufferSource();
          source.buffer = buffer;
          source.loop = true;
          const filter = context.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(760, context.currentTime);
          const gain = context.createGain();
          gain.gain.setValueAtTime(0.0001, context.currentTime);
          source.connect(filter);
          filter.connect(gain);
          gain.connect(master);
          source.start();
          rainNodes = { source, filter, gain };
        }
        rainNodes.gain.gain.setValueAtTime(level * 0.085, context.currentTime);
      } catch { stopRain(); }
    },
    /** A soft, breathing breeze: level 0..1 swells and ebbs smoothly (0 stops it). */
    setWindAmbience(level) {
      const strength = Math.max(0, Math.min(1, Number(level) || 0));
      if (disposed || muted || paused || !hasRichWebAudio() || context?.state !== 'running' || strength < 0.02) { stopWind(); return; }
      try {
        if (!windNodes) {
          const buffer = ensureNoiseBuffer();
          if (!buffer) return;
          const source = context.createBufferSource();
          source.buffer = buffer;
          source.loop = true;
          const filter = context.createBiquadFilter();
          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(420, context.currentTime);
          filter.Q.setValueAtTime(0.45, context.currentTime);
          const gain = context.createGain();
          gain.gain.setValueAtTime(0.0001, context.currentTime);
          source.connect(filter);
          filter.connect(gain);
          gain.connect(master);
          source.start();
          windNodes = { source, filter, gain };
        }
        windNodes.filter.frequency.setTargetAtTime(300 + strength * 380, context.currentTime, 0.7);
        windNodes.gain.gain.setTargetAtTime(strength * 0.05, context.currentTime, 0.8);
      } catch { stopWind(); }
    },
    /** Gentle lapping and little bubbles while the player stands near water. */
    updateWaterAmbience(dt, near = false) {
      if (disposed || muted || paused || !near || !hasRichWebAudio() || context?.state !== 'running') return;
      if (!Number.isFinite(dt) || dt <= 0) return;
      waterCooldown -= Math.min(dt, 0.5);
      if (waterCooldown > 0) return;
      triggerNoiseFoley({ filter: 520, q: 0.7, duration: 0.95, gain: 0.05, filterType: 'lowpass', attack: 0.3 });
      triggerNoiseFoley({ filter: 1350, q: 1.2, duration: 0.26, gain: 0.028, delay: 0.32, attack: 0.05 });
      waterCooldown = 2.4 + Math.random() * 2.2;
    },
    updateNatureAmbience(dt, { phase = 'day', underground = false, raining = false } = {}) {
      if (disposed || muted || paused || (raining && !underground) || !hasRichWebAudio() || context?.state !== 'running') return;
      if (!Number.isFinite(dt) || dt <= 0) return;
      natureCooldown -= Math.min(dt, 0.5);
      if (natureCooldown > 0) return;
      try {
        const now = context.currentTime;
        if (underground) {
          // A cave drip: a bright droplet that falls in pitch, then a faint lower echo.
          const pitch = 1150 + Math.random() * 700;
          for (let i = 0; i < 2; i++) {
            const osc = context.createOscillator(), env = context.createGain();
            const start = now + i * 0.14, level = i ? 0.006 : 0.02, tone = pitch * (i ? 0.82 : 1);
            osc.type = 'sine';
            osc.frequency.setValueAtTime(tone * 1.5, start);
            osc.frequency.exponentialRampToValueAtTime(tone, start + 0.05);
            env.gain.setValueAtTime(0.0001, start);
            env.gain.linearRampToValueAtTime(level, start + 0.005);
            env.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);
            osc.connect(env); env.connect(master);
            osc.onended = () => { osc.disconnect(); env.disconnect(); };
            osc.start(start); osc.stop(start + 0.24);
          }
          natureCooldown = 2.5 + Math.random() * 6;
          return;
        }
        if (phase === 'night') {
          // Gentle distant evening cricket chirp (two brief warm pulses)
          for (let i = 0; i < 2; i++) {
            const osc = context.createOscillator(), env = context.createGain(), filter = context.createBiquadFilter();
            const start = now + i * 0.14;
            osc.type = 'sine';
            osc.frequency.setValueAtTime(3450 + Math.random() * 180, start);
            filter.type = 'bandpass'; filter.frequency.setValueAtTime(3500, start); filter.Q.setValueAtTime(4, start);
            env.gain.setValueAtTime(0.0001, start);
            env.gain.linearRampToValueAtTime(0.007, start + 0.02);
            env.gain.exponentialRampToValueAtTime(0.0001, start + 0.09);
            osc.connect(filter); filter.connect(env); env.connect(master);
            osc.onended = () => { osc.disconnect(); filter.disconnect(); env.disconnect(); };
            osc.start(start); osc.stop(start + 0.1);
          }
          natureCooldown = 5 + Math.random() * 7;
        } else {
          // Soft distant woodland birdsong two-note glissando
          const base = 1750 + Math.random() * 650;
          for (let i = 0; i < 2; i++) {
            const osc = context.createOscillator(), env = context.createGain();
            const start = now + i * 0.15;
            osc.type = 'sine';
            osc.frequency.setValueAtTime(base * (i ? 1.18 : 1), start);
            osc.frequency.exponentialRampToValueAtTime(base * (i ? 1.38 : 1.24), start + 0.11);
            env.gain.setValueAtTime(0.0001, start);
            env.gain.linearRampToValueAtTime(0.011, start + 0.025);
            env.gain.exponentialRampToValueAtTime(0.0001, start + 0.13);
            osc.connect(env); env.connect(master);
            osc.onended = () => { osc.disconnect(); env.disconnect(); };
            osc.start(start); osc.stop(start + 0.14);
          }
          natureCooldown = 8 + Math.random() * 10;
        }
      } catch { /* ignore */ }
    },
    updateMusic(dt, { phase = 'day', underground = false } = {}) {
      if (disposed || muted || paused || !musicEnabled || !hasRichWebAudio() || context?.state !== 'running') return;
      if (!Number.isFinite(dt) || dt <= 0) return;
      musicCooldown -= Math.min(dt, 0.5);
      if (musicCooldown > 0) return;
      const phrase = MUSIC_PHRASES[phraseIndex % MUSIC_PHRASES.length];
      const chord = phrase[chordIndex % phrase.length];
      const transpose = underground ? 0.75 : phase === 'night' ? 0.8909 : 1;
      chord.forEach((hz, idx) => {
        playPianoNote(hz * transpose, idx * 0.24, 3.8 + idx * 0.45, 0.036 - idx * 0.004);
      });
      if (Math.random() < 0.65) {
        const melody = chord[chord.length - 1] * 2 * transpose;
        playPianoNote(melody, 1.35 + Math.random() * 0.6, 3.2, 0.024);
      }
      chordIndex++;
      if (chordIndex >= phrase.length) {
        chordIndex = 0;
        phraseIndex = (phraseIndex + 1) % MUSIC_PHRASES.length;
        musicCooldown = 9 + Math.random() * 7;
      } else {
        musicCooldown = 4.2 + Math.random() * 2.2;
      }
    },
    suspend() {
      revision++;
      paused = true;
      silence();
      return operation(async () => {
        if (context && context.state !== 'closed' && context.state !== 'suspended') await context.suspend();
      });
    },
    dispose() {
      if (disposed) return Promise.resolve(true);
      disposed = true;
      paused = true;
      revision++;
      silence();
      master?.disconnect();
      return operation(async () => {
        if (context && context.state !== 'closed') await context.close();
      });
    },
  };
}
