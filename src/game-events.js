/** A tiny synchronous event bus for real play events (build, swim, ride...). */
export function createGameEvents() {
  const listeners = new Set();
  return {
    on(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    emit(name, detail = {}) {
      for (const listener of [...listeners]) {
        try { listener(name, detail); } catch (error) { console.error('Game event listener failed', error); }
      }
    },
  };
}
