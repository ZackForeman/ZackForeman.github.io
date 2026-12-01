/* Shared helpers for grid puzzles: cell boards, drag painting, edge drawing and an SVG line layer. */
'use strict';

const Grid = (() => {
  const SVGNS = 'http://www.w3.org/2000/svg';

  function svg(tag, attrs = {}) {
    const e = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    return e;
  }

  /** Square-celled board. Returns { wrap, grid, cells, rows, cols, overlay } */
  function board(game, rows, cols, opts = {}) {
    const { el } = game;
    const wrap = el('div', { class: 'gwrap', style: `position:relative;width:var(--board);aspect-ratio:${cols}/${rows}` });
    const grid = el('div', { class: 'grid ' + (opts.cls || ''), style: `--n:${cols};width:100%;height:100%;aspect-ratio:auto;grid-template-rows:repeat(${rows},1fr)` });
    const cells = [];
    for (let i = 0; i < rows * cols; i++) {
      const c = el('div', { class: 'cell' });
      c.dataset.i = i;
      cells.push(c); grid.append(c);
    }
    wrap.append(grid);
    let overlay = null;
    if (opts.overlay) {
      overlay = svg('svg', { viewBox: `0 0 ${cols} ${rows}`, style: 'position:absolute;inset:2px;width:calc(100% - 4px);height:calc(100% - 4px);pointer-events:none;overflow:visible' });
      wrap.append(overlay);
    }
    game.board.append(wrap);
    return { wrap, grid, cells, rows, cols, overlay };
  }

  function cellAt(x, y) {
    const e = document.elementFromPoint(x, y);
    const c = e && e.closest && e.closest('[data-i]');
    return c ? +c.dataset.i : -1;
  }

  /**
   * Tap/drag painting on cells. start(i) is called on pointerdown and returns a paint value
   * (or undefined to skip dragging); paint(i, value) is called for every other cell the drag enters.
   */
  function paint(game, gridEl, start, paintFn, end) {
    let value, active = false;
    const seen = new Set();
    gridEl.addEventListener('pointerdown', e => {
      if (game.done) return;
      const i = cellAt(e.clientX, e.clientY);
      if (i < 0) return;
      e.preventDefault();
      value = start(i);
      active = value !== undefined;
      seen.clear(); seen.add(i);
    });
    addEventListener('pointermove', e => {
      if (!active || game.done) return;
      const i = cellAt(e.clientX, e.clientY);
      if (i < 0 || seen.has(i)) return;
      seen.add(i);
      paintFn(i, value);
    });
    const stop = () => { if (active) { active = false; end && end(); } };
    addEventListener('pointerup', stop);
    addEventListener('pointercancel', stop);
  }

  /**
   * Draw segments between orthogonally adjacent cells by dragging.
   * onSeg(a, b, mode) where mode is decided by the first segment (true = add, false = remove);
   * the callback returns the mode it applied. onTap(i) fires for a press without movement.
   */
  function edges(game, gridEl, cols, rows, onSeg, onTap, end) {
    let last = -1, mode = null, moved = false;
    gridEl.addEventListener('pointerdown', e => {
      if (game.done) return;
      const i = cellAt(e.clientX, e.clientY);
      if (i < 0) return;
      e.preventDefault();
      last = i; mode = null; moved = false;
    });
    addEventListener('pointermove', e => {
      if (last < 0 || game.done) return;
      const i = cellAt(e.clientX, e.clientY);
      if (i < 0 || i === last) return;
      const r1 = Math.floor(last / cols), c1 = last % cols, r2 = Math.floor(i / cols), c2 = i % cols;
      if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) { last = i; return; }
      moved = true;
      mode = onSeg(last, i, mode);
      last = i;
    });
    const stop = () => {
      if (last >= 0 && !moved && onTap) onTap(last);
      if (last >= 0 && end) end();
      last = -1;
    };
    addEventListener('pointerup', stop);
    addEventListener('pointercancel', stop);
  }

  const key = (a, b) => a < b ? `${a}-${b}` : `${b}-${a}`;

  return { svg, board, cellAt, paint, edges, key };
})();
