/* Логика игр. Чистые функции без DOM: работает и в браузере, и в Node.
 *
 * Каждая игра описывается объектом:
 *   id, title, blurb, rules, seatLabels  - тексты для интерфейса
 *   init()                - начальное состояние (JSON-совместимое)
 *   move(state, p, move)  - применяет ход игрока p; возвращает строку с ошибкой или null
 *   view(state, p)        - то, что видит игрок p (скрывает чужие карты и корабли)
 * В состоянии всегда есть: turn (чей ход), over (партия закончена),
 * winner (null - идёт, -1 - ничья, 0/1 - победитель).
 */
(function (root) {
  'use strict';

  const rnd = (n) => Math.floor(Math.random() * n);
  const shuffle = (a) => {
    for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  const int = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
  const G = {};

  /* ---------- Крестики-нолики ---------- */
  const TTT_LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  G.ttt = {
    id: 'ttt',
    title: 'Крестики-нолики',
    blurb: 'Классика 3×3. Три в ряд побеждают.',
    rules: 'Игроки по очереди ставят свой знак в пустую клетку. Побеждает тот, кто первым выстроит три знака в ряд: по горизонтали, вертикали или диагонали.',
    seatLabels: ['Крестики', 'Нолики'],
    init() { return { board: Array(9).fill(null), turn: 0, over: false, winner: null, line: null }; },
    move(s, p, m) {
      if (s.over) return 'Партия окончена';
      if (s.turn !== p) return 'Сейчас не ваш ход';
      if (!m || !int(m.i, 0, 8) || s.board[m.i] !== null) return 'Клетка занята';
      s.board[m.i] = p;
      for (const l of TTT_LINES) {
        if (l.every((k) => s.board[k] === p)) { s.over = true; s.winner = p; s.line = l; return null; }
      }
      if (s.board.every((x) => x !== null)) { s.over = true; s.winner = -1; return null; }
      s.turn = 1 - p;
      return null;
    },
    view(s) { return s; },
  };

  /* ---------- Четыре в ряд ---------- */
  function c4Line(b, r, c, p) {
    for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
      const cells = [[r, c]];
      for (const sg of [1, -1]) {
        let y = r + dr * sg, x = c + dc * sg;
        while (y >= 0 && y < 6 && x >= 0 && x < 7 && b[y][x] === p) { cells.push([y, x]); y += dr * sg; x += dc * sg; }
      }
      if (cells.length >= 4) return cells;
    }
    return null;
  }
  G.c4 = {
    id: 'c4',
    title: 'Четыре в ряд',
    blurb: 'Роняйте фишки в столбцы и соберите четыре подряд.',
    rules: 'Бросайте фишки в столбцы: они падают на самое нижнее свободное место. Выигрывает тот, кто первым соберёт четыре своих фишки подряд по горизонтали, вертикали или диагонали.',
    seatLabels: ['Красные', 'Жёлтые'],
    seatColors: ['var(--p0)', '#f1c84a'],
    init() {
      return { board: Array.from({ length: 6 }, () => Array(7).fill(null)), turn: 0, over: false, winner: null, line: null, last: null };
    },
    move(s, p, m) {
      if (s.over) return 'Партия окончена';
      if (s.turn !== p) return 'Сейчас не ваш ход';
      if (!m || !int(m.c, 0, 6)) return 'Неверный столбец';
      let r = 5;
      while (r >= 0 && s.board[r][m.c] !== null) r--;
      if (r < 0) return 'Столбец заполнен';
      s.board[r][m.c] = p;
      s.last = [r, m.c];
      const line = c4Line(s.board, r, m.c, p);
      if (line) { s.over = true; s.winner = p; s.line = line; return null; }
      if (s.board[0].every((x) => x !== null)) { s.over = true; s.winner = -1; return null; }
      s.turn = 1 - p;
      return null;
    },
    view(s) { return s; },
  };

  /* ---------- Реверси ---------- */
  const RD = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
  function rFlips(b, r, c, p) {
    if (b[r][c] !== null) return [];
    const out = [];
    for (const [dr, dc] of RD) {
      let y = r + dr, x = c + dc;
      const line = [];
      while (y >= 0 && y < 8 && x >= 0 && x < 8 && b[y][x] === 1 - p) { line.push([y, x]); y += dr; x += dc; }
      if (line.length && y >= 0 && y < 8 && x >= 0 && x < 8 && b[y][x] === p) out.push(...line);
    }
    return out;
  }
  function rLegal(b, p) {
    const m = [];
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (rFlips(b, r, c, p).length) m.push([r, c]);
    return m;
  }
  G.reversi = {
    id: 'reversi',
    title: 'Реверси',
    blurb: 'Зажимайте фишки соперника и перекрашивайте их.',
    rules: 'Поставьте фишку так, чтобы зажать ряд фишек соперника между новой и своей. Зажатые фишки меняют цвет. Ходить можно только туда, где что-то переворачивается. Если ходов нет, ход переходит к сопернику. В конце выигрывает тот, у кого больше фишек.',
    seatLabels: ['Чёрные', 'Белые'],
    seatColors: ['#15171c', '#f2f2ee'],
    legal: rLegal,
    init() {
      const b = Array.from({ length: 8 }, () => Array(8).fill(null));
      b[3][3] = 1; b[4][4] = 1; b[3][4] = 0; b[4][3] = 0;
      return { board: b, turn: 0, over: false, winner: null, last: null, passed: null };
    },
    move(s, p, m) {
      if (s.over) return 'Партия окончена';
      if (s.turn !== p) return 'Сейчас не ваш ход';
      if (!m || !int(m.r, 0, 7) || !int(m.c, 0, 7)) return 'Неверная клетка';
      const flips = rFlips(s.board, m.r, m.c, p);
      if (!flips.length) return 'Сюда ходить нельзя: ничего не переворачивается';
      s.board[m.r][m.c] = p;
      for (const [y, x] of flips) s.board[y][x] = p;
      s.last = [m.r, m.c];
      s.passed = null;
      if (rLegal(s.board, 1 - p).length) s.turn = 1 - p;
      else if (rLegal(s.board, p).length) { s.turn = p; s.passed = 1 - p; }
      else {
        s.over = true;
        let n0 = 0, n1 = 0;
        for (const row of s.board) for (const x of row) { if (x === 0) n0++; else if (x === 1) n1++; }
        s.winner = n0 > n1 ? 0 : n1 > n0 ? 1 : -1;
      }
      return null;
    },
    view(s) { return s; },
  };

  /* ---------- Русские шашки ---------- */
  const CD = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const cIn = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
  const cOwner = (x) => (x === 'w' || x === 'W' ? 0 : x === 'b' || x === 'B' ? 1 : null);
  const cKing = (x) => x === 'W' || x === 'B';
  const promoRow = (p) => (p === 0 ? 0 : 7);

  // Возможные взятия из клетки (r, c). capset - уже побитые (их нельзя бить дважды и через них нельзя прыгать).
  function capOptions(b, r, c, king, p, capset) {
    const opts = [];
    for (const [dr, dc] of CD) {
      let y = r + dr, x = c + dc;
      if (king) while (cIn(y, x) && !b[y][x]) { y += dr; x += dc; }
      if (!cIn(y, x)) continue;
      const piece = b[y][x];
      if (!piece || cOwner(piece) === p || capset.has(y * 8 + x)) continue;
      const lands = [];
      let ly = y + dr, lx = x + dc;
      while (cIn(ly, lx) && !b[ly][lx]) {
        lands.push([ly, lx]);
        if (!king) break;
        ly += dr; lx += dc;
      }
      if (lands.length) opts.push({ cap: [y, x], lands });
    }
    return opts;
  }

  function capSeqs(board, r, c) {
    const piece = board[r][c];
    const p = cOwner(piece);
    const b = board.map((row) => row.slice());
    b[r][c] = null; // шашка покинула своё поле
    const res = [];
    (function dfs(y, x, king, path, caps, capset) {
      const opts = capOptions(b, y, x, king, p, capset);
      if (!opts.length) {
        if (path.length > 1) res.push({ path, captured: caps, king });
        return;
      }
      for (const o of opts) {
        const ns = new Set(capset);
        ns.add(o.cap[0] * 8 + o.cap[1]);
        let cand = o.lands.map((l) => ({ l, k: king || l[0] === promoRow(p) }));
        // Если с какого-то поля приземления можно бить дальше, выбирать нужно такие поля.
        const cont = cand.filter((q) => capOptions(b, q.l[0], q.l[1], q.k, p, ns).length > 0);
        if (cont.length) cand = cont;
        for (const q of cand) dfs(q.l[0], q.l[1], q.k, path.concat([q.l]), caps.concat([o.cap]), ns);
      }
    })(r, c, cKing(piece), [[r, c]], [], new Set());
    return res;
  }

  function cLegal(board, p) {
    const caps = [];
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      if (cOwner(board[r][c]) === p) caps.push(...capSeqs(board, r, c));
    }
    if (caps.length) return caps;
    const simple = [];
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const x = board[r][c];
      if (cOwner(x) !== p) continue;
      const king = cKing(x);
      for (const [dr, dc] of CD) {
        if (!king && dr !== (p === 0 ? -1 : 1)) continue;
        let y = r + dr, z = c + dc;
        while (cIn(y, z) && !board[y][z]) {
          simple.push({ path: [[r, c], [y, z]], captured: [], king: king || y === promoRow(p) });
          if (!king) break;
          y += dr; z += dc;
        }
      }
    }
    return simple;
  }

  G.checkers = {
    id: 'checkers',
    title: 'Шашки',
    blurb: 'Русские шашки: бить обязательно, дамки летают.',
    rules: 'Русские шашки. Простая шашка ходит вперёд по диагонали на одну клетку, а бьёт и вперёд, и назад. Дойдя до последнего ряда, она становится дамкой и ходит по диагонали на любое расстояние. Бить обязательно, а серию взятий нужно довести до конца. Проигрывает тот, у кого не осталось ходов.',
    seatLabels: ['Белые', 'Чёрные'],
    seatColors: ['#f4efe3', '#2a2420'],
    legal: cLegal,
    init() {
      const b = Array.from({ length: 8 }, () => Array(8).fill(null));
      for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
        if ((r + c) % 2 === 1) { if (r < 3) b[r][c] = 'b'; else if (r > 4) b[r][c] = 'w'; }
      }
      return { board: b, turn: 0, over: false, winner: null, last: null, quiet: 0 };
    },
    move(s, p, m) {
      if (s.over) return 'Партия окончена';
      if (s.turn !== p) return 'Сейчас не ваш ход';
      if (!m || !Array.isArray(m.path)) return 'Неверный ход';
      const key = JSON.stringify(m.path);
      const mv = cLegal(s.board, p).find((x) => JSON.stringify(x.path) === key);
      if (!mv) return 'Так ходить нельзя';
      const [fr, fc] = mv.path[0];
      const [tr, tc] = mv.path[mv.path.length - 1];
      const piece = s.board[fr][fc];
      s.board[fr][fc] = null;
      for (const [r, c] of mv.captured) s.board[r][c] = null;
      s.board[tr][tc] = mv.king ? (p === 0 ? 'W' : 'B') : piece;
      s.last = mv.path;
      if (mv.captured.length || !cKing(piece)) s.quiet = 0; else s.quiet++;
      s.turn = 1 - p;
      if (!cLegal(s.board, 1 - p).length) { s.over = true; s.winner = p; }
      else if (s.quiet >= 30) { s.over = true; s.winner = -1; }
      return null;
    },
    view(s) { return s; },
  };

  /* ---------- Морской бой ---------- */
  const BS_SHIPS = [4, 3, 3, 2, 2, 2, 1, 1, 1, 1];
  function bsPlace() {
    for (let attempt = 0; attempt < 500; attempt++) {
      const occ = Array.from({ length: 10 }, () => Array(10).fill(0));
      const ships = [];
      let ok = true;
      for (const size of BS_SHIPS) {
        let placed = false;
        for (let t = 0; t < 200 && !placed; t++) {
          const horiz = rnd(2) === 0;
          const r = rnd(horiz ? 10 : 11 - size), c = rnd(horiz ? 11 - size : 10);
          const cells = [];
          for (let k = 0; k < size; k++) cells.push(horiz ? [r, c + k] : [r + k, c]);
          let free = true;
          for (const [y, x] of cells) {
            for (let dy = -1; dy <= 1 && free; dy++) for (let dx = -1; dx <= 1; dx++) {
              const yy = y + dy, xx = x + dx;
              if (yy >= 0 && yy < 10 && xx >= 0 && xx < 10 && occ[yy][xx]) { free = false; break; }
            }
            if (!free) break;
          }
          if (free) { cells.forEach(([y, x]) => { occ[y][x] = 1; }); ships.push({ cells, hits: 0 }); placed = true; }
        }
        if (!placed) { ok = false; break; }
      }
      if (ok) return ships;
    }
    throw new Error('Не удалось расставить корабли');
  }
  const bsGrid = (ships) => {
    const g = Array.from({ length: 10 }, () => Array(10).fill(0));
    ships.forEach((sh) => sh.cells.forEach(([y, x]) => { g[y][x] = 1; }));
    return g;
  };
  const bsSunk = (ships) => ships.filter((sh) => sh.hits >= sh.cells.length).map((sh) => sh.cells.length);

  G.bs = {
    id: 'bs',
    title: 'Морской бой',
    blurb: 'Скрытые флоты 10×10. Попал, стреляй ещё.',
    rules: 'Корабли не касаются друг друга, даже углами. Нажмите «Расставить заново», пока расстановка не понравится, затем «Готов». Стреляйте по очереди; попали, значит, стреляете ещё раз. Когда корабль потоплен, клетки вокруг него отмечаются сами. Выигрывает тот, кто первым потопит все 10 кораблей соперника.',
    seatLabels: ['Игрок 1', 'Игрок 2'],
    free: (m) => !!(m && (m.shuffle || m.ready)), // разрешены ещё до прихода соперника
    init() {
      const mk = () => Array.from({ length: 10 }, () => Array(10).fill(0));
      return {
        phase: 'setup', fleets: [bsPlace(), bsPlace()], ready: [false, false],
        shots: [mk(), mk()], turn: 0, over: false, winner: null, last: null,
      };
    },
    move(s, p, m) {
      if (s.over) return 'Партия окончена';
      if (!m) return 'Неверный ход';
      if (s.phase === 'setup') {
        if (m.shuffle) {
          if (s.ready[p]) return 'Вы уже нажали «Готов»';
          s.fleets[p] = bsPlace();
          return null;
        }
        if (m.ready) {
          s.ready[p] = true;
          if (s.ready[0] && s.ready[1]) { s.phase = 'play'; s.turn = 0; }
          return null;
        }
        return 'Сначала расставьте корабли и нажмите «Готов»';
      }
      if (!Array.isArray(m.fire)) return 'Неверный ход';
      if (s.turn !== p) return 'Сейчас не ваш ход';
      const [r, c] = m.fire;
      if (!int(r, 0, 9) || !int(c, 0, 9)) return 'Неверная клетка';
      if (s.shots[p][r][c] !== 0) return 'Сюда уже стреляли';
      const opp = 1 - p;
      const ship = s.fleets[opp].find((sh) => sh.cells.some(([y, x]) => y === r && x === c));
      if (!ship) { s.shots[p][r][c] = 1; s.turn = opp; s.last = { p, r, c, res: 'miss' }; return null; }
      ship.hits++;
      s.shots[p][r][c] = 2;
      s.last = { p, r, c, res: 'hit' };
      if (ship.hits >= ship.cells.length) {
        s.last.res = 'sunk';
        ship.cells.forEach(([y, x]) => { s.shots[p][y][x] = 3; });
        for (const [y, x] of ship.cells) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const yy = y + dy, xx = x + dx;
          if (yy >= 0 && yy < 10 && xx >= 0 && xx < 10 && s.shots[p][yy][xx] === 0) s.shots[p][yy][xx] = 1;
        }
        if (s.fleets[opp].every((sh) => sh.hits >= sh.cells.length)) { s.over = true; s.winner = p; }
      }
      return null;
    },
    view(s, p) {
      const o = 1 - p;
      return {
        phase: s.phase, turn: s.turn, over: s.over, winner: s.winner, last: s.last, ready: s.ready.slice(),
        mine: bsGrid(s.fleets[p]), incoming: s.shots[o], myShots: s.shots[p],
        sunkOpp: bsSunk(s.fleets[o]), sunkMine: bsSunk(s.fleets[p]),
        oppFleet: s.over ? bsGrid(s.fleets[o]) : null,
      };
    },
  };

  /* ---------- Дурак (подкидной, двое) ---------- */
  const dkBeats = (d, a, trump) => (d.s === a.s && d.r > a.r) || (d.s === trump && a.s !== trump);
  const dkUnbeaten = (table) => table.filter((t) => !t.d).length;
  function dkCanAdd(table, defLen, card) {
    if (table.length >= 6) return false;
    if (dkUnbeaten(table) + 1 > defLen) return false;
    if (!table.length) return true;
    return table.some((t) => t.a.r === card.r || (t.d && t.d.r === card.r));
  }
    // Карта задаётся либо значением {r, s}, либо индексом в руке {i} (так ходит игрок, у которого карты скрыты).
