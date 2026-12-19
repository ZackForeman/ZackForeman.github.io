/* Sudoku engine shared by Day 1 (classic) and Day 24 (killer). */
'use strict';

function mountSudoku(game, P) {
  const { el } = game;
  const givens = P.givens, solution = P.solution, cages = P.cages || null;
  const N = 81;
  const st = game.state || { v: Array(N).fill(0), n: Array(N).fill(0) };
  const undo = [];
  let sel = givens.findIndex(v => !v);
  let notesMode = false;

  const style = el('style', { html: `
    .sgrid { display: grid; grid-template-columns: repeat(9, 1fr); width: var(--board); aspect-ratio: 1;
      border: 2.5px solid var(--line-strong); background: var(--paper); user-select: none; -webkit-user-select: none; touch-action: manipulation; }
    .sc { position: relative; display: grid; place-items: center; border-right: 1px solid var(--line); border-bottom: 1px solid var(--line);
      font: 600 clamp(18px, 6vw, 28px) var(--serif); color: var(--green); cursor: pointer; }
    .sc.c2, .sc.c5 { border-right: 2.5px solid var(--line-strong); }
    .sc.r2, .sc.r5 { border-bottom: 2.5px solid var(--line-strong); }
    .sc.c8 { border-right: 0; } .sc.r8 { border-bottom: 0; }
    .sc.given { color: var(--ink); font-weight: 700; }
    .sc.peer { background: var(--peer); }
    .sc.same { background: #f1e2b8; }
    .sc.sel { background: var(--sel); }
    .sc .notes { position: absolute; inset: 1px; display: grid; grid-template-columns: repeat(3, 1fr); grid-template-rows: repeat(3, 1fr);
      font: 500 clamp(8px, 2.4vw, 11px)/1 var(--sans); color: var(--ink-soft); }
    .sc .notes span { display: grid; place-items: center; }
    .sc .notes span.hl { color: var(--red); font-weight: 800; }
    .killer .sc .notes { inset: 9px 2px 1px 2px; }
    .cages { position: absolute; inset: 2.5px; width: calc(100% - 5px); height: calc(100% - 5px); pointer-events: none; overflow: visible; }
    .cages path { fill: none; stroke: #8b6f4a; stroke-width: .022; stroke-dasharray: .07 .05; }
    .sc .sum { position: absolute; top: 1px; left: 2px; font: 700 clamp(8px, 2.3vw, 11px)/1 var(--sans); color: var(--wood); background: inherit; padding: 0 1px; z-index: 1; }
    .sudoku-pad { grid-template-columns: repeat(9, 1fr); }
    .sudoku-pad.row2 { grid-template-columns: repeat(3, 1fr); }
    .sudoku-pad button { font-size: 22px; }
    .sudoku-pad.row2 button { font: 600 15px var(--sans); }
    .sudoku-pad button.done { opacity: .3; }
  ` });
  document.head.append(style);

  const grid = el('div', { class: 'sgrid' + (cages ? ' killer' : ''), role: 'grid', 'aria-label': 'Sudoku grid' });
  const cells = [];
  const cageOf = Array(N).fill(-1);
  if (cages) cages.forEach(([cs], k) => cs.forEach(i => { cageOf[i] = k; }));

  for (let i = 0; i < N; i++) {
    const r = Math.floor(i / 9), c = i % 9;
    const cell = el('div', { class: `sc r${r} c${c}` + (givens[i] ? ' given' : ''), role: 'gridcell' });
    cell.addEventListener('pointerdown', e => { e.preventDefault(); sel = i; render(); });
    if (cages && Math.min(...cages[cageOf[i]][0]) === i) cell.append(el('span', { class: 'sum' }, String(cages[cageOf[i]][1])));
    const val = el('span', { class: 'val' });
    const notes = el('div', { class: 'notes' });
    for (let d = 1; d <= 9; d++) notes.append(el('span'));
    cell.append(val, notes);
    cells.push({ cell, val, notes });
    grid.append(cell);
  }
  const holder = el('div', { style: 'position:relative' }, grid);
  if (cages) holder.append(cageLayer(cages));
  game.board.append(holder);

  const value = i => givens[i] || st.v[i];
  const peers = i => {
    const r = Math.floor(i / 9), c = i % 9, out = [];
    for (let j = 0; j < N; j++) {
      const rj = Math.floor(j / 9), cj = j % 9;
      if (j !== i && (rj === r || cj === c || (Math.floor(rj / 3) === Math.floor(r / 3) && Math.floor(cj / 3) === Math.floor(c / 3)))) out.push(j);
    }
    return out;
  };

  // Pads
  const digitBtns = [];
  const pad1 = el('div', { class: 'pad sudoku-pad' });
  for (let d = 1; d <= 9; d++) {
    const b = el('button', { 'aria-label': `Enter ${d}` }, String(d));
    b.addEventListener('click', () => enter(d));
    digitBtns.push(b); pad1.append(b);
  }
  const notesBtn = el('button', { onclick: () => { notesMode = !notesMode; render(); } }, '✎ Notes');
  const pad2 = el('div', { class: 'pad sudoku-pad row2' },
    notesBtn,
    el('button', { onclick: () => enter(0) }, '⌫ Erase'),
    el('button', { onclick: doUndo }, '↶ Undo'));
  const pads = el('div', { style: 'display:grid;gap:6px' }, pad1, pad2);
  game.board.append(pads);

  function snapshot() { undo.push(JSON.stringify(st)); if (undo.length > 300) undo.shift(); }
  function doUndo() {
    if (game.done || !undo.length) return;
    const s = JSON.parse(undo.pop()); st.v = s.v; st.n = s.n; commit();
  }

  function enter(d) {
    if (game.done || sel < 0 || givens[sel]) return;
    snapshot();
    if (d === 0) { st.v[sel] = 0; st.n[sel] = 0; }
    else if (notesMode && !st.v[sel]) st.n[sel] ^= 1 << d;
    else {
      st.v[sel] = st.v[sel] === d ? 0 : d;
      if (st.v[sel]) for (const p of peers(sel)) st.n[p] &= ~(1 << d);
    }
    commit();
  }

  function commit() {
    game.save(st);
    render();
    if (st.v.every((v, i) => (givens[i] || v) === solution[i])) { game.solve(); pads.remove(); render(); }
  }

  function render() {
    const selVal = sel >= 0 ? value(sel) : 0;
    const peerSet = new Set(sel >= 0 ? peers(sel) : []);
    const counts = Array(10).fill(0);
    for (let i = 0; i < N; i++) {
      const v = value(i);
      if (v) counts[v]++;
      const { cell, val, notes } = cells[i];
      cell.classList.toggle('sel', i === sel && !game.done);
      cell.classList.toggle('peer', peerSet.has(i) && !game.done);
      cell.classList.toggle('same', !!v && v === selVal && i !== sel && !game.done);
      val.textContent = v || '';
      const mask = v ? 0 : st.n[i];
      notes.style.display = mask ? '' : 'none';
      for (let d = 1; d <= 9; d++) {
        const s = notes.children[d - 1];
        s.textContent = mask & (1 << d) ? d : '';
        s.classList.toggle('hl', d === selVal);
      }
    }
    digitBtns.forEach((b, k) => b.classList.toggle('done', counts[k + 1] >= 9));
    notesBtn.classList.toggle('mode-on', notesMode);
  }

  addEventListener('keydown', e => {
    if (game.done || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (/^[1-9]$/.test(k)) enter(+k);
    else if (k === 'Backspace' || k === 'Delete' || k === '0') enter(0);
    else if (k === 'n' || k === 'N') { notesMode = !notesMode; render(); }
    else if (k === 'z' || k === 'u') doUndo();
    else if (k.startsWith('Arrow')) {
      if (sel < 0) sel = 0;
      const r = Math.floor(sel / 9), c = sel % 9;
      const [dr, dc] = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[k];
      sel = ((r + dr + 9) % 9) * 9 + (c + dc + 9) % 9;
      render();
    } else return;
    e.preventDefault();
  });

  game.check(() => {
    let n = 0;
    for (let i = 0; i < N; i++) if (st.v[i] && st.v[i] !== solution[i]) { n++; game.flash(cells[i].cell); }
    return n;
  });

  if (game.done) pads.remove();
  render();
}

/** SVG layer with each cage drawn as a dashed polygon inset from its cells. */
function cageLayer(cages, n = 9) {
  const NS = 'http://www.w3.org/2000/svg', D = .085;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'cages'); svg.setAttribute('viewBox', `0 0 ${n} ${n}`);
  for (const [cells] of cages) {
    const inC = new Set(cells), edges = new Map();
    const add = (x1, y1, x2, y2) => edges.set(`${x1},${y1}`, [x2, y2]);
    for (const i of cells) {
      const r = Math.floor(i / n), c = i % n;
      if (r === 0 || !inC.has(i - n)) add(c, r, c + 1, r);
      if (c === n - 1 || !inC.has(i + 1)) add(c + 1, r, c + 1, r + 1);
      if (r === n - 1 || !inC.has(i + n)) add(c + 1, r + 1, c, r + 1);
      if (c === 0 || !inC.has(i - 1)) add(c, r + 1, c, r);
    }
    // walk the boundary loop
    const start = edges.keys().next().value.split(',').map(Number);
    const pts = [start];
    let cur = start;
    for (let k = 0; k < 200; k++) {
      const nx = edges.get(`${cur[0]},${cur[1]}`);
      if (!nx || (nx[0] === start[0] && nx[1] === start[1])) break;
      pts.push(nx); cur = nx;
    }
    // keep corners only, then offset each corner inward along both edge normals
    const corners = pts.filter((p, k) => {
      const a = pts[(k + pts.length - 1) % pts.length], b = pts[(k + 1) % pts.length];
      return (p[0] - a[0]) * (b[1] - p[1]) !== (p[1] - a[1]) * (b[0] - p[0]);
    });
    const norm = (a, b) => { const dx = Math.sign(b[0] - a[0]), dy = Math.sign(b[1] - a[1]); return [-dy, dx]; };
    const off = corners.map((p, k) => {
      const a = corners[(k + corners.length - 1) % corners.length], b = corners[(k + 1) % corners.length];
      const n1 = norm(a, p), n2 = norm(p, b);
      return [p[0] + D * (n1[0] + n2[0]), p[1] + D * (n1[1] + n2[1])];
    });
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', 'M' + off.map(p => p.join(' ')).join('L') + 'Z');
    svg.append(path);
  }
  return svg;
}
