/* Nonogram engine shared by Day 6 and Day 21. */
'use strict';

function mountNonogram(game, P, opts = {}) {
  const { el } = game;
  const R = P.rows.length, C = P.cols.length;
  const sol = P.solution.join('').split('').map(ch => ch === '#' ? 1 : 0);
  const st = game.state || Array(R * C).fill(0); // 0 empty, 1 filled, 2 crossed
  let tool = 1;

  const css = el('style', { html: `
    .nono { display: grid; grid-template-columns: auto repeat(${C}, 1fr); width: var(--board); user-select: none; -webkit-user-select: none; touch-action: none; }
    .nono .cc { display: flex; flex-direction: column; justify-content: flex-end; align-items: center; padding-bottom: 3px;
      font: 700 clamp(9px, 2.8vw, 13px)/1.15 var(--sans); color: var(--green-deep); }
    .nono .rc { display: flex; justify-content: flex-end; align-items: center; gap: 4px; padding-right: 5px;
      font: 700 clamp(9px, 2.8vw, 13px)/1 var(--sans); color: var(--green-deep); white-space: nowrap; }
    .nono .cc.alt, .nono .rc.alt { background: rgba(201,154,59,.12); }
    .nono .nc { aspect-ratio: 1; background: var(--paper); border-right: 1px solid var(--line); border-bottom: 1px solid var(--line); position: relative; cursor: pointer; }
    .nono .nc.f { background: var(--green-deep); }
    .nono .nc.x::after { content: '×'; position: absolute; inset: 0; display: grid; place-items: center; color: #b4a88f; font: 600 clamp(12px, 3.5vw, 18px) var(--sans); }
    .nono .nc.b5 { border-right: 2px solid var(--line-strong); }
    .nono .nc.d5 { border-bottom: 2px solid var(--line-strong); }
    .nono .nc.top { border-top: 2px solid var(--line-strong); }
    .nono .nc.left { border-left: 2px solid var(--line-strong); }
    .nono .nc.end { border-right: 2px solid var(--line-strong); }
    .nono .nc.bot { border-bottom: 2px solid var(--line-strong); }
    .is-solved .nono .nc.f { background: ${opts.solvedColor || 'var(--green)'}; }
    .is-solved .nono .nc { border-color: transparent; }
    .is-solved .nono .nc.x::after { content: ''; }
    .tools { display: flex; gap: 8px; }
  ` });
  document.head.append(css);

  const box = el('div', { class: 'nono' });
  box.append(el('div'));
  P.cols.forEach((cl, c) => box.append(el('div', { class: 'cc' + (Math.floor(c / 5) % 2 ? ' alt' : ''), html: cl.join('<br>') })));
  const cells = [];
  for (let r = 0; r < R; r++) {
    box.append(el('div', { class: 'rc' + (Math.floor(r / 5) % 2 ? ' alt' : ''), html: P.rows[r].map(x => `<span>${x}</span>`).join('') }));
    for (let c = 0; c < C; c++) {
      const i = r * C + c;
      const cls = ['nc'];
      if (c % 5 === 4 && c < C - 1) cls.push('b5');
      if (r % 5 === 4 && r < R - 1) cls.push('d5');
      if (r === 0) cls.push('top');
      if (c === 0) cls.push('left');
      if (c === C - 1) cls.push('end');
      if (r === R - 1) cls.push('bot');
      const d = el('div', { class: cls.join(' ') }); d.dataset.i = i;
      cells.push(d); box.append(d);
    }
  }
  game.board.append(box);

  const fillBtn = el('button', { class: 'btn on', onclick: () => setTool(1) }, '■ Fill');
  const xBtn = el('button', { class: 'btn', onclick: () => setTool(2) }, '× Cross');
  const tools = el('div', { class: 'tools' }, fillBtn, xBtn);
  game.board.append(tools);
  function setTool(t) { tool = t; fillBtn.classList.toggle('on', t === 1); xBtn.classList.toggle('on', t === 2); }

  function render() { cells.forEach((d, i) => { d.classList.toggle('f', st[i] === 1); d.classList.toggle('x', st[i] === 2); }); }
  function commit() {
    game.save(st); render();
    if (sol.every((v, i) => (st[i] === 1) === !!v)) { game.solve(); tools.remove(); }
  }
  Grid.paint(game, box,
    i => { const v = st[i] === tool ? 0 : tool; st[i] = v; commit(); return v; },
    (i, v) => { if (v === 0 ? st[i] === tool : st[i] !== v && (st[i] === 0 || v === 0)) { st[i] = v; commit(); } });

  game.check(() => {
    let bad = 0;
    st.forEach((v, i) => { if ((v === 1 && !sol[i]) || (v === 2 && sol[i])) { bad++; game.flash(cells[i]); } });
    return bad;
  });
  game.button('Clear', () => { if (confirm('Clear the board?')) { st.fill(0); commit(); } });
  if (game.done) tools.remove();
  render();
}
