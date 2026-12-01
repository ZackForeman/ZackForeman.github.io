/* Train Tracks engine shared by Day 8 and Day 23. */
'use strict';

function mountTracks(game, P) {
  const { el } = game;
  const n = P.n, K = Grid.key;
  const st = game.state || { e: [], x: [] };
  const edges = new Set(st.e), crosses = new Set(st.x);
  const fixed = new Set();
  const DIR = { U: -n, D: n, L: -1, R: 1 };
  for (const [is, shape] of Object.entries(P.givens)) {
    const i = +is, r = Math.floor(i / n), c = i % n;
    for (const d of shape) {
      const j = i + DIR[d];
      const inside = (d === 'U' && r > 0) || (d === 'D' && r < n - 1) || (d === 'L' && c > 0) || (d === 'R' && c < n - 1);
      if (inside) fixed.add(K(i, j));
    }
  }
  const solution = new Set(P.solution.map(([a, b]) => K(a, b)));
  const entryCell = P.entry * n, exitCell = (n - 1) * n + P.exit;

  const css = el('style', { html: `
    .tt-wrap { position: relative; padding: 26px 30px 26px 26px; }
    .tt-wrap .gwrap { width: calc(var(--board) - 56px) !important; }
    .tt-wrap .grid { background: #cdbf9f; gap: 1px; }
    .tt-wrap .cell { background: #f5edd9; }
    .tt-wrap .cell.given { background: #ebdfc3; }
    .tt-wrap .cell.xx::after { content: '×'; color: #a8977a; font: 600 clamp(14px, 4vw, 20px) var(--sans); }
    .tcount { position: absolute; font: 700 clamp(12px, 3.6vw, 16px) var(--sans); color: var(--green-deep); transform: translate(-50%, -50%); transition: opacity .2s; }
    .tcount.met { opacity: .35; }
    .tab { position: absolute; font: 800 13px var(--sans); color: var(--red); transform: translate(-50%, -50%); }
  ` });
  document.head.append(css);

  const holder = el('div', { class: 'tt-wrap' });
  game.board.append(holder);
  const B = Grid.board(game, n, n, { overlay: true });
  holder.append(B.wrap);
  B.cells.forEach((c, i) => { if (P.givens[i]) c.classList.add('given'); });

  const colLbl = [], rowLbl = [];
  for (let k = 0; k < n; k++) {
    const cl = el('div', { class: 'tcount' }, String(P.cols[k]));
    cl.style.left = `calc(26px + (100% - 56px) * ${(k + .5) / n})`; cl.style.top = '13px';
    const rl = el('div', { class: 'tcount' }, String(P.rows[k]));
    rl.style.left = 'calc(100% - 14px)'; rl.style.top = `calc(26px + (100% - 52px) * ${(k + .5) / n})`;
    holder.append(cl, rl); colLbl.push(cl); rowLbl.push(rl);
  }
  const A = el('div', { class: 'tab' }, 'A'); A.style.left = '6px'; A.style.top = `calc(26px + (100% - 52px) * ${(P.entry + .5) / n})`;
  const Bl = el('div', { class: 'tab' }, 'B'); Bl.style.left = `calc(26px + (100% - 56px) * ${(P.exit + .5) / n})`; Bl.style.top = 'calc(100% - 7px)';
  holder.append(A, Bl);

  const gTrack = Grid.svg('g');
  B.overlay.append(gTrack);
  const seg = (x1, y1, x2, y2, given) => {
    gTrack.append(Grid.svg('line', { x1, y1, x2, y2, stroke: given ? '#3d2a1a' : '#7a4b2a', 'stroke-width': .34, 'stroke-linecap': 'round' }));
    gTrack.append(Grid.svg('line', { x1, y1, x2, y2, stroke: '#e9d3a6', 'stroke-width': .2, 'stroke-dasharray': '.05 .11' }));
  };
  const center = i => [i % n + .5, Math.floor(i / n) + .5];

  const deg = i => { let d = 0; for (const j of [i - n, i + n, i - 1, i + 1]) if (edges.has(K(i, j)) || fixed.has(K(i, j))) d++; return d + (i === entryCell || i === exitCell ? 1 : 0); };
  const has = k => edges.has(k) || fixed.has(k);

  function render() {
    gTrack.innerHTML = '';
    seg(-.3, P.entry + .5, .5, P.entry + .5, true);
    seg(P.exit + .5, n - .5, P.exit + .5, n + .3, true);
    for (const k of [...fixed, ...edges]) {
      const [a, b] = k.split('-').map(Number);
      const [x1, y1] = center(a), [x2, y2] = center(b);
      seg(x1, y1, x2, y2, fixed.has(k));
    }
    const used = new Set();
    for (const k of [...fixed, ...edges]) k.split('-').forEach(v => used.add(+v));
    used.add(entryCell); used.add(exitCell);
    for (let k = 0; k < n; k++) {
      let rc = 0, cc = 0;
      for (let j = 0; j < n; j++) { if (used.has(k * n + j)) rc++; if (used.has(j * n + k)) cc++; }
      rowLbl[k].classList.toggle('met', rc === P.rows[k]);
      colLbl[k].classList.toggle('met', cc === P.cols[k]);
    }
    B.cells.forEach((c, i) => c.classList.toggle('xx', crosses.has(i) && !used.has(i)));
  }
  function commit() {
    st.e = [...edges]; st.x = [...crosses];
    game.save(st); render();
    const all = new Set([...edges, ...fixed]);
    if (all.size === solution.size && [...all].every(k => solution.has(k))) game.solve();
  }
  Grid.edges(game, B.grid, n, n, (a, b, mode) => {
    const k = K(a, b);
    if (fixed.has(k)) return mode;
    if (mode === null) mode = !edges.has(k);
    if (mode && !edges.has(k) && deg(a) < 2 && deg(b) < 2) { edges.add(k); crosses.delete(a); crosses.delete(b); }
    if (!mode) edges.delete(k);
    commit();
    return mode;
  }, i => {
    if (deg(i) > 0) return;
    crosses.has(i) ? crosses.delete(i) : crosses.add(i);
    commit();
  });

  game.check(() => {
    const bad = new Set();
    for (const k of edges) if (!solution.has(k)) k.split('-').forEach(v => bad.add(+v));
    const onSol = new Set(); for (const k of solution) k.split('-').forEach(v => onSol.add(+v));
    for (const i of crosses) if (onSol.has(i)) bad.add(i);
    bad.forEach(i => game.flash(B.cells[i]));
    return bad.size;
  });
  game.button('Clear', () => { if (confirm('Clear the board?')) { edges.clear(); crosses.clear(); commit(); } });
  render();
}
