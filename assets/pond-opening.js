/* Opening controls share the homepage's gift, dialog and focus management. */
(() => {
  const layer = document.getElementById('opening');
  const canvas = document.getElementById('openingCanvas');
  const skip = document.getElementById('skipOpening');
  const water = layer.querySelector('.pond-touch');
  const replayButtons = Array.from(document.querySelectorAll('[data-pond-replay]'));
  const fallSeconds = 1.55;
  const sceneImpact = 1.8;
  const durationSeconds = fallSeconds + 4.5;
  const rippleSeconds = 1.4;
  const taps = [];
  let endSeconds = durationSeconds;
  layer.style.setProperty('--pond-fall-time', fallSeconds + 's');
  const sourceWords = Array.from(layer.querySelectorAll('.pond-word'));
  const finalLetters = Array.from(layer.querySelectorAll('.pond-monogram [data-letter]'));
  const monogram = layer.querySelector('.pond-monogram');
  let letterMoves = [];
  const today = new Date();
  const seenKey = ['shiguang', 'pond-v3', today.getFullYear(), today.getMonth() + 1, today.getDate()].join(':');
  let renderer = null;
  let frame = 0;
  let safetyTimer = 0;
  let generation = 0;
  let startTime = 0;
  let returnFocus = null;
  let photoReady = null;

  function loadPhoto() {
    if (!photoReady) {
      photoReady = new Promise(resolve => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => resolve(null);
        image.src = '/assets/pond-dusk.webp';
      });
    }
    return photoReady;
  }

  function resize() {
    if (introPlaying && renderer) renderer.resize(layer.clientWidth, layer.clientHeight);
    if (introPlaying) measureLetters();
  }

  function measureLetters() {
    letterMoves = sourceWords.map((word, index) => {
      const initial = word.firstElementChild;
      initial.style.transform = 'none';
      const from = initial.getBoundingClientRect();
      const to = finalLetters[index].getBoundingClientRect();
      return {
        initial, tail: word.lastElementChild,
        dx: to.x + to.width / 2 - from.x - from.width / 2,
        dy: to.y + to.height / 2 - from.y - from.height / 2,
        scale: from.height ? Math.min(1.25, to.height / from.height) : 1
      };
    });
  }

  function paintLetters(seconds) {
    const fraction = Math.max(0, Math.min(1, (seconds - sceneImpact) / .62));
    const travel = 1 - Math.pow(1 - fraction, 3);
    const blend = Math.max(0, Math.min(1, (fraction - .48) / .48));
    const reveal = blend * blend * (3 - 2 * blend);
    monogram.style.opacity = String(reveal);
    for (const letter of letterMoves) {
      letter.initial.style.transform = 'translate(' + letter.dx * travel + 'px,' + letter.dy * travel + 'px) scale(' + (1 + (letter.scale - 1) * travel) + ')';
      letter.initial.style.opacity = String(1 - reveal);
      letter.tail.style.opacity = String(Math.max(0, 1 - fraction * 3.5));
      letter.tail.style.transform = 'scaleX(' + (1 - travel) + ')';
    }
    layer.dataset.type = !fraction ? 'phrase' : fraction < 1 ? 'gather' : 'monogram';
  }

  function finish() {
    if (!introPlaying) return;
    generation++;
    introPlaying = false;
    cancelAnimationFrame(frame);
    clearTimeout(safetyTimer);
    taps.length = 0;
    water.hidden = true;
    water.replaceChildren();
    layer.dataset.state = 'finished';
    if (startTime) layer.dataset.elapsedMs = String(Math.round(performance.now() - startTime));
    layer.hidden = true;
    if (renderer) renderer.destroy();
    renderer = null;
    syncLayers();
    focusSafe(returnFocus);
  }

  function paint(now) {
    if (!introPlaying || document.hidden) return;
    const elapsed = (now - startTime) / 1000;
    if (elapsed >= endSeconds) { finish(); return; }
    // Retiming ends at contact so the splash and lettering keep their original pace.
    const seconds = elapsed < fallSeconds
      ? elapsed * sceneImpact / fallSeconds
      : sceneImpact + (elapsed - fallSeconds);
    const phase = seconds < sceneImpact ? 'fall' : seconds < 2.18 ? 'crown' : seconds < 3.38 ? 'rebound' : seconds < 4.55 ? 'ripples' : 'title';
    if (layer.dataset.phase !== phase) layer.dataset.phase = phase;
    while (taps.length && seconds - taps[0].seconds >= rippleSeconds) taps.shift();
    if (renderer) {
      try { renderer.render(seconds, taps); }
      catch { renderer.destroy(); renderer = null; layer.dataset.fallback = 'true'; }
    }
    paintLetters(seconds);
    const canTap = layer.dataset.type === 'monogram' && elapsed < endSeconds - .62;
    if (!canTap && document.activeElement === water) focusSafe(skip);
    water.hidden = !canTap;
    layer.style.setProperty('--pond-progress', String(Math.min(1, elapsed / durationSeconds)));
    layer.style.setProperty('--pond-fade', String(Math.min(1, (endSeconds - elapsed) / .62)));
    frame = requestAnimationFrame(paint);
  }

  async function play(trigger) {
    if (introPlaying || active || detail.open || motion.matches) return;
    const run = ++generation;
    introPlaying = true;
    returnFocus = trigger || brand;
    startTime = 0;
    endSeconds = durationSeconds;
    layer.dataset.state = 'playing';
    layer.dataset.phase = 'fall';
    layer.dataset.fallback = 'false';
    layer.style.setProperty('--pond-progress', '0');
    layer.style.setProperty('--pond-fade', '1');
    layer.hidden = false;
    measureLetters();
    paintLetters(0);
    if (document.fonts) document.fonts.ready.then(() => { if (run === generation && introPlaying) measureLetters(); });
    syncLayers();
    focusSafe(skip);
    try { localStorage.setItem(seenKey, 'seen'); } catch {}
    safetyTimer = setTimeout(finish, durationSeconds * 1000 + 1100);
    const photo = await Promise.race([loadPhoto(), new Promise(resolve => setTimeout(resolve, 550, null))]);
    if (run !== generation || !introPlaying) return;
    try {
      renderer = window.createPondRenderer(canvas, photo);
      if (!photo && renderer.setBackground) loadPhoto().then(image => {
        if (image && run === generation && renderer) renderer.setBackground(image);
      });
      resize();
      renderer.render(0);
    } catch {
      renderer = null;
      layer.dataset.fallback = 'true';
    }
    startTime = performance.now();
    frame = requestAnimationFrame(paint);
  }

  finishOpening = finish;
  water.addEventListener('click', event => {
    if (water.hidden || !introPlaying || motion.matches) return;
    const elapsed = (performance.now() - startTime) / 1000;
    if (elapsed >= endSeconds - .62) return;
    const bounds = layer.getBoundingClientRect();
    const x = event.detail ? (event.clientX - bounds.left) / bounds.width : .5;
    const y = event.detail ? (event.clientY - bounds.top) / bounds.height : .7;
    if (taps.length === 3) taps.shift();
    taps.push({x, y, seconds: sceneImpact + elapsed - fallSeconds});
    if (!renderer) {
      const ring = document.createElement('i');
      const surface = water.getBoundingClientRect();
      ring.style.left = (bounds.left + x * bounds.width - surface.left) + 'px';
      ring.style.top = (bounds.top + y * bounds.height - surface.top) + 'px';
      ring.style.setProperty('--ring-width', (bounds.height * (.22 + .22 * y)) + 'px');
      ring.style.setProperty('--ring-ratio', String(1 / (.16 + .24 * y)));
      if (water.children.length === 3) water.firstElementChild.remove();
      water.appendChild(ring);
      ring.addEventListener('animationend', () => ring.remove(), {once: true});
    }
    // A last touch has time to spread. Repeated taps still lead into the homepage.
    const nextEnd = Math.min(durationSeconds + rippleSeconds, Math.max(endSeconds, elapsed + rippleSeconds + .3));
    if (nextEnd > endSeconds) {
      endSeconds = nextEnd;
      clearTimeout(safetyTimer);
      safetyTimer = setTimeout(finish, (endSeconds - elapsed) * 1000 + 550);
    }
  });
  skip.addEventListener('click', finish);
  for (const button of replayButtons) button.addEventListener('click', () => play(button));
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => {
    if (!introPlaying) return;
    if (document.hidden) cancelAnimationFrame(frame);
    else if (startTime) { cancelAnimationFrame(frame); frame = requestAnimationFrame(paint); }
  });
  motion.addEventListener('change', () => { if (motion.matches) finish(); });
  document.addEventListener('keydown', event => {
    if (!introPlaying) return;
    if (event.key === 'Escape') { event.preventDefault(); finish(); }
    if (event.key === 'Tab') { event.preventDefault(); focusSafe(!water.hidden && document.activeElement === skip ? water : skip); }
  });
  let seen = false;
  try { seen = localStorage.getItem(seenKey) === 'seen'; } catch {}
  const preview = new URLSearchParams(location.search).get('intro') === 'pond';
  if ((!seen || preview) && !wantsGift() && (!location.hash || location.hash === '#home')) play(null);
})();
