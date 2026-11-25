/* Отрисовка игровых полей. Получает контекст ctx:
 *   game      - описание игры из Games
 *   v         - то, что видит игрок (результат view с учётом модификаторов)
 *   seat      - место игрока (0 или 1)
 *   local     - игра вдвоём за одним устройством
 *   readonly  - только просмотр (админка)
 *   send(m)   - отправить ход
 *   redraw()  - перерисовать (нужно для выбора шашки или карты)
 *   toast(t)  - короткое сообщение
 */
(function (root) {
  'use strict';
  const G = root.Games;
  const R = {};

  const SUIT = { S: '♠', H: '♥', D: '♦', C: '♣', '?': '?' };
  const RANK = { 6: '6', 7: '7', 8: '8', 9: '9', 10: '10', 11: 'В', 12: 'Д', 13: 'К', 14: 'Т' };
  const LETTERS = 'АБВГДЕЖЗИК'.split('');
  const ui = { path: null, sel: null, key: '' };

  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    if (attrs) {
      for (const k in attrs) {
        const v = attrs[k];
        if (v == null || v === false) continue;
        if (k === 'class') e.className = v;
        else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
        else e.setAttribute(k, v === true ? '' : v);
      }
    }
    for (const kid of kids.flat()) {
      if (kid == null || kid === false) continue;
      e.append(kid.nodeType ? kid : document.createTextNode(kid));
    }
    return e;
  }
  R.h = h;

  const labels = (g) => g.seatLabels || ['Игрок 1', 'Игрок 2'];
  R.labels = labels;

  /* ---------- статус ---------- */
  R.status = function (ctx) {
    const { game, v, seat } = ctx;
    const L = labels(game);
    if (v.over) {
      if (v.winner === -1) return { text: 'Ничья', tone: '' };
      if (ctx.local || ctx.readonly) return { text: 'Победа: ' + L[v.winner], tone: 'win' };
      return v.winner === seat ? { text: 'Вы победили!', tone: 'win' } : { text: 'Вы проиграли', tone: 'lose' };
    }
    if (game.id === 'bs' && v.phase === 'setup') {
      if (ctx.readonly) return { text: 'Игроки расставляют корабли', tone: '' };
      return v.ready[seat]
        ? { text: 'Ждём, пока соперник расставит корабли', tone: '' }
        : { text: 'Расставьте корабли и нажмите «Готов»', tone: 'mine' };
    }
    if (ctx.readonly) return { text: 'Ходит: ' + L[v.turn], tone: '' };
    if (ctx.local) return { text: 'Ход: ' + L[v.turn], tone: 'mine' };
    return v.turn === seat ? { text: 'Ваш ход', tone: 'mine' } : { text: 'Ход соперника', tone: '' };
  };

  R.sub = function (ctx) {
    const { game, v, seat } = ctx;
    const L = labels(game);
    if (game.id === 'reversi' && v.passed !== null && v.passed !== undefined && !v.over) return L[v.passed] + ' пропускает ход: нет доступных ходов';
    if (game.id === 'bs' && v.last && v.phase === 'play') {
      const who = ctx.readonly ? L[v.last.p] : v.last.p === seat ? 'Вы' : 'Соперник';
      const res = { miss: 'мимо', hit: 'ранил', sunk: 'потопил' }[v.last.res];
      return who + ': ' + LETTERS[v.last.c] + (v.last.r + 1) + ', ' + res;
    }
    if (game.id === 'durak' && !v.over) {
      if (ctx.readonly) return v.note || '';
      const mineTurn = v.turn === seat;
      const att = v.attacker === seat;
      if (v.phase === 'defend' && mineTurn) return 'Выберите карту, чтобы побить, или нажмите «Беру»';
      if (v.phase === 'attack' && mineTurn) return v.table.length ? 'Подкиньте карту того же достоинства или скажите «Бито»' : 'Вы атакуете: положите любую карту';
      if (v.phase === 'throw' && mineTurn) return 'Соперник берёт карты. Подкиньте ещё или закончите';
      if (v.phase === 'throw') return 'Вы берёте карты. Соперник подкидывает';
      return (att ? 'Соперник отбивается' : 'Соперник атакует') + (v.note ? '. ' + v.note : '');
    }
    return '';
  };

  /* ---------- иконки для лобби ---------- */
  R.icon = function (id) {
    const box = h('div', { class: 'mini' });
    const dot = (bg, size) => h('span', { style: `background:${bg};width:${size}px;height:${size}px` });
    if (id === 'ttt') {
      box.style.gridTemplateColumns = 'repeat(3, 24px)';
      ['✕', '', '○', '', '✕', '', '○', '', '✕'].forEach((t, i) => box.append(h('b', { style: `font:700 20px/24px var(--font-display);text-align:center;color:var(--${t === '○' ? 'p1' : 'p0'})` }, t)));
    } else if (id === 'c4') {
      box.style.gridTemplateColumns = 'repeat(7, 14px)';
      const pat = '.......|.......|...a...|..ab...|.aab.b.|aabbaab'.split('|');
      pat.forEach((row) => [...row].forEach((c) => box.append(dot(c === 'a' ? 'var(--p0)' : c === 'b' ? '#f1c84a' : 'var(--bg)', 12))));
    } else if (id === 'reversi') {
      box.style.gridTemplateColumns = 'repeat(5, 18px)';
      const pat = '.....|..a..|.abb.|..ba.|.....'.split('|');
      pat.forEach((row) => [...row].forEach((c) => box.append(h('span', { style: `width:18px;height:18px;border-radius:0;background:var(--felt);display:grid;place-items:center` }, c === '.' ? '' : dot(c === 'a' ? '#15171c' : '#f2f2ee', 13)))));
    } else if (id === 'checkers') {
      box.style.gridTemplateColumns = 'repeat(6, 15px)';
      const pat = '.b.b.b|b.b.b.|......|......|.w.w.w|w.w.w.'.split('|');
      pat.forEach((row, r) => [...row].forEach((c, cc) => box.append(h('span', { style: `width:15px;height:15px;border-radius:0;background:${(r + cc) % 2 ? '#b98a58' : '#e9d4ac'};display:grid;place-items:center` }, c === '.' ? '' : dot(c === 'w' ? '#f4efe3' : '#2a2420', 10)))));
    } else if (id === 'bs') {
      box.style.gridTemplateColumns = 'repeat(7, 14px)';
      const pat = '.......|.aaa.b.|.......|.b...a.|.b.b.a.|...b.a.|.......'.split('|');
      pat.forEach((row) => [...row].forEach((c) => box.append(h('span', { style: `width:14px;height:14px;border-radius:0;background:${c === 'a' ? '#8fa3b8' : '#1d4f7a'};display:grid;place-items:center` }, c === 'b' ? dot('#dbe9f5', 4) : ''))));
    } else {
      box.style.display = 'flex';
      [['-14deg', '♠', ''], ['0deg', '♥', 'var(--card-red)'], ['14deg', '♣', '']].forEach(([rot, s, col], i) => box.append(
        h('div', { class: 'pcard' + (col ? ' red' : ''), style: `transform:rotate(${rot});margin-left:${i ? -18 : 0}px;width:46px;height:68px` }, h('span', null, ['6', 'Т', 'К'][i]), h('span', { class: 's' }, s))));
    }
    return box;
  };

  /* ---------- крестики-нолики ---------- */
  function drawTTT(ctx) {
    const { v } = ctx;
    const grid = h('div', { class: 'grid ttt' });
    v.board.forEach((x, i) => {
      grid.append(h('button', {
        class: 'cell' + (x === 0 ? ' p0' : x === 1 ? ' p1' : '') + (v.line && v.line.includes(i) ? ' win' : ''),
        disabled: !(ctx.canMove && x === null),
        'aria-label': 'Клетка ' + (i + 1),
        onclick: () => ctx.send({ i }),
      }, x === 0 ? '✕' : x === 1 ? '○' : ''));
    });
    return h('div', { class: 'board', style: 'display:grid;place-items:center' }, grid);
  }

  /* ---------- четыре в ряд ---------- */
  function drawC4(ctx) {
    const { v } = ctx;
    const grid = h('div', { class: 'grid c4' });
    const win = new Set((v.line || []).map(([r, c]) => r * 7 + c));
    for (let r = 0; r < 6; r++) for (let c = 0; c < 7; c++) {
      const x = v.board[r][c];
      grid.append(h('button', {
        class: 'cell' + (x === 0 ? ' p0' : x === 1 ? ' p1' : '') + (win.has(r * 7 + c) ? ' win' : '') + (v.last && v.last[0] === r && v.last[1] === c ? ' last' : ''),
        disabled: !ctx.canMove,
        'aria-label': 'Столбец ' + (c + 1),
        onclick: () => ctx.send({ c }),
      }));
    }
    return h('div', { class: 'board' }, grid);
  }

  /* ---------- реверси ---------- */
  function drawReversi(ctx) {
    const { v, game } = ctx;
    const L = labels(game);
    const who = ctx.local ? v.turn : ctx.seat;
    const legal = ctx.canMove && !v.blind ? game.legal(v.board, who) : [];
    const ok = new Set(legal.map(([r, c]) => r * 8 + c));
    let n0 = 0, n1 = 0;
    v.board.forEach((row) => row.forEach((x) => { if (x === 0) n0++; else if (x === 1) n1++; }));
    const grid = h('div', { class: 'grid rev' });
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const x = v.board[r][c];
      const can = ctx.canMove && (v.blind ? x === null : ok.has(r * 8 + c));
      grid.append(h('button', {
        class: 'cell' + (v.last && v.last[0] === r && v.last[1] === c ? ' last' : ''),
        disabled: !can,
        onclick: () => ctx.send({ r, c }),
      }, x === null ? (can && !v.blind ? h('i', { class: 'hint' }) : null) : h('div', { class: 'disc p' + x })));
    }
    return h('div', { class: 'board' },
      h('div', { class: 'score' },
        h('span', null, h('i', { class: 'disc p0' }), L[0] + ': ' + (v.blind ? '?' : n0)),
        h('span', null, h('i', { class: 'disc p1' }), L[1] + ': ' + (v.blind ? '?' : n1))),
      grid);
  }

  /* ---------- шашки ---------- */
  const startsWith = (path, pre) => path.length >= pre.length && pre.every((q, i) => path[i][0] === q[0] && path[i][1] === q[1]);
  const ownerOf = (x) => (x === 'w' || x === 'W' ? 0 : x === 'b' || x === 'B' ? 1 : null);

  function drawCheckers(ctx) {
    const { v, game } = ctx;
    const who = ctx.local ? v.turn : ctx.seat;
    const flip = !ctx.local && ctx.seat === 1;
    const legal = ctx.canMove ? game.legal(v.board, who) : [];
    const pre = ui.path;
    const cands = pre ? legal.filter((m) => startsWith(m.path, pre)) : legal;
    const starts = new Set(legal.map((m) => m.path[0][0] * 8 + m.path[0][1]));
    const next = new Set();
    if (pre) cands.forEach((m) => { if (m.path.length > pre.length) next.add(m.path[pre.length][0] * 8 + m.path[pre.length][1]); });
    const chosen = new Set((pre || []).map(([r, c]) => r * 8 + c));
    const lastSet = new Set((v.last || []).map(([r, c]) => r * 8 + c));

    function click(r, c) {
      if (pre) {
        const np = pre.concat([[r, c]]);
        const cand = legal.filter((m) => startsWith(m.path, np));
        if (cand.length) {
          if (cand.some((m) => m.path.length === np.length)) { ui.path = null; ctx.send({ path: np }); }
          else { ui.path = np; ctx.redraw(); }
          return;
        }
      }
      if (ownerOf(v.board[r][c]) === who && starts.has(r * 8 + c)) ui.path = [[r, c]];
      else ui.path = null;
      ctx.redraw();
    }

    const grid = h('div', { class: 'grid chk' });
    for (let dr = 0; dr < 8; dr++) for (let dc = 0; dc < 8; dc++) {
      const r = flip ? 7 - dr : dr, c = flip ? 7 - dc : dc;
      const k = r * 8 + c;
      const x = v.board[r][c];
      const dark = (r + c) % 2 === 1;
      let cls = 'cell' + (dark ? ' dark' : '');
      if (pre) { if (chosen.has(k)) cls += ' sel'; else if (next.has(k)) cls += ' dest'; }
      else if (starts.has(k)) cls += ' can';
      if (lastSet.has(k) && !chosen.has(k)) cls += ' trail';
      const o = ownerOf(x);
      grid.append(h('button', { class: cls, disabled: !ctx.canMove || !dark, onclick: () => click(r, c), 'aria-label': 'Ряд ' + (r + 1) + ', колонка ' + (c + 1) },
        o === null ? null : h('div', { class: 'piece p' + o }, x === 'W' || x === 'B' ? '♛' : '')));
    }
    return h('div', { class: 'board' }, grid);
  }

  /* ---------- морской бой ---------- */
  function sea(cellFn) {
    const g = h('div', { class: 'sea' });
    g.append(h('div', { class: 'lab' }));
    LETTERS.forEach((l) => g.append(h('div', { class: 'lab' }, l)));
    for (let r = 0; r < 10; r++) {
      g.append(h('div', { class: 'lab' }, String(r + 1)));
      for (let c = 0; c < 10; c++) g.append(cellFn(r, c));
    }
    return g;
  }
  const MARK = ['', ' miss', ' hit', ' sunk'];

  function drawBS(ctx) {
    const { v } = ctx;
    const mine = sea((r, c) => h('div', { class: 'cell' + (v.mine[r][c] ? ' ship' : '') + MARK[v.incoming[r][c]] }));
    const mineBox = h('div', { class: 'small' }, h('h4', null, 'Ваш флот'), mine);

    if (v.phase === 'setup') {
      const rdy = v.ready[ctx.seat];
      return h('div', { class: 'bs' },
        h('div', { class: 'small', style: 'margin:0 auto;width:min(100%,460px)' }, h('h4', null, 'Ваша расстановка'), mine),
        h('div', { class: 'btns', style: 'justify-content:center' },
          h('button', { class: 'btn', disabled: ctx.readonly || rdy, onclick: () => ctx.send({ shuffle: true }) }, 'Расставить заново'),
          h('button', { class: 'btn primary', disabled: ctx.readonly || rdy, onclick: () => ctx.send({ ready: true }) }, rdy ? 'Готово' : 'Готов')));
    }

    const canFire = ctx.canMove && v.phase === 'play';
    const shots = sea((r, c) => {
      const s = v.myShots[r][c];
      const ghost = v.oppFleet && v.oppFleet[r][c] === 1 && s === 0;
      if (s === 0 && canFire) return h('button', { class: 'cell' + (ghost ? ' ghost' : ''), onclick: () => ctx.send({ fire: [r, c] }), 'aria-label': LETTERS[c] + (r + 1) });
      return h('div', { class: 'cell' + (ghost ? ' ghost' : '') + MARK[s] });
    });
    const left = (arr) => 10 - arr.length;
    return h('div', { class: 'bs' },
      h('div', { class: 'fleets' },
        h('div', null, h('h4', null, 'Поле соперника · осталось кораблей: ' + left(v.sunkOpp)), shots),
        h('div', { class: 'small' }, h('h4', null, 'Ваш флот · осталось кораблей: ' + left(v.sunkMine)), mine)));
  }

  /* ---------- дурак ---------- */
  function cardEl(c, o) {
    o = o || {};
    const back = c.s === '?';
    const cls = 'pcard' + (back ? ' back' : '') + (c.s === 'H' || c.s === 'D' ? ' red' : '') + (o.cls ? ' ' + o.cls : '');
    const kids = back ? [] : [h('span', null, RANK[c.r]), h('span', { class: 's' }, SUIT[c.s])];
    if (o.onclick || o.button) return h('button', { class: cls, disabled: o.disabled, onclick: o.onclick, 'aria-label': back ? 'Карта' : RANK[c.r] + ' ' + SUIT[c.s] }, kids);
    return h('div', { class: cls }, kids);
  }

  function drawDurak(ctx) {
    const { v, game, seat } = ctx;
    const known = !v.blind && v.trump !== '?';
    const ref = (c, i) => (c.s === '?' ? { i } : { r: c.r, s: c.s });
    const iAtt = v.attacker === seat;
    const myTurn = ctx.canMove;
    const unbeaten = v.table.map((t, i) => (t.d ? -1 : i)).filter((i) => i >= 0);

    // соперник
    const opp = h('div', { class: 'row' }, h('span', { class: 'lbl' }, 'Соперник: ' + v.oppCount));
    if (v.oppHand) v.oppHand.forEach((c) => opp.append(cardEl(c)));
    else for (let i = 0; i < v.oppCount; i++) opp.append(cardEl({ s: '?' }));

    // колода и козырь
    const stack = h('div', { class: 'stack' });
    if (v.deckCount > 0) {
      if (v.trumpCard) stack.append(cardEl(v.trumpCard, { cls: 'trump' }));
      stack.append(cardEl({ s: '?' }));
    }
    const trumpRed = v.trump === 'H' || v.trump === 'D';
    const deck = h('div', { class: 'deck' }, stack,
      h('div', null, h('div', null, 'В колоде: ' + v.deckCount),
        h('div', null, 'Козырь: ', h('span', { class: 'trumpmark', style: trumpRed ? 'color:#ff8a8a' : '' }, SUIT[v.trump] || '?'))));

    // стол
    const tableRow = h('div', { class: 'row center' });
    if (!v.table.length) tableRow.append(h('span', { class: 'lbl' }, 'Стол пуст'));
    v.table.forEach((t, i) => {
      const target = myTurn && v.phase === 'defend' && !t.d && ui.sel !== null;
      const pair = h('div', { class: 'pair' + (target ? ' target' : '') },
        target ? cardEl(t.a, { button: true, onclick: () => { const hc = v.hand[ui.sel]; ui.sel = null; ctx.send({ beat: { card: ref(hc, v.hand.indexOf(hc)), t: i } }); } }) : cardEl(t.a),
        t.d ? cardEl(t.d) : null);
      tableRow.append(pair);
    });

    // моя рука
    const hand = h('div', { class: 'row' }, h('span', { class: 'lbl' }, 'Ваши карты'));
    v.hand.forEach((c, i) => {
      let playable = false, onclick = null;
      if (myTurn && iAtt && (v.phase === 'attack' || v.phase === 'throw')) {
        playable = !known || G.durak.canAdd(v.table, v.oppCount, c);
        onclick = () => ctx.send({ attack: ref(c, i) });
      } else if (myTurn && !iAtt && v.phase === 'defend') {
        const opts = known ? unbeaten.filter((t) => G.durak.beats(c, v.table[t].a, v.trump)) : unbeaten;
        playable = known ? opts.length > 0 : true;
        onclick = () => {
          if (known && !opts.length) { ctx.toast('Эта карта ничего не бьёт'); return; }
          if (opts.length === 1) ctx.send({ beat: { card: ref(c, i), t: opts[0] } });
          else { ui.sel = ui.sel === i ? null : i; ctx.redraw(); }
        };
      }
      hand.append(cardEl(c, { button: true, disabled: !onclick, onclick, cls: (playable ? 'playable' : '') + (ui.sel === i ? ' sel' : '') }));
    });

    const btns = h('div', { class: 'btns', style: 'justify-content:center;margin-top:12px' });
    if (!ctx.readonly) {
      if (!iAtt && v.phase === 'defend') btns.append(h('button', { class: 'btn primary', disabled: !myTurn, onclick: () => ctx.send({ take: true }) }, 'Беру'));
      if (iAtt && v.phase === 'attack' && v.table.length && !unbeaten.length) btns.append(h('button', { class: 'btn primary', disabled: !myTurn, onclick: () => ctx.send({ pass: true }) }, 'Бито'));
      if (iAtt && v.phase === 'throw') btns.append(h('button', { class: 'btn primary', disabled: !myTurn, onclick: () => ctx.send({ pass: true }) }, 'Хватит подкидывать'));
    }
    const out = h('div', { class: 'board', style: 'width:min(100%,720px)' }, h('div', { class: 'table' }, opp, deck, tableRow, hand), btns);
    if (v.over && v.oppHand === null && v.oppCount) out.append(h('p', { class: 'hint-text' }, 'У соперника осталось карт: ' + v.oppCount));
    return out;
  }

  const DRAW = { ttt: drawTTT, c4: drawC4, reversi: drawReversi, checkers: drawCheckers, bs: drawBS, durak: drawDurak };

  R.draw = function (el, ctx) {
    const key = ctx.game.id + JSON.stringify(ctx.v);
    if (ui.key !== key) { ui.key = key; ui.path = null; ui.sel = null; }
    ctx.canMove = !ctx.readonly && !ctx.v.over && (ctx.local || ctx.v.turn === ctx.seat);
    ctx.redraw = () => R.draw(el, ctx);
    el.replaceChildren(DRAW[ctx.game.id](ctx));
    if (ctx.v.blind) el.append(h('p', { class: 'hint-text' }, ctx.v.selfHidden ? 'Вы спрятали игру от учителя' : 'Администратор скрыл от вас игру'));
    if (ctx.v.modNotes && ctx.v.modNotes.length) el.append(h('p', { class: 'hint-text' }, 'Включены модификаторы: ' + ctx.v.modNotes.join('; ')));
  };
  R.reset = function () { ui.path = null; ui.sel = null; ui.key = ''; };

  root.Render = R;
})(window);
