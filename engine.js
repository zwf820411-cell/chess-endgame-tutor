/* 迷你西洋棋規則引擎：FEN、合法走法、SAN 解析與產生、將軍/將殺/逼和、控制格計算
   （殘局教學用，不含王車易位） */
(function (G) {
  const FILES = 'abcdefgh';
  const sq = (f, r) => FILES[f] + (r + 1);
  const xy = s => [FILES.indexOf(s[0]), +s[1] - 1];
  const on = (f, r) => f >= 0 && f < 8 && r >= 0 && r < 8;
  const DIRS = {
    n: [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]],
    b: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
    r: [[1, 0], [-1, 0], [0, 1], [0, -1]],
  };
  DIRS.q = DIRS.b.concat(DIRS.r); DIRS.k = DIRS.q;

  function parseFEN(fen) {
    const [rows, turn, , ep] = fen.trim().split(/\s+/);
    const board = {};
    rows.split('/').forEach((row, i) => {
      let f = 0; const r = 7 - i;
      for (const ch of row) {
        if (/\d/.test(ch)) f += +ch;
        else { board[sq(f, r)] = (ch === ch.toUpperCase() ? 'w' : 'b') + ch.toLowerCase(); f++; }
      }
    });
    return { board, turn: turn || 'w', ep: ep && ep !== '-' ? ep : null };
  }
  function toFEN(p) {
    let out = [];
    for (let r = 7; r >= 0; r--) {
      let row = '', e = 0;
      for (let f = 0; f < 8; f++) {
        const pc = p.board[sq(f, r)];
        if (!pc) { e++; continue; }
        if (e) { row += e; e = 0; }
        row += pc[0] === 'w' ? pc[1].toUpperCase() : pc[1];
      }
      out.push(row + (e || ''));
    }
    return out.join('/') + ' ' + p.turn + ' - ' + (p.ep || '-') + ' 0 1';
  }
  const clone = p => ({ board: Object.assign({}, p.board), turn: p.turn, ep: p.ep });

  // 某方「攻擊」的所有格子（用來判斷將軍與王的活動範圍）
  function attacks(p, color, ignore) {
    const set = new Set();
    for (const s in p.board) {
      const pc = p.board[s]; if (pc[0] !== color) continue;
      const [f, r] = xy(s), t = pc[1];
      if (t === 'p') { const d = color === 'w' ? 1 : -1; [[-1, d], [1, d]].forEach(([a, b]) => on(f + a, r + b) && set.add(sq(f + a, r + b))); continue; }
      const slide = t === 'b' || t === 'r' || t === 'q';
      for (const [a, b] of DIRS[t]) {
        let x = f + a, y = r + b;
        while (on(x, y)) {
          const to = sq(x, y); set.add(to);
          if (!slide) break;
          if (p.board[to] && to !== ignore) break; // ignore：讓被將的王「透視」出它身後的格子也被攻擊
          x += a; y += b;
        }
      }
    }
    return set;
  }
  const kingSq = (p, c) => Object.keys(p.board).find(s => p.board[s] === c + 'k');
  const inCheck = (p, c) => { const k = kingSq(p, c); return !!k && attacks(p, c === 'w' ? 'b' : 'w').has(k); };

  function pseudo(p) {
    const ms = [], c = p.turn;
    for (const s in p.board) {
      const pc = p.board[s]; if (pc[0] !== c) continue;
      const [f, r] = xy(s), t = pc[1];
      if (t === 'p') {
        const d = c === 'w' ? 1 : -1, start = c === 'w' ? 1 : 6, last = c === 'w' ? 7 : 0;
        const push = (to, cap) => {
          if (+to[1] - 1 === last) 'qrbn'.split('').forEach(pr => ms.push({ from: s, to, piece: 'p', cap, promo: pr }));
          else ms.push({ from: s, to, piece: 'p', cap });
        };
        if (on(f, r + d) && !p.board[sq(f, r + d)]) {
          push(sq(f, r + d));
          if (r === start && !p.board[sq(f, r + 2 * d)]) ms.push({ from: s, to: sq(f, r + 2 * d), piece: 'p', dbl: true });
        }
        for (const a of [-1, 1]) {
          if (!on(f + a, r + d)) continue;
          const to = sq(f + a, r + d), tp = p.board[to];
          if (tp && tp[0] !== c) push(to, tp);
          else if (to === p.ep) ms.push({ from: s, to, piece: 'p', cap: (c === 'w' ? 'b' : 'w') + 'p', epCap: true });
        }
        continue;
      }
      const slide = t === 'b' || t === 'r' || t === 'q';
      for (const [a, b] of DIRS[t]) {
        let x = f + a, y = r + b;
        while (on(x, y)) {
          const to = sq(x, y), tp = p.board[to];
          if (tp && tp[0] === c) break;
          ms.push({ from: s, to, piece: t, cap: tp });
          if (tp || !slide) break;
          x += a; y += b;
        }
      }
    }
    return ms;
  }
  function make(p, m) {
    const n = clone(p), pc = n.board[m.from];
    delete n.board[m.from];
    if (m.epCap) delete n.board[m.to[0] + m.from[1]];
    n.board[m.to] = m.promo ? pc[0] + m.promo : pc;
    n.ep = m.dbl ? m.from[0] + ((+m.from[1] + +m.to[1]) / 2) : null;
    n.turn = p.turn === 'w' ? 'b' : 'w';
    return n;
  }
  function legal(p) { return pseudo(p).filter(m => !inCheck(make(p, m), p.turn)); }
  function status(p) {
    const L = legal(p), chk = inCheck(p, p.turn);
    if (!L.length) return chk ? 'mate' : 'stalemate';
    return chk ? 'check' : 'normal';
  }
  function san(p, m) {
    let s;
    if (m.piece === 'p') s = (m.cap ? m.from[0] + 'x' : '') + m.to + (m.promo ? '=' + m.promo.toUpperCase() : '');
    else {
      const others = legal(p).filter(o => o.piece === m.piece && o.to === m.to && o.from !== m.from);
      let dis = '';
      if (others.length) {
        if (!others.some(o => o.from[0] === m.from[0])) dis = m.from[0];
        else if (!others.some(o => o.from[1] === m.from[1])) dis = m.from[1];
        else dis = m.from;
      }
      s = m.piece.toUpperCase() + dis + (m.cap ? 'x' : '') + m.to;
    }
    const st = status(make(p, m));
    return s + (st === 'mate' ? '#' : st === 'check' ? '+' : '');
  }
  // 解析 SAN：容忍書上常見錯字（l→1、中文棋子名、多餘的 +/#、!?）
  const ZH = { '王': 'K', '后': 'Q', '車': 'R', '车': 'R', '象': 'B', '馬': 'N', '马': 'N', '兵': '' };
  function cleanSAN(t) {
    return t.replace(/[王后車车象馬马兵]/g, c => ZH[c]).replace(/[!?+#]/g, '').replace(/^0-0/, 'O-O').trim();
  }
  function parseSAN(p, text) {
    const t = cleanSAN(text);
    const mm = t.match(/^([KQRBN])?([a-h])?([1-8])?x?([a-h][1-8])(?:=?([QRBNqrbn]))?$/);
    if (!mm) return { error: '看不懂這步的寫法：「' + text + '」' };
    const piece = (mm[1] || 'p').toLowerCase(), ff = mm[2], fr = mm[3], to = mm[4], pr = mm[5] && mm[5].toLowerCase();
    const cands = legal(p).filter(m => m.piece === piece && m.to === to && (!ff || m.from[0] === ff) && (!fr || m.from[1] === fr) && (!m.promo || m.promo === (pr || 'q')));
    if (cands.length === 1) return { move: cands[0] };
    if (cands.length > 1) return { error: '「' + text + '」不明確：有 ' + cands.length + ' 個棋子都能走到 ' + to };
    const any = pseudo(p).some(m => m.piece === piece && m.to === to);
    return { error: any ? '「' + text + '」會讓自己的王被將（不合法）' : '「' + text + '」在這個局面走不到（' + (p.turn === 'w' ? '白' : '黑') + '方沒有棋子能這樣走）' };
  }
  // 把一行棋譜文字切成著法（去掉回合數、括號內變著另外處理）
  function tokenize(line) {
    return line.replace(/\d+\.(\.\.)?/g, ' ').replace(/…|\.{3}/g, ' ').split(/\s+/).map(s => s.trim()).filter(s => s && !/^(将杀|將殺|#)$/.test(s));
  }
  // 驗證整行：回傳每一步的結果
  function playLine(fen, line) {
    let p = parseFEN(fen); const out = [];
    for (const tok of (Array.isArray(line) ? line : tokenize(line))) {
      const r = parseSAN(p, tok);
      if (r.error) { out.push({ tok, ok: false, error: r.error, fen: toFEN(p) }); return { ok: false, steps: out, pos: p }; }
      const s = san(p, r.move); p = make(p, r.move);
      out.push({ tok, ok: true, san: s, move: r.move, fen: toFEN(p), status: status(p) });
    }
    return { ok: true, steps: out, pos: p };
  }
  // 王的「盒子」：某方王目前能合法走到的格子
  function kingZone(p, c) {
    const k = kingSq(p, c); if (!k) return [];
    const q = clone(p); q.turn = c;
    return legal(q).filter(m => m.from === k).map(m => m.to);
  }
  function validatePosition(p) {
    const errs = [];
    const wk = Object.values(p.board).filter(x => x === 'wk').length, bk = Object.values(p.board).filter(x => x === 'bk').length;
    if (wk !== 1) errs.push('白王數量 = ' + wk);
    if (bk !== 1) errs.push('黑王數量 = ' + bk);
    for (const s in p.board) if (p.board[s][1] === 'p' && (s[1] === '1' || s[1] === '8')) errs.push('兵不能在第 1/8 橫線：' + s);
    if (wk === 1 && bk === 1 && inCheck(p, p.turn === 'w' ? 'b' : 'w')) errs.push('不該走棋的一方正被將軍（輪到誰走可能讀錯）');
    return errs;
  }
  G.Chess = { parseFEN, toFEN, legal, make, san, parseSAN, playLine, tokenize, status, inCheck, attacks, kingSq, kingZone, validatePosition, xy, sq, FILES };
})(typeof window !== 'undefined' ? window : globalThis);
