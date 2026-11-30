/* 棋盤元件：chess.com 預設外觀（綠色棋盤 + Neo 棋子）
   棋子圖從 chess.com 的圖庫載入；離線時自動改用內建的備用棋子 */
(function (G) {
  const PIECE_URL = t => 'https://images.chesscomfiles.com/chess-themes/pieces/neo/150/' + t + '.png';
  const GLYPH = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
  const LIGHT = '#ebecd0', DARK = '#739552';

  function pieceEl(code) {
    const d = document.createElement('div');
    d.className = 'pc';
    const img = new Image();
    img.src = PIECE_URL(code); img.alt = code; img.draggable = false;
    img.onerror = () => { d.textContent = GLYPH[code[1]]; d.classList.add('glyph', code[0] === 'w' ? 'gw' : 'gb'); img.remove(); };
    d.appendChild(img);
    return d;
  }

  function Board(el, opts) {
    opts = opts || {};
    const self = this;
    this.el = el; this.flip = !!opts.flip; this.onMove = opts.onMove; this.onSquare = opts.onSquare;
    this.pos = null; this.sel = null; this.marks = {}; this.last = null; this.interactive = false; this.color = 'w';
    el.classList.add('cb');
    el.innerHTML = '';
    this.cells = {};
    for (let i = 0; i < 64; i++) {
      const c = document.createElement('div'); c.className = 'sq'; el.appendChild(c);
    }
    this.layout();
    // 點擊 / 拖曳
    let drag = null, tapTo = null;
    el.addEventListener('pointerdown', e => {
      const s = self.sqAt(e); if (!s) return;
      if (self.onSquare) { self.onSquare(s, e); return; }
      if (!self.interactive) return;
      const pc = self.pos.board[s];
      if (self.sel && (self.targets || []).includes(s)) { tapTo = { from: self.sel, to: s }; return; }
      if (pc && pc[0] === self.color) {
        self.select(s);
        const node = self.cells[s].querySelector('.pc');
        if (node) { drag = { from: s, node, x: e.clientX, y: e.clientY, moved: false }; el.setPointerCapture(e.pointerId); }
      } else self.select(null);
    });
    el.addEventListener('pointercancel', () => { tapTo = null; if (drag) { drag.node.style.transform = ''; drag.node.style.zIndex = ''; drag = null; } });
    el.addEventListener('pointermove', e => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
      if (drag.moved) { drag.node.style.transform = `translate(${dx}px,${dy}px) scale(1.12)`; drag.node.style.zIndex = 9; }
    });
    el.addEventListener('pointerup', e => {
      if (tapTo) { const t = tapTo; tapTo = null; if (self.sqAt(e) === t.to && self.interactive) self.tryMove(t.from, t.to); return; }
      if (!drag) return;
      const d = drag; drag = null;
      d.node.style.transform = ''; d.node.style.zIndex = '';
      if (!d.moved) return;
      const s = self.sqAt(e);
      if (s && s !== d.from && self.targets.includes(s)) self.tryMove(d.from, s, true);
    });
  }
  Board.prototype.sqAt = function (e) {
    const r = this.el.getBoundingClientRect();
    const f = Math.floor((e.clientX - r.left) / r.width * 8), rk = Math.floor((e.clientY - r.top) / r.height * 8);
    if (f < 0 || f > 7 || rk < 0 || rk > 7) return null;
    return this.flip ? Chess.FILES[7 - f] + (rk + 1) : Chess.FILES[f] + (8 - rk);
  };
  Board.prototype.layout = function () {
    const kids = this.el.children; this.cells = {};
    for (let i = 0; i < 64; i++) {
      const rk = Math.floor(i / 8), f = i % 8;
      const s = this.flip ? Chess.FILES[7 - f] + (rk + 1) : Chess.FILES[f] + (8 - rk);
      const c = kids[i]; c.dataset.sq = s;
      const [x, y] = Chess.xy(s);
      const light = (x + y) % 2 === 1;
      c.style.background = light ? LIGHT : DARK;
      c.dataset.light = light ? 1 : 0;
      c.innerHTML = '';
      // chess.com 的座標：左邊一欄放數字、最下面一排放字母
      if (f === 0) { const n = document.createElement('span'); n.className = 'cr rk'; n.textContent = s[1]; n.style.color = light ? DARK : LIGHT; c.appendChild(n); }
      if (rk === 7) { const n = document.createElement('span'); n.className = 'cr fl'; n.textContent = s[0]; n.style.color = light ? DARK : LIGHT; c.appendChild(n); }
      this.cells[s] = c;
    }
  };
  Board.prototype.set = function (pos, last) {
    this._tok = (this._tok || 0) + 1;
    this.pos = pos; this.last = last || null; this.sel = null; this.targets = [];
    this.render();
  };
  Board.prototype.render = function () {
    for (const s in this.cells) {
      const c = this.cells[s];
      c.querySelectorAll('.pc,.dot,.hl,.mk').forEach(n => n.remove());
      const hl = (this.last && (this.last.from === s || this.last.to === s)) || this.sel === s;
      if (hl) { const h = document.createElement('div'); h.className = 'hl'; c.appendChild(h); }
      const m = this.marks[s];
      if (m) { const k = document.createElement('div'); k.className = 'mk ' + m; c.appendChild(k); }
      const pc = this.pos && this.pos.board[s];
      if (pc) c.appendChild(this.cachedPiece(pc));
      if ((this.targets || []).includes(s)) { const d = document.createElement('div'); d.className = pc ? 'dot cap' : 'dot'; c.appendChild(d); }
    }
  };
  Board.prototype.cachedPiece = function (code) { return pieceEl(code); };
  Board.prototype.select = function (s) {
    this.sel = s;
    this.targets = s ? Chess.legal(this.pos).filter(m => m.from === s).map(m => m.to) : [];
    this.render();
  };
  Board.prototype.tryMove = function (from, to) {
    const m = Chess.legal(this.pos).filter(x => x.from === from && x.to === to);
    if (!m.length) return;
    const mv = m.find(x => !x.promo || x.promo === 'q') || m[0];
    this.select(null);
    if (this.onMove) this.onMove(mv);
  };
  // 書上的標註：虛線、叉叉（淺紅格，同 chess.com 標記顏色）、數字
  Board.prototype.setAnn = function (ann) {
    this.ann = ann || null;
    let svg = this.el.querySelector('svg.ann');
    if (!ann) { if (svg) svg.remove(); return; }
    if (!svg) { svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'ann'); svg.setAttribute('viewBox', '0 0 8 8'); svg.setAttribute('preserveAspectRatio', 'none'); this.el.appendChild(svg); }
    const fl = this.flip, X = x => fl ? 8 - x : x, Y = y => fl ? y : 8 - y;
    const sqXY = s => { const [f, r] = Chess.xy(s); return [X(f + 0.5), Y(r + 0.5)]; };
    let h = '';
    (ann.x || []).forEach(s => { const [cx, cy] = sqXY(s); h += `<rect x="${cx - .5}" y="${cy - .5}" width="1" height="1" fill="rgb(235,97,80)" fill-opacity=".8"/>`; });
    (ann.lines || []).forEach(([a, b, c, d]) => { h += `<line x1="${X(a)}" y1="${Y(b)}" x2="${X(c)}" y2="${Y(d)}" stroke="#2b2b2b" stroke-opacity=".75" stroke-width=".085" stroke-dasharray=".26 .16" stroke-linecap="butt"/>`; });
    Object.entries(ann.n || {}).forEach(([s, t]) => { const [cx, cy] = sqXY(s); h += `<text x="${cx}" y="${cy + .26}" text-anchor="middle" font-size=".72" font-weight="900" font-family="Nunito,sans-serif" fill="#2b2b2b" fill-opacity=".7">${t}</text>`; });
    svg.innerHTML = h;
  };
  Board.prototype.setMarks = function (marks) { this.marks = marks || {}; this.render(); };
  Board.prototype.setFlip = function (f) { this.flip = f; this.layout(); this.render(); if (this.ann) this.setAnn(this.ann); };
  // 動畫：把棋子從 from 滑到 to
  Board.prototype.animate = function (mv, newPos, ms) {
    ms = ms || 220;
    const a = this.cells[mv.from], b = this.cells[mv.to];
    const node = a && a.querySelector('.pc');
    if (!node || matchMedia('(prefers-reduced-motion: reduce)').matches) { this.set(newPos, mv); return Promise.resolve(); }
    const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
    node.style.transition = `transform ${ms}ms ease`; node.style.zIndex = 9;
    node.style.transform = `translate(${rb.left - ra.left}px,${rb.top - ra.top}px)`;
    const tok = this._tok = (this._tok || 0) + 1;
    return new Promise(res => setTimeout(() => { if (this._tok === tok) this.set(newPos, mv); res(); }, ms));
  };
  G.Board = Board; G.pieceEl = pieceEl; G.PIECE_URL = PIECE_URL;
  G.BOARD_CSS = `
  .cb{display:grid;grid-template-columns:repeat(8,1fr);grid-template-rows:repeat(8,1fr);aspect-ratio:1;width:100%;border-radius:6px;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none;position:relative}
  .cb svg.ann{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1}
  .cb .sq{position:relative;container-type:size}
  .cb .pc{position:absolute;inset:0;display:grid;place-items:center;cursor:pointer;z-index:2}
  .cb .pc img{width:100%;height:100%;pointer-events:none}
  .cb .pc.glyph{font-size:82cqh;line-height:1}
  .cb .pc.gw{color:#fff;text-shadow:0 0 2px #000,0 1px 2px #000}
  .cb .pc.gb{color:#222;text-shadow:0 0 1px #fff}
  .cb .hl{position:absolute;inset:0;background:rgba(255,255,51,.5)}
  .cb .dot{position:absolute;inset:34%;border-radius:50%;background:rgba(0,0,0,.14);z-index:3;pointer-events:none}
  .cb .dot.cap{inset:0;background:none;border:6px solid rgba(0,0,0,.14);border-radius:50%}
  .cb .cr{position:absolute;font:700 clamp(9px,1.6vw,13px)/1 system-ui,sans-serif;z-index:1;pointer-events:none}
  .cb .cr.rk{top:3px;left:3px}.cb .cr.fl{bottom:2px;right:4px}
  .cb .mk{position:absolute;inset:0;z-index:1;pointer-events:none}
  .cb .mk.zone::after{content:"";position:absolute;inset:36%;border-radius:50%;background:#58cc02;box-shadow:0 0 0 3px rgba(255,255,255,.8)}
  .cb .mk.wall{background:rgba(255,75,75,.22)}
  .cb .mk.hint{box-shadow:inset 0 0 0 4px #1cb0f6}
  .cb .mk.bad{background:rgba(255,75,75,.55)}
  .cb .mk.good{background:rgba(88,204,2,.45)}
  `;
})(window);
