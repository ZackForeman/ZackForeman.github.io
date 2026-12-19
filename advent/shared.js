/* Advent calendar — shared runtime: date lock, preview, timer, saved progress, win overlay. */
'use strict';

const Advent = (() => {
  const YEAR = 2026, MONTH = 11; // December (0-based month)
  const DAYS = 24;
  const PREVIEW_WORD = 'figgypudding';
  const PREVIEW_KEY = 'advent-elf';

  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
    del(k) { try { localStorage.removeItem(k); } catch {} },
  };

  // ---- Preview mode (?elf=WORD to enable, ?elf=off to disable) ----
  const params = new URLSearchParams(location.search);
  if (params.has('elf')) {
    const v = params.get('elf');
    if (v === PREVIEW_WORD) store.set(PREVIEW_KEY, 1);
    else if (v === 'off') store.del(PREVIEW_KEY);
    params.delete('elf');
    const q = params.toString();
    history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash);
  }
  const isPreview = () => store.get(PREVIEW_KEY) === 1;

  const pad2 = n => String(n).padStart(2, '0');
  const key = (kind, day) => `advent-${kind}-${pad2(day)}`;
  const unlockDate = day => new Date(YEAR, MONTH, day);
  const unlocked = day => isPreview() || Date.now() >= unlockDate(day).getTime();
  const getSolved = day => store.get(key('solved', day));
  const solvedCount = () => { let n = 0; for (let d = 1; d <= DAYS; d++) if (getSolved(d)) n++; return n; };
  const allSolved = () => solvedCount() === DAYS;

  /** 'open' | 'sealed' (all solved, before Christmas) | 'needs' (Christmas, not all solved) | 'hidden' */
  function door25() {
    if (isPreview()) return 'open';
    const christmas = Date.now() >= unlockDate(25).getTime();
    if (allSolved()) return christmas ? 'open' : 'sealed';
    return christmas ? 'needs' : 'hidden';
  }

  function fmt(ms) {
    const s = Math.max(0, Math.floor((ms || 0) / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, sec = s % 60;
    return h ? `${h}:${pad2(m)}:${pad2(sec)}` : `${m}:${pad2(sec)}`;
  }

  function el(tag, attrs = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') e.className = v;
      else if (k === 'html') e.innerHTML = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v);
    }
    for (const c of kids) if (c != null) e.append(c);
    return e;
  }

  function previewBadge() {
    if (isPreview()) document.body.append(el('div', { class: 'preview-badge' }, 'PREVIEW'));
  }

  // ---- Toast ----
  let toastEl, toastTimer;
  function toast(msg, ms = 2200) {
    if (!toastEl) { toastEl = el('div', { class: 'toast', role: 'status' }); document.body.append(toastEl); }
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms);
  }

  // ---- Confetti ----
  function confetti(duration = 2800) {
    const c = el('canvas', { class: 'confetti' });
    document.body.append(c);
    const ctx = c.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const W = c.width = innerWidth * dpr, H = c.height = innerHeight * dpr;
    const colors = ['#b3282d', '#c99a3b', '#24503a', '#f1dca6', '#e06a62', '#5f8a6e'];
    const parts = Array.from({ length: 160 }, () => ({
      x: W / 2 + (Math.random() - .5) * W * .3, y: H * .45,
      vx: (Math.random() - .5) * 18 * dpr, vy: (-Math.random() * 18 - 6) * dpr,
      r: (4 + Math.random() * 5) * dpr, a: Math.random() * 6, va: (Math.random() - .5) * .4,
      c: colors[(Math.random() * colors.length) | 0],
    }));
    const t0 = performance.now();
    (function frame(t) {
      ctx.clearRect(0, 0, W, H);
      const age = t - t0;
      for (const p of parts) {
        p.vy += .45 * dpr; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.a += p.va;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a);
        ctx.globalAlpha = Math.max(0, 1 - age / duration);
        ctx.fillStyle = p.c; ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2);
        ctx.restore();
      }
      if (age < duration) requestAnimationFrame(frame); else c.remove();
    })(t0);
  }

  // ---- Lock screen ----
  function showLock(day, title, line) {
    document.title = `Day ${day} · Still wrapped`;
    document.body.innerHTML = '';
    const count = el('div', { class: 'count' });
    document.body.append(el('div', { class: 'lockscreen' }, el('div', {},
      el('div', { class: 'gift' }, '🎁'),
      el('h1', {}, title || `Day ${day} is still wrapped`),
      el('p', {}, line || `It opens on December ${day}.`),
      day <= DAYS ? count : null,
      el('p', {}, el('a', { href: './' }, '← Back to the calendar')),
    )));
    previewBadge();
    if (day > DAYS) return;
    const tick = () => {
      const left = unlockDate(day).getTime() - Date.now();
      if (left <= 0) return location.reload();
      const days = Math.floor(left / 86400000);
      count.textContent = (days ? `${days} day${days === 1 ? '' : 's'}, ` : '') + fmt(left % 86400000);
    };
    tick(); setInterval(tick, 1000);
  }

  // ---- Puzzle page ----
  /**
   * config: { day, title, rules (html), mount(game) }
   * game: { state, save(state), done, solve(), check(fn), button(label, fn, cls), flash(el), toast(msg),
   *         board (container), status (text line), toolbar }
   */
  function start(config) {
    const { day, title, rules } = config;
    document.title = `Day ${day} · ${title}`;
    if (!unlocked(day)) { showLock(day); return; }

    const runKey = key('run', day);
    const run = store.get(runKey) || { state: null, elapsed: 0, done: false };
    const persist = () => store.set(runKey, run);

    // Chrome
    const timerEl = el('div', { class: 'timer', 'aria-label': 'Time' }, fmt(run.elapsed));
    const rulesEl = el('section', { class: 'rules', html: rules || '' });
    const helpBtn = el('button', { class: 'icon-btn', 'aria-label': 'How to play', onclick: () => rulesEl.classList.toggle('open') }, '?');
    document.body.prepend(
      el('header', { class: 'topbar' },
        el('a', { class: 'back', href: './', 'aria-label': 'Back to calendar' }, '‹'),
        el('h1', {}, el('small', {}, `December ${day}`), title),
        timerEl, helpBtn),
      rulesEl);
    const board = el('div', { class: 'board-wrap' });
    const status = el('div', { class: 'status' });
    const toolbar = el('div', { class: 'toolbar' });
    const solvedNote = el('div', { class: 'solved-note' });
    const main = el('main', { class: 'play' }, solvedNote, board, status, toolbar);
    document.body.append(main);
    previewBadge();
    if (!run.state && !getSolved(day)) rulesEl.classList.add('open'); // first visit: show rules

    // Timer
    let startedAt = null, tickId = null;
    const elapsedNow = () => Math.max(0, run.elapsed + (startedAt ? Math.max(0, Date.now() - startedAt) : 0));
    const pause = () => { if (startedAt) { run.elapsed = elapsedNow(); startedAt = null; persist(); } };
    const resume = () => { if (!run.done && !startedAt && document.visibilityState === 'visible') startedAt = Date.now(); };
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' ? resume() : pause());
    addEventListener('pagehide', pause);
    tickId = setInterval(() => {
      timerEl.textContent = fmt(elapsedNow());
      if (startedAt && Date.now() - startedAt > 5000) { pause(); resume(); }
    }, 250);

    function markSolvedUI() {
      document.body.classList.add('is-solved', 'locked');
      const first = getSolved(day);
      solvedNote.textContent = first && Math.abs(first.time - run.elapsed) > 999
        ? `Solved in ${fmt(run.elapsed)} · first solve ${fmt(first.time)}`
        : `Solved in ${fmt(run.elapsed)} ✓`;
      timerEl.textContent = fmt(run.elapsed);
      if (!toolbar.querySelector('.again')) toolbar.append(again);
      toolbar.querySelectorAll('.hide-when-done').forEach(b => b.remove());
    }

    const again = el('button', { class: 'btn again', onclick: () => {
      if (!confirm('Start this puzzle again from scratch? Your first solve time is kept.')) return;
      store.del(runKey); location.reload();
    } }, 'Play again');

    function overlay() {
      const first = getSolved(day);
      const o = el('div', { class: 'overlay' }, el('div', { class: 'card' },
        el('div', { class: 'big' }, '🎄'),
        el('h2', {}, 'Solved!'),
        el('p', {}, `December ${day} · ${title}`),
        el('div', { class: 'time' }, fmt(run.elapsed)),
        first && first.time !== run.elapsed ? el('p', {}, `First solve: ${fmt(first.time)}`) : null,
        el('div', { class: 'actions' },
          el('button', { class: 'btn', onclick: () => { o.classList.remove('show'); setTimeout(() => o.remove(), 300); } }, 'Admire it'),
          el('a', { class: 'btn primary', href: './', style: 'text-decoration:none;display:inline-grid;place-items:center' }, 'Calendar')),
      ));
      document.body.append(o);
      requestAnimationFrame(() => o.classList.add('show'));
      confetti();
    }

    const game = {
      day, board, status, toolbar,
      get state() { return run.state; },
      get done() { return run.done; },
      save(state) { if (run.done) return; run.state = state; run.elapsed = elapsedNow(); if (startedAt) startedAt = Date.now(); persist(); },
      solve() {
        if (run.done) return;
        pause();
        run.done = true; persist();
        clearInterval(tickId);
        if (!getSolved(day)) store.set(key('solved', day), { time: run.elapsed, at: Date.now() });
        markSolvedUI();
        setTimeout(overlay, config.overlayDelay || 450);
      },
      button(label, fn, cls = '') {
        const b = el('button', { class: `btn ${cls} hide-when-done`, onclick: () => { if (!run.done) fn(b); } }, label);
        toolbar.append(b);
        return b;
      },
      check(fn) {
        return game.button('Check', () => {
          const n = fn();
          if (n === 0) toast('No mistakes so far ✓');
          else toast(`${n} mistake${n === 1 ? '' : 's'} highlighted`);
        }, 'red');
      },
      flash(e) { e.classList.remove('bad'); void e.offsetWidth; e.classList.add('bad'); setTimeout(() => e.classList.remove('bad'), 2500); },
      toast,
      el,
    };

    config.mount(game);
    if (run.done) { clearInterval(tickId); markSolvedUI(); }
    else resume();
    return game;
  }

  return {
    YEAR, MONTH, DAYS, store, key, fmt, el, toast, confetti,
    isPreview, unlocked, unlockDate, getSolved, solvedCount, allSolved, door25,
    showLock, previewBadge, start,
  };
})();