const handIdx = (hand, ref) => {
  if (!ref) return -1;
  if (ref.r === undefined && Number.isInteger(ref.i)) return ref.i >= 0 && ref.i < hand.length ? ref.i : -1;
  return hand.findIndex((x) => x.r === ref.r && x.s === ref.s);
};

  function dkEndRound(s, took) {
    const att = s.attacker, def = 1 - att;
    if (took) for (const t of s.table) { s.hands[def].push(t.a); if (t.d) s.hands[def].push(t.d); }
    s.table = [];
    for (const p of [att, def]) while (s.hands[p].length < 6 && s.deck.length) s.hands[p].push(s.deck.pop());
    s.round++;
    s.note = took ? 'Карты взяты' : 'Бито';
    if (!s.deck.length) {
      const e0 = !s.hands[0].length, e1 = !s.hands[1].length;
      if (e0 && e1) { s.over = true; s.winner = -1; }
      else if (e0) { s.over = true; s.winner = 0; }
      else if (e1) { s.over = true; s.winner = 1; }
    }
    if (s.over) { s.phase = 'over'; return; }
    if (!took) s.attacker = def;
    s.phase = 'attack';
    s.turn = s.attacker;
  }
  // Автоматически завершает раунд, если подкидывать больше нечего.
  function dkAuto(s) {
    for (let guard = 0; guard < 4 && !s.over; guard++) {
      const att = s.attacker, def = 1 - att;
      const can = s.hands[att].some((c) => dkCanAdd(s.table, s.hands[def].length, c));
      if (s.phase === 'attack' && s.table.length && !dkUnbeaten(s.table) && !can) { dkEndRound(s, false); continue; }
      if (s.phase === 'throw' && !can) { dkEndRound(s, true); continue; }
      return;
    }
  }

  G.durak = {
    id: 'durak',
    title: 'Дурак',
    blurb: 'Подкидной дурак вдвоём, 36 карт.',
    rules: 'Подкидной дурак, 36 карт, двое. Атакующий кладёт карту, защитник бьёт её старшей картой той же масти или козырем. Атакующий может подкидывать карты тех же достоинств, что уже лежат на столе. Не можете или не хотите бить, нажмите «Беру». Когда всё отбито, атакующий говорит «Бито». После раунда оба добирают до шести карт. Выигрывает тот, кто первым остался без карт при пустой колоде.',
    seatLabels: null,
    beats: dkBeats,
    canAdd: dkCanAdd,
    init() {
      const deck = [];
      for (const su of ['S', 'H', 'D', 'C']) for (let r = 6; r <= 14; r++) deck.push({ r, s: su });
      shuffle(deck);
      const trumpCard = deck[0]; // лежит внизу колоды, берётся последней
      const hands = [[], []];
      for (let i = 0; i < 6; i++) { hands[0].push(deck.pop()); hands[1].push(deck.pop()); }
      let att = 0, best = 99;
      for (const p of [0, 1]) for (const c of hands[p]) if (c.s === trumpCard.s && c.r < best) { best = c.r; att = p; }
      return {
        deck, trump: trumpCard.s, trumpCard, hands, table: [], attacker: att, phase: 'attack',
        turn: att, over: false, winner: null, round: 1, note: '',
      };
    },
    move(s, p, m) {
      if (s.over) return 'Партия окончена';
      if (!m) return 'Неверный ход';
      if (s.turn !== p) return 'Сейчас не ваш ход';
      const att = s.attacker, def = 1 - att;
      if (m.attack) {
        if (p !== att || (s.phase !== 'attack' && s.phase !== 'throw')) return 'Сейчас нельзя атаковать';
        const i = handIdx(s.hands[p], m.attack);
        if (i < 0) return 'У вас нет такой карты';
        const card = s.hands[p][i];
        if (!dkCanAdd(s.table, s.hands[def].length, card)) return 'Эту карту подкинуть нельзя';
        s.hands[p].splice(i, 1);
        s.table.push({ a: card, d: null });
        if (s.phase === 'attack') { s.phase = 'defend'; s.turn = def; }
        s.note = '';
        dkAuto(s);
        return null;
      }
      if (m.beat) {
        if (p !== def || s.phase !== 'defend') return 'Сейчас нельзя бить';
        const i = handIdx(s.hands[p], m.beat.card);
        const t = s.table[m.beat.t];
        if (i < 0 || !t || t.d) return 'Так бить нельзя';
        const card = s.hands[p][i];
        if (!dkBeats(card, t.a, s.trump)) return 'Эта карта не бьёт';
        s.hands[p].splice(i, 1);
        t.d = card;
        s.note = '';
        if (!dkUnbeaten(s.table)) { s.phase = 'attack'; s.turn = att; }
        dkAuto(s);
        return null;
      }
      if (m.take) {
        if (p !== def || s.phase !== 'defend') return 'Сейчас нельзя взять';
        s.phase = 'throw';
        s.turn = att;
        s.note = 'Берёт карты';
        dkAuto(s);
        return null;
      }
      if (m.pass) {
        if (p !== att) return 'Сейчас нельзя';
        if (s.phase === 'attack' && s.table.length && !dkUnbeaten(s.table)) { dkEndRound(s, false); return null; }
        if (s.phase === 'throw') { dkEndRound(s, true); return null; }
        return 'Сейчас нельзя пасовать';
      }
      return 'Неверный ход';
    },
    view(s, p) {
      return {
        trump: s.trump, trumpCard: s.deck.length ? s.trumpCard : null, deckCount: s.deck.length,
        hand: s.hands[p], oppCount: s.hands[1 - p].length, oppHand: s.over ? s.hands[1 - p] : null,
        table: s.table, attacker: s.attacker, phase: s.phase, turn: s.turn,
        over: s.over, winner: s.winner, note: s.note,
      };
    },
  };

  G.order = ['ttt', 'c4', 'reversi', 'checkers', 'bs', 'durak'];
  root.Games = G;
  if (typeof module !== 'undefined' && module.exports) module.exports = G;
})(typeof window !== 'undefined' ? window : globalThis);
