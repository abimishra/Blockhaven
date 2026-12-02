import { LESSONS, CHEERS, createTutorialEngine, loadTutorialProgress, saveTutorialProgress, stepView, placeBubble } from './tutorial.js';

// An original, cheerful round sprout guide drawn from simple shapes.
const GUIDE_SVG = `<svg viewBox="0 0 120 120" aria-hidden="true">
  <path d="M60 30 C52 12 34 10 30 14 C36 26 46 32 60 32Z" fill="#7bbf63"/><path d="M60 30 C68 10 88 8 92 12 C86 26 74 32 60 32Z" fill="#94d47a"/>
  <circle cx="60" cy="70" r="42" fill="#ffd56b" stroke="#f0a94a" stroke-width="4"/>
  <ellipse cx="45" cy="64" rx="8" ry="10" fill="#2f3b45"/><ellipse cx="75" cy="64" rx="8" ry="10" fill="#2f3b45"/>
  <circle cx="48" cy="60" r="3" fill="#fff"/><circle cx="78" cy="60" r="3" fill="#fff"/>
  <circle cx="34" cy="80" r="7" fill="#f59a8f" opacity=".7"/><circle cx="86" cy="80" r="7" fill="#f59a8f" opacity=".7"/>
  <path d="M44 84 Q60 100 76 84" fill="#c8524a" stroke="#8f3a35" stroke-width="3" stroke-linecap="round"/>
</svg>`;
const CONFETTI = ['#f4c95d', '#ee7f9c', '#7bbf63', '#65c7d0', '#b69ce0', '#ef9646'];

/**
 * The on-screen guide: one big speech bubble, an animated arrow on the real
 * control, cheers with confetti, optional read-aloud, Skip and Hear again.
 * It never blocks play; only its own buttons take taps.
 */
