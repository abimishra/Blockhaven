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
};

/**
 * Original short synth sounds, initially muted. Only gesture-driven enable()
 * opens/resumes audio. enable(), suspend() and dispose() resolve success booleans;
 * failures go to onError (or the console), never rejected background promises.
 * After suspend(), call enable() on the next play gesture.
 */
export function createGameAudio({ onError } = {}) {
  let context, master, muted = true, paused = true, disposed = false, stride = 0, revision = 0;
  const voices = new Set();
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
  function silence() {
    stride = 0;
    lastPlayed.clear();
    if (master) master.gain.setValueAtTime(0, context.currentTime);
    for (const voice of [...voices]) {
      voice.oscillator.stop();
      voice.cleanup();
    }
  }
  function play(kind) {
    const notes = Object.hasOwn(sounds, kind) ? sounds[kind] : null;
    if (disposed || muted || paused || !notes || context?.state !== 'running') return false;
    const now = context.currentTime;
    const interval = kind === 'call' || kind === 'friend' ? 0.7 : kind === 'step' ? 0.2 : 0.065;
    if (now - (lastPlayed.get(kind) ?? -Infinity) < interval || voices.size + notes.length > 12) return false;
    lastPlayed.set(kind, now);
    for (const [from, to, delay, duration, volume, type] of notes) {
      let oscillator, envelope, voice;
      try {
        oscillator = context.createOscillator();
        envelope = context.createGain();
        const start = now + delay, end = start + duration;
        oscillator.type = type;
        oscillator.frequency.setValueAtTime(from, start);
        oscillator.frequency.exponentialRampToValueAtTime(to, end);
        envelope.gain.setValueAtTime(0, start);
        envelope.gain.linearRampToValueAtTime(volume, start + 0.012);
        envelope.gain.exponentialRampToValueAtTime(0.0001, end);
        oscillator.connect(envelope);
        envelope.connect(master);
        voice = {
          oscillator,
          cleanup() {
            oscillator.onended = null;
            oscillator.disconnect();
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
        else { oscillator?.disconnect(); envelope?.disconnect(); }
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
    play,
    step(dt, moving, grounded) {
      if (disposed || muted || paused || !moving || !grounded || context?.state !== 'running') { stride = 0; return; }
      if (!Number.isFinite(dt) || dt <= 0) return;
      stride += Math.min(dt, 0.5);
      if (stride + 1e-9 >= 0.42) {
        stride = Math.max(0, stride - 0.42) % 0.42;
        play('step');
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
