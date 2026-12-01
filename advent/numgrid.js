/* Number-entry grid engine (select a cell, number pad, pencil notes, undo).
   Used by Math Cages (Day 9), Futoshiki (Day 14) and Kakuro (Day 15). */
'use strict';

function mountNumGrid(game, cfg) {
  const { el } = game;
  const { rows, cols, digits } = cfg;
  const N = rows * cols;
  const givens = cfg.givens || {};
  const solution = cfg.solution; // array (null for non-entry cells)
  const entry = i => solution[i] != null && !(i in givens);
  const st = game.state || { v: Array(N).fill(0), n: Array(N).fill(0) };
  const undo = [];
  let sel = [...Array(N).keys()].find(entry);
  let notesMode = false;

  const css = el('style', { html: `
    .ng .cell { font: 600 clamp(18px, 6vw, 28px) var(--serif); color: var(--green); }
    .ng .cell.given { color: var(--ink); font-weight: 700; }
    .ng .cell.peer { background: var(--peer); }
    .ng .cell.same .v { color: var(--red); }
    .ng .cell.sel { background: var(--sel); }
    .ng .cell .notes { position: absolute; inset: ${cfg.notesInset || '2px'}; display: grid; grid-template-columns: repeat(3, 1fr);
      font: 500 clamp(8px, 2.3vw, 11px)/1 var(--sans); color: var(--ink-soft); pointer-events: none; }
    .ng .cell .notes span { display: grid; place-items: center; }
    .ng-pad { grid-template-columns: repeat(${Math.min(digits, 9)}, 1fr); }
    .ng-pad.row2 { grid-template-columns: repeat(3, 1fr); }
    .ng-pad.row2 button { font: 600 15px var(--sans); }
  ` });
  document.head.append(css);

  const B = Grid.board(game, rows, cols, { cls: 'ng', overlay: !!cfg.overlay });
  B.grid.classList.add('ng');
  const parts = B.cells.map((c, i) => {
    if (solution[i] == null) return null;
    const v = el('span', { class: 'v' });
    const notes = el('div', { class: 'notes' });
    for (let d = 1; d <= 9; d++) notes.append(el('span'));
    c.append(v, notes);
    if (i in givens) c.classList.add('given');
    return { v, notes };
  });
  if (cfg.decorate) cfg.decorate(B);

  const value = i => (i in givens ? givens[i] : st.v[i]);
  const peers = cfg.peers || (i => {
    const r = Math.floor(i / cols), c = i % cols, out = [];
    for (let k = 0; k < cols; k++) if (k !== c) out.push(r * cols + k);
    for (let k = 0; k < rows; k++) if (k !== r) out.push(k * cols + c);
    return out;
  });

  const pad = el('div', { class: 'pad ng-pad' });
  for (let d = 1; d <= digits; d++) pad.append(el('button', { onclick: () => enter(d) }, String(d)));
  const notesBtn = el('button', { onclick: () => { notesMode = !notesMode; render(); } }, '✎ Notes');
  const pad2 = el('div', { class: 'pad ng-pad row2' }, notesBtn,
    el('button', { onclick: () => enter(0) }, '⌫ Erase'),
    el('button', { onclick: doUndo }, '↶ Undo'));
  const pads = el('div', { style: 'display:grid;gap:6px' }, pad, pad2);
  game.board.append(pads);

  B.grid.addEventListener('pointerdown', e => {
    const i = Grid.cellAt(e.clientX, e.clientY);
    if (i < 0 || solution[i] == null) return;
    e.preventDefault(); sel = i; render();
  });

  function snapshot() { undo.push(JSON.stringify(st)); if (undo.length > 300) undo.shift(); }
  function doUndo() { if (game.done || !undo.length) return; Object.assign(st, JSON.parse(undo.pop())); commit(); }
  function enter(d) {
    if (game.done || sel == null || !entry(sel)) return;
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
    game.save(st); render();
    if (solution.every((s, i) => s == null || value(i) === s)) { game.solve(); pads.remove(); render(); }
  }
  function render() {
    const sv = sel != null ? value(sel) : 0;
    const ps = new Set(sel != null ? peers(sel) : []);
    B.cells.forEach((c, i) => {
      const p = parts[i]; if (!p) return;
      const v = value(i);
      c.classList.toggle('sel', i === sel && !game.done);
      c.classList.toggle('peer', ps.has(i) && !game.done);
      c.classList.toggle('same', !!v && v === sv && i !== sel && !game.done);
      p.v.textContent = v || '';
      const mask = v ? 0 : st.n[i];
      for (let d = 1; d <= 9; d++) p.notes.children[d - 1].textContent = mask & (1 << d) ? d : '';
    });
    notesBtn.classList.toggle('mode-on', notesMode);
  }
  addEventListener('keydown', e => {
    if (game.done || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (/^[1-9]$/.test(k) && +k <= digits) enter(+k);
    else if (k === 'Backspace' || k === 'Delete' || k === '0') enter(0);
    else if (k === 'n' || k === 'N') { notesMode = !notesMode; render(); }
    else if (k === 'z' || k === 'u') doUndo();
    else if (k.startsWith('Arrow')) {
      const [dr, dc] = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[k];
      let r = Math.floor(sel / cols), c = sel % cols;
      for (let step = 0; step < Math.max(rows, cols); step++) {
        r = (r + dr + rows) % rows; c = (c + dc + cols) % cols;
        if (solution[r * cols + c] != null) { sel = r * cols + c; break; }
      }
      render();
    } else return;
    e.preventDefault();
  });
  game.check(() => {
    let bad = 0;
    st.v.forEach((v, i) => { if (v && entry(i) && v !== solution[i]) { bad++; game.flash(B.cells[i]); } });
    return bad;
  });
  if (game.done) pads.remove();
  render();
  return B;
}