export function createTutorialUI({ storage, isTouch, onCheer = () => {}, onFinish = () => {} }) {
  const progress = loadTutorialProgress(storage);
  const engine = createTutorialEngine();
  const synth = typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined' ? speechSynthesis : null;
  let paused = true, cheering = null, firstTime = false, targetElement = null, lastText = '';

  const guide = document.createElement('section');
  guide.id = 'guide'; guide.hidden = true; guide.setAttribute('aria-live', 'polite');
  guide.innerHTML = `<div class="guide-face">${GUIDE_SVG}</div><div class="guide-bubble"><p class="guide-text"></p><div class="guide-dots" aria-hidden="true"></div>
    <div class="guide-actions"><button type="button" data-guide="hear">Hear again</button><button type="button" data-guide="voice"></button><button type="button" data-guide="skip">Skip</button></div></div>`;
  const arrow = document.createElement('div');
  arrow.id = 'guide-arrow'; arrow.hidden = true; arrow.setAttribute('aria-hidden', 'true');
  arrow.innerHTML = '<svg viewBox="0 0 60 70"><path d="M30 66 L6 36 H20 V4 H40 V36 H54Z" fill="#ffd56b" stroke="#c8524a" stroke-width="4" stroke-linejoin="round"/></svg>';
  const sparkles = document.createElement('div');
  sparkles.id = 'guide-confetti'; sparkles.setAttribute('aria-hidden', 'true');
  document.body.append(guide, arrow, sparkles);
  const text = guide.querySelector('.guide-text'), dots = guide.querySelector('.guide-dots');
  const voiceButton = guide.querySelector('[data-guide="voice"]');

  function save() { saveTutorialProgress(storage, progress); }
  function cancelSpeech() { try { synth?.cancel(); } catch { /* speech is optional */ } }
  function speak(words) {
    lastText = words;
    if (!synth || !progress.voice || paused) return;
    try {
      synth.cancel();
      const utterance = new SpeechSynthesisUtterance(words);
      utterance.rate = 0.9; utterance.pitch = 1.15; utterance.lang = 'en-US';
      synth.speak(utterance);
    } catch { /* text stays on screen when speech is unavailable */ }
  }
  function renderVoice() {
    voiceButton.textContent = synth ? progress.voice ? 'Voice: on' : 'Voice: off' : 'Voice: not available';
    voiceButton.disabled = !synth;
    voiceButton.setAttribute('aria-pressed', String(Boolean(synth && progress.voice)));
  }
  function setTarget(id) {
    targetElement?.classList.remove('guide-target');
    targetElement = id ? document.getElementById(id) : null;
    targetElement?.classList.add('guide-target');
  }
  function render(speakNow = true) {
    const now = engine.current();
    document.body.classList.toggle('tutorial-on', Boolean(now && !paused));
    if (!now || paused) { guide.hidden = true; arrow.hidden = true; setTarget(null); return; }
    guide.hidden = false;
    if (cheering) return;
    const view = stepView(now.step, isTouch());
    text.textContent = view.text;
    guide.classList.remove('cheer');
    dots.replaceChildren(...now.lesson.steps.map((_, i) => {
      const dot = document.createElement('i');
      if (i < now.index) dot.className = 'done'; else if (i === now.index) dot.className = 'now';
      return dot;
    }));
    setTarget(view.target);
    if (speakNow) speak(view.text);
    refresh();
  }
  function burst() {
    sparkles.replaceChildren(...Array.from({ length: 28 }, (_, i) => {
      const bit = document.createElement('i');
      bit.style.setProperty('--x', `${Math.cos(i * 2.4) * (90 + (i % 5) * 30)}px`);
      bit.style.setProperty('--y', `${Math.sin(i * 2.4) * (70 + (i % 4) * 25) - 60}px`);
      bit.style.background = CONFETTI[i % CONFETTI.length];
      bit.style.animationDelay = `${(i % 6) * 0.03}s`;
      return bit;
    }));
    clearTimeout(burst.timer);
    burst.timer = setTimeout(() => sparkles.replaceChildren(), 1600);
  }
  function cheer(lessonId, finished) {
    if (!progress.done.includes(lessonId)) progress.done.push(lessonId);
    save();
    const lesson = LESSONS.find(l => l.id === lessonId);
    const words = finished && firstTime ? 'Yay! You did it! More lessons are in the menu.' : `${CHEERS[progress.done.length % CHEERS.length]} ${lesson.title} star!`;
    text.textContent = `★ ${words}`;
    guide.classList.add('cheer'); guide.hidden = paused;
    dots.replaceChildren(); arrow.hidden = true; setTarget(null);
    burst(); onCheer(); speak(words);
    clearTimeout(cheering);
    cheering = setTimeout(() => {
      cheering = null;
      if (finished) { stop(); onFinish(lessonId); } else render();
    }, finished ? 3500 : 2200);
  }
  function stop() {
    engine.stop(); clearTimeout(cheering); cheering = null; firstTime = false;
    document.body.classList.remove('tutorial-on');
    guide.hidden = true; arrow.hidden = true; setTarget(null); cancelSpeech();
  }
  // Keep the guide inside any open modal dialog so it stays visible above it.
  function refresh() {
    const host = document.querySelector('dialog[open]') ?? document.body;
    for (const element of [guide, arrow, sparkles]) if (element.parentNode !== host) host.append(element);
    if (guide.hidden) { arrow.hidden = true; return; }
    const avoid = [];
    const rect = targetElement?.getBoundingClientRect();
    if (cheering || !rect || !rect.width || !rect.height || targetElement.hidden || targetElement.closest('[hidden]')) arrow.hidden = true;
    else {
      const below = rect.top < 150, left = rect.left + rect.width / 2 - 26, top = below ? rect.bottom + 6 : rect.top - 66;
      arrow.hidden = false;
      arrow.classList.toggle('below', below);
      arrow.style.left = `${left}px`;
      arrow.style.top = `${top}px`;
      avoid.push({ left: rect.left - 10, right: rect.right + 10, top: rect.top - 10, bottom: rect.bottom + 10 },
        { left, right: left + 52, top: top - 14, bottom: top + 74 });
    }
    // Preferred rows: the top, just below the utility buttons, the lower middle, above the hotbar.
    const utility = document.querySelector('.utility-bar')?.getBoundingClientRect();
    const bottomBar = document.querySelector('.bottom-bar')?.getBoundingClientRect();
    const width = guide.offsetWidth, height = guide.offsetHeight, viewport = { width: innerWidth, height: innerHeight };
    const top = placeBubble({ width, height, viewport, avoid, slots: [
      innerWidth <= 700 ? 56 : 64,
      utility?.height ? utility.bottom + 8 : NaN,
      innerHeight * 0.5,
      bottomBar?.height ? bottomBar.top - height - 8 : innerHeight - height - 8,
    ] });
    guide.style.top = `${top}px`;
  }

  guide.addEventListener('click', event => {
    const action = event.target.closest('[data-guide]')?.dataset.guide;
    if (action === 'hear') speak(lastText || text.textContent);
    if (action === 'voice') { progress.voice = !progress.voice; save(); renderVoice(); if (!progress.voice) cancelSpeech(); else speak(text.textContent); }
    if (action === 'skip') { progress.seen = true; save(); stop(); }
  });
  renderVoice();

  return {
    progress,
    isActive: () => engine.active() || Boolean(cheering),
    /** Start lessons; call from a tap or click so iPad Safari allows speech. */
    start(ids, first = false) {
      clearTimeout(cheering); cheering = null;
      firstTime = first;
      if (first) { progress.seen = true; save(); }
      engine.start(ids); paused = false; render();
    },
    handle(event) {
      if (paused) return;
      const result = engine.handle(event);
      if (!result) return;
      if (result.lessonDone) cheer(result.lessonDone, result.finished);
      else render();
    },
    setPaused(value) {
      paused = Boolean(value);
      if (paused) cancelSpeech();
      render(!paused);
    },
    setVoice(value) { progress.voice = Boolean(value); save(); renderVoice(); if (!value) cancelSpeech(); },
    speechAvailable: () => Boolean(synth),
    /** iOS only allows speech after a tap starts it; call synchronously from the tap. */
    primeSpeech() {
      if (!synth || !progress.voice) return;
      try { synth.speak(new SpeechSynthesisUtterance(' ')); } catch { /* optional */ }
    },
    stop, refresh, cancelSpeech,
    rerender: () => render(false),
  };
}
