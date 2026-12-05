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

  /* ---------- Гомоку (пять в ряд) ---------- */
  function gmLine(b, r, c, p) {
    for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
      const cells = [[r, c]];
      for (const sg of [1, -1]) {
        let y = r + dr * sg, x = c + dc * sg;
        while (y >= 0 && y < 15 && x >= 0 && x < 15 && b[y][x] === p) { cells.push([y, x]); y += dr * sg; x += dc * sg; }
      }
      if (cells.length >= 5) return cells;
    }
    return null;
  }
  G.gomoku = {
    id: 'gomoku',
    title: 'Гомоку',
    blurb: 'Пять в ряд на большом поле 15×15.',
    rules: 'Игроки по очереди ставят камень на пересечение линий. Побеждает тот, кто первым выстроит пять или больше своих камней подряд: по горизонтали, вертикали или диагонали. Чёрные ходят первыми.',
    seatLabels: ['Чёрные', 'Белые'],
    seatColors: ['#15171c', '#f2f2ee'],
    init() { return { board: Array.from({ length: 15 }, () => Array(15).fill(null)), turn: 0, over: false, winner: null, line: null, last: null }; },
    move(s, p, m) {
      if (s.over) return 'Партия окончена';
      if (s.turn !== p) return 'Сейчас не ваш ход';
      if (!m || !int(m.r, 0, 14) || !int(m.c, 0, 14)) return 'Неверная клетка';
      if (s.board[m.r][m.c] !== null) return 'Клетка занята';
      s.board[m.r][m.c] = p;
      s.last = [m.r, m.c];
      const line = gmLine(s.board, m.r, m.c, p);
      if (line) { s.over = true; s.winner = p; s.line = line; return null; }
      if (s.board.every((row) => row.every((x) => x !== null))) { s.over = true; s.winner = -1; return null; }
      s.turn = 1 - p;
      return null;
    },
    // Пересчёт победы по всему полю (после правок администратора). Камень-преграда имеет значение 2.
    scan(s) {
      s.over = false; s.winner = null; s.line = null;
      for (let r = 0; r < 15; r++) for (let c = 0; c < 15; c++) {
        const p = s.board[r][c];
        if (p !== 0 && p !== 1) continue;
        const l = gmLine(s.board, r, c, p);
        if (l) { s.over = true; s.winner = p; s.line = l; return; }
      }
      if (s.board.every((row) => row.every((x) => x !== null))) { s.over = true; s.winner = -1; }
    },
    view(s) { return s; },
  };

  /* ---------- Точки и квадраты ---------- */
  const DN = 5;
  const dBox = (s, r, c) => s.h[r][c] !== null && s.h[r + 1][c] !== null && s.v[r][c] !== null && s.v[r][c + 1] !== null;
  function dSettle(s) {
    let a = 0, b = 0, all = true;
    for (let r = 0; r < DN; r++) for (let c = 0; c < DN; c++) {
      const x = s.boxes[r][c];
      if (x === 0) a++; else if (x === 1) b++; else all = false;
    }
    s.scores = [a, b];
    s.over = all;
    s.winner = all ? (a > b ? 0 : b > a ? 1 : -1) : null;
  }
  G.dots = {
    id: 'dots',
    title: 'Точки и квадраты',
    blurb: 'Соединяйте точки и забирайте квадраты. Закрыл квадрат, ходи ещё.',
    rules: 'Игроки по очереди проводят линию между двумя соседними точками. Кто проведёт четвёртую сторону квадрата, забирает его и ходит ещё раз. Когда все 25 квадратов разобраны, побеждает тот, у кого их больше.',
    seatLabels: ['Красные', 'Синие'],
    seatColors: ['var(--p0)', 'var(--p1)'],
    boxDone: dBox,
    settle: dSettle,
    init() {
      return {
        h: Array.from({ length: DN + 1 }, () => Array(DN).fill(null)),
        v: Array.from({ length: DN }, () => Array(DN + 1).fill(null)),
        boxes: Array.from({ length: DN }, () => Array(DN).fill(null)),
        scores: [0, 0], turn: 0, over: false, winner: null, last: null,
      };
    },
    move(s, p, m) {
      if (s.over) return 'Партия окончена';
      if (s.turn !== p) return 'Сейчас не ваш ход';
      if (!m || (m.t !== 'h' && m.t !== 'v')) return 'Неверная линия';
      const rows = m.t === 'h' ? DN + 1 : DN, cols = m.t === 'h' ? DN : DN + 1;
      if (!int(m.r, 0, rows - 1) || !int(m.c, 0, cols - 1)) return 'Неверная линия';
      const arr = m.t === 'h' ? s.h : s.v;
      if (arr[m.r][m.c] !== null) return 'Линия уже проведена';
      arr[m.r][m.c] = p;
      s.last = { t: m.t, r: m.r, c: m.c };
      const cand = m.t === 'h' ? [[m.r - 1, m.c], [m.r, m.c]] : [[m.r, m.c - 1], [m.r, m.c]];
      let gain = 0;
      for (const [r, c] of cand) {
        if (r >= 0 && r < DN && c >= 0 && c < DN && s.boxes[r][c] === null && dBox(s, r, c)) { s.boxes[r][c] = p; gain++; }
      }
      dSettle(s);
      if (!s.over && !gain) s.turn = 1 - p;
      return null;
    },
    view(s) { return s; },
  };

  /* ---------- Камень, ножницы, бумага ---------- */
  const RPS_BEATS = { r: 's', s: 'p', p: 'r' };
  G.rps = {
    id: 'rps',
    title: 'Камень, ножницы, бумага',
    blurb: 'Игра до трёх побед. Выбор делается тайно и одновременно.',
    rules: 'В каждом раунде оба игрока тайно выбирают камень, ножницы или бумагу. Камень бьёт ножницы, ножницы бьют бумагу, бумага бьёт камень. Одинаковый выбор считается ничьей раунда. Игра идёт до трёх побед в раундах.',
    seatLabels: null,
    init() { return { picks: [null, null], score: [0, 0], history: [], round: 1, to: 3, turn: -1, over: false, winner: null }; },
    move(s, p, m) {
      if (s.over) return 'Партия окончена';
      if (!m || !(m.pick in RPS_BEATS)) return 'Неверный выбор';
      if (s.picks[p] !== null) return 'Вы уже выбрали';
      s.picks[p] = m.pick;
      if (s.picks[0] === null || s.picks[1] === null) return null;
      const a = s.picks[0], b = s.picks[1];
      let w = a === b ? -1 : RPS_BEATS[a] === b ? 0 : 1;
      if (s._reverse && w !== -1) w = 1 - w;
      s.history.push({ a, b, w });
      s.picks = [null, null];
      s.round++;
      if (w >= 0) { s.score[w]++; if (s.score[w] >= s.to) { s.over = true; s.winner = w; } }
      return null;
    },
    view(s, p) {
      return {
        simul: true, turn: -1, over: s.over, winner: s.winner, score: s.score.slice(), round: s.round, to: s.to,
        mine: s.picks[p], oppPicked: s.picks[1 - p] !== null, history: s.history, reverse: !!s._reverse,
      };
    },
  };

  /* ---------- Быки и коровы ---------- */
  const bcValid = (x) => typeof x === 'string' && /^\d{4}$/.test(x) && new Set(x).size === 4;
  const bcRandom = () => shuffle('0123456789'.split('')).slice(0, 4).join('');
  function bcScore(secret, guess) {
    let b = 0, c = 0;
    for (let i = 0; i < 4; i++) { if (guess[i] === secret[i]) b++; else if (secret.includes(guess[i])) c++; }
    return { b, c };
  }
  G.bulls = {
    id: 'bulls',
    title: 'Быки и коровы',
    blurb: 'Угадайте число соперника по подсказкам.',
    rules: 'Каждый тайно загадывает четырёхзначное число из разных цифр (ведущий ноль разрешён). Потом игроки по очереди называют числа соперника. Бык: цифра угадана и стоит на своём месте. Корова: цифра есть в числе, но стоит на другом месте. Побеждает тот, кто первым назовёт число целиком.',
    seatLabels: null,
    free: (m) => !!(m && (m.secret || m.random)),
    score: bcScore,
    valid: bcValid,
    init(prev) {
      if (prev && prev.alone) return G.bulls.initAlone();
      return { phase: 'setup', secrets: [null, null], guesses: [[], []], hints: [[], []], turn: 0, over: false, winner: null };
    },
    initAlone() { return { phase: 'play', secrets: [null, bcRandom()], guesses: [[], []], hints: [[], []], turn: 0, over: false, winner: null, alone: true }; },
    move(s, p, m) {
      if (s.over) return 'Партия окончена';
      if (!m) return 'Неверный ход';
      if (s.phase === 'setup') {
        if (s.secrets[p] !== null) return 'Вы уже загадали число';
        if (m.random) s.secrets[p] = bcRandom();
        else if (bcValid(m.secret)) s.secrets[p] = m.secret;
        else return 'Нужны четыре разные цифры';
        if (s.secrets[0] !== null && s.secrets[1] !== null) { s.phase = 'play'; s.turn = 0; }
        return null;
      }
      if (s.turn !== p) return 'Сейчас не ваш ход';
      if (!bcValid(m.guess)) return 'Нужны четыре разные цифры';
      const r = bcScore(s.secrets[1 - p], m.guess);
      s.guesses[p].push({ g: m.guess, b: r.b, c: r.c });
      if (r.b === 4) { s.over = true; s.winner = p; return null; }
      if (!s.alone) s.turn = 1 - p;
      return null;
    },
    view(s, p) {
      return {
        phase: s.phase, turn: s.turn, over: s.over, winner: s.winner,
        hasSecret: [s.secrets[0] !== null, s.secrets[1] !== null], mySecret: s.secrets[p],
        myGuesses: s.guesses[p], oppGuesses: s.guesses[1 - p], hints: s.hints[p],
        oppSecret: s.over ? s.secrets[1 - p] : null, alone: !!s.alone,
      };
    },
  };

  /* ---------- Домино ---------- */
  const domEnds = (s) => (s.chain.length ? [s.chain[0][0], s.chain[s.chain.length - 1][1]] : null);
  const domPlayable = (hand, ends) => {
    const out = [];
    hand.forEach((t, i) => { if (!ends || t[0] === ends[0] || t[1] === ends[0] || t[0] === ends[1] || t[1] === ends[1]) out.push(i); });
    return out;
  };
  const domSum = (hand) => hand.reduce((a, t) => a + t[0] + t[1], 0);
  G.domino = {
    id: 'domino',
    title: 'Домино',
    blurb: 'Классическое домино на двоих с базаром.',
    rules: 'У каждого по 7 костей, остальные лежат в базаре. Кость кладут к одному из концов цепочки так, чтобы значения совпали. Нет подходящей кости, берёте из базара, пока не появится. Когда базар пуст, а ходить нечем, говорите «пас». Выигрывает тот, кто первым избавился от всех костей. Если оба пасуют подряд, побеждает тот, у кого меньше очков на руках.',
    seatLabels: null,
    ends: domEnds,
    playable: domPlayable,
    init() {
      const t = [];
      for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) t.push([a, b]);
      shuffle(t);
      const hands = [t.splice(0, 7), t.splice(0, 7)];
      let start = 0, best = -1;
      hands.forEach((hd, p) => hd.forEach((x) => { const sc = x[0] === x[1] ? 100 + x[0] : x[0] + x[1]; if (sc > best) { best = sc; start = p; } }));
      return { hands, stock: t, chain: [], turn: start, passes: 0, over: false, winner: null };
    },
    move(s, p, m) {
      if (s.over) return 'Партия окончена';
      if (s.turn !== p) return 'Сейчас не ваш ход';
      if (!m) return 'Неверный ход';
      const hand = s.hands[p];
      const ends = domEnds(s);
      const can = domPlayable(hand, ends);
      if (m.place) {
        const i = m.place.i, side = m.place.side;
        if (!int(i, 0, hand.length - 1)) return 'Нет такой кости';
        const t = hand[i];
        let placed;
        if (!ends) placed = [t[0], t[1]];
        else if (side === 'L') {
          if (t[1] === ends[0]) placed = [t[0], t[1]]; else if (t[0] === ends[0]) placed = [t[1], t[0]]; else return 'Кость не подходит слева';
        } else if (side === 'R') {
          if (t[0] === ends[1]) placed = [t[0], t[1]]; else if (t[1] === ends[1]) placed = [t[1], t[0]]; else return 'Кость не подходит справа';
        } else return 'Выберите сторону';
        hand.splice(i, 1);
        if (!ends || side === 'R') s.chain.push(placed); else s.chain.unshift(placed);
        s.passes = 0;
        if (!hand.length) { s.over = true; s.winner = p; return null; }
        s.turn = 1 - p;
        return null;
      }
      if (m.draw) {
        if (can.length) return 'У вас есть подходящая кость';
        if (!s.stock.length) return 'Базар пуст';
        hand.push(s.stock.pop());
        return null;
      }
      if (m.pass) {
        if (can.length) return 'У вас есть подходящая кость';
        if (s.stock.length) return 'Сначала возьмите из базара';
        s.passes++;
        if (s.passes >= 2) {
          const a = domSum(s.hands[0]), b = domSum(s.hands[1]);
          s.over = true; s.winner = a < b ? 0 : b < a ? 1 : -1;
        } else s.turn = 1 - p;
        return null;
      }
      return 'Неверный ход';
    },
    view(s, p) {
      return {
        hand: s.hands[p], oppCount: s.hands[1 - p].length, stockCount: s.stock.length, chain: s.chain,
        turn: s.turn, over: s.over, winner: s.winner, passes: s.passes,
        oppHand: s.over ? s.hands[1 - p] : null,
      };
    },
  };

  /* ---------- Очко (21) ---------- */
  const bjVal = (c) => ({ 6: 6, 7: 7, 8: 8, 9: 9, 10: 10, 11: 2, 12: 3, 13: 4, 14: 11 })[c.r];
  const bjTotal = (hand, goal) => (hand.length === 2 && hand[0].r === 14 && hand[1].r === 14 ? goal : hand.reduce((a, c) => a + bjVal(c), 0));
  function bjFinish(s) {
    const goal = s.goal;
    const t0 = bjTotal(s.hands[0], goal), t1 = bjTotal(s.hands[1], goal);
    s.over = true;
    s.winner = t0 > t1 ? 0 : t1 > t0 ? 1 : -1;
  }
  G.bj21 = {
    id: 'bj21',
    title: 'Очко',
    blurb: 'Наберите 21 очко и не перебирайте.',
    rules: 'Колода из 36 карт. Валет стоит 2 очка, дама 3, король 4, туз 11, остальные карты по номиналу. У каждого по две закрытые карты. По очереди берите карты или говорите «хватит». Цель в 21 очко: у кого ближе к ней, тот и победил, а перебор означает проигрыш. Два туза подряд дают 21 сразу. Первым ходит игрок 1.',
    seatLabels: null,
    total: bjTotal,
    finish: bjFinish,
    init() {
      const deck = [];
      for (const su of ['S', 'H', 'D', 'C']) for (let r = 6; r <= 14; r++) deck.push({ r, s: su });
      shuffle(deck);
      const hands = [[deck.pop(), deck.pop()], [deck.pop(), deck.pop()]];
      return { deck, hands, stood: [false, false], goal: 21, turn: 0, over: false, winner: null };
    },
    move(s, p, m) {
      if (s.over) return 'Партия окончена';
      if (s.turn !== p) return 'Сейчас не ваш ход';
      if (!m) return 'Неверный ход';
      if (m.hit) {
        if (!s.deck.length) return 'Колода пуста';
        s.hands[p].push(s.deck.pop());
        const t = bjTotal(s.hands[p], s.goal);
        if (t > s.goal) { s.over = true; s.winner = 1 - p; return null; }
        if (t < s.goal) return null;
      } else if (!m.stand) return 'Неверный ход';
      s.stood[p] = true;
      if (s.stood[0] && s.stood[1]) bjFinish(s);
      else s.turn = s.stood[1 - p] ? p : 1 - p;
      return null;
    },
    view(s, p) {
      return {
        hand: s.hands[p], total: bjTotal(s.hands[p], s.goal), goal: s.goal, deckCount: s.deck.length,
        oppCount: s.hands[1 - p].length, stood: s.stood[p], oppStood: s.stood[1 - p],
        turn: s.turn, over: s.over, winner: s.winner,
        oppHand: s.over ? s.hands[1 - p] : null, oppTotal: s.over ? bjTotal(s.hands[1 - p], s.goal) : null,
      };
    },
  };

  /* ---------- Превращение слова ---------- */
  const WORDS = root.WORDLIST || (typeof require !== 'undefined' ? require('./words.js').WORDLIST : {});
  const PAIRS = root.WORDPAIRS || (typeof require !== 'undefined' ? require('./words.js').WORDPAIRS : []);
  const WSET = {};
  const wset = (len) => (WSET[len] || (WSET[len] = new Set((WORDS[len] || '').split(' ').filter(Boolean))));
  const wnorm = (x) => String(x || '').trim().toLowerCase().replace(/ё/g, 'е');
  const wdiff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n; };
  const wlist = (len) => Array.from(wset(len));
  /* Кратчайший путь от слова a к b по словарю (массив слов от a до b) или null. */
  function wpath(a, b, banned) {
    if (a === b) return [a];
    const ws = wlist(a.length).filter((w) => !banned || !banned(w) || w === b);
    const prev = new Map([[a, null]]);
    const q = [a];
    for (let qi = 0; qi < q.length; qi++) {
      const x = q[qi];
      for (const y of ws) {
        if (prev.has(y) || wdiff(x, y) !== 1) continue;
        prev.set(y, x);
        if (y === b) { const out = [y]; let c = x; while (c !== null) { out.push(c); c = prev.get(c); } return out.reverse(); }
        q.push(y);
      }
    }
    return null;
  }
  /* Ход игрока p: слово word. Возвращает ошибку или null; без смены очереди. */
  function wcheck(s, p, word) {
    const ch = s.chains[p], cur = ch[ch.length - 1];
    if (!word) return 'Введите слово';
    if (word.length !== cur.length) return 'Длина слова должна быть ' + cur.length;
    if (wdiff(word, cur) !== 1) return 'Нужно изменить ровно одну букву';
    if (ch.includes(word)) return 'Это слово уже было в вашей цепочке';
    if (word !== s.target && !wset(word.length).has(word)) return 'Такого слова нет в словаре (нужно существительное)';
    return null;
  }
  G.ladder = {
    id: 'ladder',
    title: 'Превращение слова',
    blurb: 'Измените слово в другое по одной букве.',
    rules: 'Оба игрока получают одно и то же начальное слово и цель, например ДЕНЬ → НОЧЬ. За ход меняется ровно одна буква, и каждое новое слово должно быть существительным в начальной форме (словарь встроен). Цепочки у игроков свои, чужую вы не видите, только число шагов. Побеждает тот, кто первым дойдёт до слова-цели; если первый игрок дошёл первым, второй получает последний ход, и если дошёл тоже, это ничья. Вместо хода можно вернуться на шаг назад.',
    seatLabels: null,
    wpath, wnorm, wset,
    hint(s, p, banned) {
      const ch = s.chains[p];
      const used = new Set(ch);
      const path = wpath(ch[ch.length - 1], s.target, (w) => used.has(w) || (banned && banned(w)));
      return path && path.length > 1 ? path[1] : null;
    },
    initAlone() { const s = G.ladder.init(); s.alone = true; return s; },
    init(prev) {
      if (prev && prev.alone && !G.ladder._busy) { G.ladder._busy = true; try { return G.ladder.initAlone(); } finally { G.ladder._busy = false; } }
      const pr = PAIRS[rnd(PAIRS.length)];
      const flip = Math.random() < 0.5;
      const a = flip ? pr[1] : pr[0], b = flip ? pr[0] : pr[1];
      const pth = wpath(a, b);
      return { start: a, target: b, best: pth ? pth.length - 1 : pr[2], chains: [[a], [a]], done0: false, hints: [null, null], turn: 0, over: false, winner: null };
    },
    move(s, p, m) {
      if (s.over) return 'Партия окончена';
      if (s.turn !== p) return 'Сейчас не ваш ход';
      if (!m) return 'Неверный ход';
      const ch = s.chains[p];
      if (m.back) {
        if (ch.length < 2) return 'Дальше назад некуда';
        ch.pop();
      } else {
        const w = wnorm(m.word), e = wcheck(s, p, w);
        if (e) return e;
        ch.push(w);
        s.hints[p] = null;
      }
      const reached = ch[ch.length - 1] === s.target;
      if (s.alone) { if (reached) { s.over = true; s.winner = 0; } return null; }
      if (p === 0) { if (reached) s.done0 = true; s.turn = 1; return null; }
      if (reached) { s.over = true; s.winner = s.done0 ? -1 : 1; }
      else if (s.done0) { s.over = true; s.winner = 0; }
      else s.turn = 0;
      return null;
    },
    view(s, p) {
      return {
        turn: s.turn, over: s.over, winner: s.winner, start: s.start, target: s.target, best: s.best,
        myChain: s.chains[p].slice(), oppLen: s.chains[1 - p].length - 1, oppChain: s.over ? s.chains[1 - p].slice() : null,
        oppDone: s.chains[1 - p][s.chains[1 - p].length - 1] === s.target, hint: s.hints[p], alone: !!s.alone,
      };
    },
  };

  /* ---------- шахматы ---------- */
  /* Доска: board[ряд][колонка], ряд 0 сверху. Белые заглавными (PNBRQK), чёрные строчными. Белые ходят вверх. */
  const chColor = (x) => (x === null ? null : x === x.toUpperCase() ? 0 : 1);
  const CH_START = ['rnbqkbnr', 'pppppppp', '', '', '', '', 'PPPPPPPP', 'RNBQKBNR'];
  const CH_N = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  const CH_K = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  const CH_D = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const CH_O = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const inB = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
  /* Бьёт ли сторона by клетку (r, c) */
  function chAttacked(b, r, c, by) {
    const at = (y, x) => (inB(y, x) ? b[y][x] : null);
    const mine = (x, set) => x !== null && chColor(x) === by && set.includes(x.toUpperCase());
    const pr = by === 0 ? r + 1 : r - 1;
    for (const dc of [-1, 1]) if (mine(at(pr, c + dc), ['P'])) return true;
    for (const [dr, dc] of CH_N) if (mine(at(r + dr, c + dc), ['N'])) return true;
    for (const [dr, dc] of CH_K) if (mine(at(r + dr, c + dc), ['K'])) return true;
    for (const [dirs, set] of [[CH_D, ['B', 'Q']], [CH_O, ['R', 'Q']]]) {
      for (const [dr, dc] of dirs) {
        let y = r + dr, x = c + dc;
        while (inB(y, x)) {
          const q = b[y][x];
          if (q !== null) { if (mine(q, set)) return true; break; }
          y += dr; x += dc;
        }
      }
    }
    return false;
  }
  function chKingPos(b, p) {
    const k = p === 0 ? 'K' : 'k';
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (b[r][c] === k) return [r, c];
    return null;
  }
  const chInCheck = (b, p) => { const k = chKingPos(b, p); return !!k && chAttacked(b, k[0], k[1], 1 - p); };
  /* Применяет ход к копии доски (без правил), для проверки шаха. */
  function chApply(s, mv) {
    const b = s.board.map((row) => row.slice());
    const [fr, fc] = mv.from, [tr, tc] = mv.to;
    const x = b[fr][fc];
    b[fr][fc] = null;
    if (mv.ep) b[fr][tc] = null;
    b[tr][tc] = mv.promo ? (chColor(x) === 0 ? mv.promo : mv.promo.toLowerCase()) : x;
    if (mv.castle) {
      const rr = fr;
      if (tc === 6) { b[rr][5] = b[rr][7]; b[rr][7] = null; } else { b[rr][3] = b[rr][0]; b[rr][0] = null; }
    }
    return b;
  }
  /* Все разрешённые ходы стороны p: {from, to, promo?, ep?, castle?} */
  function chLegal(s, p) {
    const b = s.board, out = [];
    const push = (fr, fc, tr, tc, extra) => {
      const mv = Object.assign({ from: [fr, fc], to: [tr, tc] }, extra || {});
      const nb = chApply(s, mv);
      const t = b[tr][tc];
      if (t !== null && t.toUpperCase() === 'K') { out.push(mv); return; }
      if (!chInCheck(nb, p)) out.push(mv);
    };
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const x = b[r][c];
      if (x === null || chColor(x) !== p) continue;
      const t = x.toUpperCase();
      if (t === 'P') {
        const dr = p === 0 ? -1 : 1, start = p === 0 ? 6 : 1, last = p === 0 ? 0 : 7;
        const add = (tr, tc, ep) => {
          if (tr === last) for (const q of ['Q', 'R', 'B', 'N']) push(r, c, tr, tc, { promo: q });
          else push(r, c, tr, tc, ep ? { ep: true } : null);
        };
        if (inB(r + dr, c) && b[r + dr][c] === null) {
          add(r + dr, c);
          if (r === start && b[r + 2 * dr][c] === null) push(r, c, r + 2 * dr, c);
        }
        for (const dc of [-1, 1]) {
          const tr = r + dr, tc = c + dc;
          if (!inB(tr, tc)) continue;
          if (b[tr][tc] !== null && chColor(b[tr][tc]) !== p) add(tr, tc);
          else if (b[tr][tc] === null && s.ep && s.ep[0] === tr && s.ep[1] === tc) add(tr, tc, true);
        }
      } else if (t === 'N' || t === 'K') {
        for (const [dr, dc] of (t === 'N' ? CH_N : CH_K)) {
          const tr = r + dr, tc = c + dc;
          if (inB(tr, tc) && (b[tr][tc] === null || chColor(b[tr][tc]) !== p)) push(r, c, tr, tc);
        }
        if (t === 'K') {
          const row = p === 0 ? 7 : 0, cs = s.castle || {};
          if (r === row && c === 4 && !chAttacked(b, row, 4, 1 - p)) {
            const rook = p === 0 ? 'R' : 'r';
            if (cs[p === 0 ? 'K' : 'k'] && b[row][7] === rook && b[row][5] === null && b[row][6] === null
              && !chAttacked(b, row, 5, 1 - p) && !chAttacked(b, row, 6, 1 - p)) push(r, c, row, 6, { castle: true });
            if (cs[p === 0 ? 'Q' : 'q'] && b[row][0] === rook && b[row][1] === null && b[row][2] === null && b[row][3] === null
              && !chAttacked(b, row, 3, 1 - p) && !chAttacked(b, row, 2, 1 - p)) push(r, c, row, 2, { castle: true });
          }
        }
      } else {
        const dirs = t === 'B' ? CH_D : t === 'R' ? CH_O : CH_D.concat(CH_O);
        for (const [dr, dc] of dirs) {
          let tr = r + dr, tc = c + dc;
          while (inB(tr, tc)) {
            if (b[tr][tc] === null) push(r, c, tr, tc);
            else { if (chColor(b[tr][tc]) !== p) push(r, c, tr, tc); break; }
            tr += dr; tc += dc;
          }
        }
      }
    }
    return out;
  }
  const chKey = (s) => s.board.map((row) => row.map((x) => x || '.').join('')).join('/') + ' ' + s.turn + ' ' + JSON.stringify(s.castle) + ' ' + JSON.stringify(s.ep);
  function chInsufficient(b) {
    const minors = [];
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const x = b[r][c];
      if (x === null) continue;
      const t = x.toUpperCase();
      if (t === 'K') continue;
      if (t === 'N' || t === 'B') minors.push(t); else return false;
    }
    return minors.length <= 1;
  }
  /* Выставляет итог партии по текущей позиции и очереди хода. Нужен после правок админа. */
  function chSettle(s) {
    s.over = false; s.winner = null; s.reason = null;
    const wk = chKingPos(s.board, 0), bk = chKingPos(s.board, 1);
    if (!wk || !bk) { s.over = true; s.winner = wk ? 0 : bk ? 1 : -1; s.reason = 'король потерян'; return; }
    s.check = chInCheck(s.board, s.turn);
    if (!chLegal(s, s.turn).length) {
      s.over = true;
      if (s.check) { s.winner = 1 - s.turn; s.reason = 'мат'; } else { s.winner = -1; s.reason = 'пат'; }
    } else if (chInsufficient(s.board)) { s.over = true; s.winner = -1; s.reason = 'недостаточно материала'; }
    else if (s.half >= 100) { s.over = true; s.winner = -1; s.reason = 'правило 50 ходов'; }
    else if ((s.reps[chKey(s)] || 0) >= 3) { s.over = true; s.winner = -1; s.reason = 'троекратное повторение'; }
  }
  G.chess = {
    id: 'chess',
    title: 'Шахматы',
    blurb: 'Классические шахматы с рокировкой и превращением.',
    rules: 'Обычные шахматы. Белые ходят первыми. Выберите фигуру, затем клетку, куда она пойдёт. Работают рокировка, взятие на проходе и превращение пешки (при этом выбирается фигура). Партия заканчивается матом, патом или ничьёй: недостаточно материала, правило 50 ходов, троекратное повторение. Сдаваться можно, просто выйдя из игры.',
    seatLabels: ['Белые', 'Чёрные'],
    seatColors: ['#f4efe3', '#2a2420'],
    stateLegal: true,
    legal: chLegal,
    settle: chSettle,
    kingPos: chKingPos,
    init() {
      const board = CH_START.map((row) => Array.from({ length: 8 }, (_, i) => row[i] || null));
      const s = { board, turn: 0, over: false, winner: null, reason: null, last: null, castle: { K: true, Q: true, k: true, q: true }, ep: null, half: 0, check: false, reps: {} };
      s.reps[chKey(s)] = 1;
      return s;
    },
    move(s, p, m) {
      if (s.over) return 'Партия окончена';
      if (s.turn !== p) return 'Сейчас не ваш ход';
      if (!m || !Array.isArray(m.from) || !Array.isArray(m.to)) return 'Неверный ход';
      const promo = m.promo ? String(m.promo).toUpperCase() : null;
      const cand = chLegal(s, p).filter((x) => x.from[0] === m.from[0] && x.from[1] === m.from[1] && x.to[0] === m.to[0] && x.to[1] === m.to[1]);
      if (!cand.length) return 'Так ходить нельзя';
      const mv = cand[0].promo ? cand.find((x) => x.promo === (promo || 'Q')) : cand[0];
      if (!mv) return 'Выберите фигуру для превращения';
      const [fr, fc] = mv.from, [tr, tc] = mv.to;
      const x = s.board[fr][fc], taken = mv.ep ? s.board[fr][tc] : s.board[tr][tc];
      s.board = chApply(s, mv);
      const t = x.toUpperCase();
      /* права на рокировку */
      const cs = s.castle;
      if (t === 'K') { if (p === 0) { cs.K = false; cs.Q = false; } else { cs.k = false; cs.q = false; } }
      const corner = (r, c) => { if (r === 7 && c === 0) cs.Q = false; if (r === 7 && c === 7) cs.K = false; if (r === 0 && c === 0) cs.q = false; if (r === 0 && c === 7) cs.k = false; };
      corner(fr, fc); corner(tr, tc);
      s.ep = t === 'P' && Math.abs(tr - fr) === 2 ? [(tr + fr) / 2, fc] : null;
      s.half = t === 'P' || taken !== null ? 0 : s.half + 1;
      s.last = [mv.from, mv.to];
      s.turn = 1 - p;
      if (taken !== null && taken.toUpperCase() === 'K') { s.over = true; s.winner = p; s.reason = 'король взят'; return null; }
      const k = chKey(s);
      s.reps[k] = (s.reps[k] || 0) + 1;
      chSettle(s);
      return null;
    },
    view(s) {
      return { board: s.board, turn: s.turn, over: s.over, winner: s.winner, reason: s.reason, last: s.last, castle: s.castle, ep: s.ep, half: s.half, check: s.check };
    },
  };

  /* ---------- Угадай карту (по мотивам «Поезжай на автобусе») ---------- */
  const busRed = (c) => c.s === 'H' || c.s === 'D';
  const busDeck = () => { const d = []; for (const su of ['S', 'H', 'D', 'C']) for (let r = 2; r <= 14; r++) d.push({ r, s: su }); return shuffle(d); };
  /* Верен ли ответ a на этапе stage для карты c; run: уже открытые карты текущей попытки. */
  function busOk(stage, run, c, a) {
    if (stage === 0) return (a === 'red') === busRed(c) && (a === 'red' || a === 'black');
    if (stage === 1) return (a === 'high' && c.r > run[0].r) || (a === 'low' && c.r < run[0].r);
    if (stage === 2) {
      const lo = Math.min(run[0].r, run[1].r), hi = Math.max(run[0].r, run[1].r);
      return (a === 'in' && c.r > lo && c.r < hi) || (a === 'out' && (c.r < lo || c.r > hi));
    }
    return a === c.s;
  }
  G.bus = {
    id: 'bus',
    title: 'Угадай карту',
    blurb: 'Четыре вопроса про карту: цвет, больше-меньше, между-сбоку, масть.',
    rules: 'У каждого игрока своя серия карт из общей колоды. На каждом этапе нужно угадать следующую карту. Этап 1: красная или чёрная. Этап 2: больше или меньше предыдущей карты. Этап 3: по центру (между двух открытых карт) или сбоку. Этап 4: масть. Туз старший, равная карта считается неверным ответом. Ошиблись: серия сбрасывается, и вы начинаете с первого этапа. Побеждает тот, кто первым пройдёт все четыре этапа. Если первый игрок прошёл первым, второй получает последний ход, и если прошёл тоже, это ничья. Ходите по очереди, один ответ за ход.',
    seatLabels: null,
    busOk, newDeck: busDeck,
    init(prev) {
      return { deck: busDeck(), runs: [[], []], fails: [0, 0], last: [null, null], hints: [null, null], done0: false, turn: 0, over: false, winner: null, alone: !!(prev && prev.alone) };
    },
    initAlone() { return G.bus.init({ alone: true }); },
    take(s) { if (!s.deck.length) s.deck = busDeck(); return s.deck.pop(); },
    move(s, p, m) {
      if (s.over) return 'Партия окончена';
      if (s.turn !== p) return 'Сейчас не ваш ход';
      if (!m || typeof m.a !== 'string') return 'Неверный ход';
      const run = s.runs[p], stage = run.length;
      const allowed = [['red', 'black'], ['high', 'low'], ['in', 'out'], ['S', 'H', 'D', 'C']][stage];
      if (!allowed.includes(m.a)) return 'Такого ответа на этом этапе нет';
      const c = G.bus.take(s);
      s.hints[p] = null;
      const ok = busOk(stage, run, c, m.a);
      let finished = false;
      if (ok) {
        if (stage === 3) { s.last[p] = { ok: true, cards: run.concat([c]) }; s.runs[p] = []; finished = true; }
        else run.push(c);
        if (!finished) s.last[p] = { ok: true, cards: run.slice() };
      } else {
        s.last[p] = { ok: false, cards: run.concat([c]) };
        s.runs[p] = [];
        s.fails[p]++;
      }
      if (s.alone) { if (finished) { s.over = true; s.winner = 0; } return null; }
      if (p === 0) { if (finished) s.done0 = true; s.turn = 1; return null; }
      if (finished) { s.over = true; s.winner = s.done0 ? (s.fails[0] < s.fails[1] ? 0 : s.fails[0] > s.fails[1] ? 1 : -1) : 1; }
      else if (s.done0) { s.over = true; s.winner = 0; }
      else s.turn = 0;
      return null;
    },
    view(s, p) {
      return {
        turn: s.turn, over: s.over, winner: s.winner, run: s.runs[p].slice(), oppRun: s.runs[1 - p].slice(),
        fails: s.fails[p], oppFails: s.fails[1 - p], last: s.last[p], oppLast: s.last[1 - p], hint: s.hints[p],
        oppDone: s.done0 && p === 1, next: null, deckCount: s.deck.length, alone: !!s.alone,
      };
    },
  };

  /* ---------- Калах ---------- */
  /* pits[0..5] ямки первого, pits[6] его калах, pits[7..12] ямки второго, pits[13] его калах */
  function klSettle(s) {
    const a = s.pits.slice(0, 6).reduce((x, y) => x + y, 0), b = s.pits.slice(7, 13).reduce((x, y) => x + y, 0);
    if (a && b) { s.over = false; s.winner = null; return; }
    for (let i = 0; i < 6; i++) { s.pits[6] += s.pits[i]; s.pits[i] = 0; s.pits[13] += s.pits[7 + i]; s.pits[7 + i] = 0; }
    s.over = true; s.winner = s.pits[6] > s.pits[13] ? 0 : s.pits[6] < s.pits[13] ? 1 : -1;
  }
  G.kalah = {
    id: 'kalah',
    title: 'Калах',
    blurb: 'Древняя игра с камешками и ямками.',
    rules: 'У каждого шесть ямок и свой калах (большая ямка справа). Выберите свою ямку: все камни из неё раскладываются по одному против часовой стрелки, включая ваш калах, но без калаха соперника. Если последний камень лёг в ваш калах, ходите ещё раз. Если последний камень лёг в вашу пустую ямку, а напротив есть камни, вы забираете их себе вместе с этим камнем. Когда у одного из игроков пустеют все ямки, оставшиеся камни соперника идут в его калах. Побеждает тот, у кого больше камней в калахе.',
    seatLabels: ['Нижний (первый)', 'Верхний (второй)'],
    settle: klSettle,
    init() { return { pits: [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0], turn: 0, over: false, winner: null, last: null, noCapture: false }; },
    move(s, p, m) {
      if (s.over) return 'Партия окончена';
      if (s.turn !== p) return 'Сейчас не ваш ход';
      const i = m && m.i;
      if (!Number.isInteger(i) || i < 0 || i > 5) return 'Неверный ход';
      const st = s.pits;
      let idx = p * 7 + i, n = st[idx];
      if (!n) return 'В этой ямке пусто';
      st[idx] = 0;
      const skip = (1 - p) * 7 + 6;
      while (n > 0) { idx = (idx + 1) % 14; if (idx === skip) continue; st[idx]++; n--; }
      s.last = idx;
      let again = idx === p * 7 + 6;
      if (!again && idx >= p * 7 && idx < p * 7 + 6 && st[idx] === 1 && st[12 - idx] > 0 && !s.noCapture) {
        st[p * 7 + 6] += st[12 - idx] + 1; st[12 - idx] = 0; st[idx] = 0;
      }
      klSettle(s);
      if (!s.over && !again) s.turn = 1 - p;
      return null;
    },
    view(s) { return { pits: s.pits.slice(), turn: s.turn, over: s.over, winner: s.winner, last: s.last, noCapture: s.noCapture }; },
  };

  /* ---------- Ним ---------- */
  G.nim = {
    id: 'nim',
    title: 'Ним',
    blurb: 'Забери последний камень из куч.',
    rules: 'Перед вами несколько куч камней. За ход нужно взять любое число камней, но только из одной кучи. Кто возьмёт последний камень, тот побеждает. Нажмите на камень: выберутся он и все камни правее него в этой куче, затем нажмите «Взять». Подсказка: у игры есть выигрышная стратегия, и первому игроку она нужна.',
    seatLabels: null,
    settle(s) { if (s.heaps.every((x) => x === 0) && !s.over) { s.over = true; s.winner = 1 - s.turn; } },
    init() { return { heaps: [1, 3, 5, 7], turn: 0, over: false, winner: null, last: null }; },
    move(s, p, m) {
      if (s.over) return 'Партия окончена';
      if (s.turn !== p) return 'Сейчас не ваш ход';
      if (!m || !Number.isInteger(m.h) || !Number.isInteger(m.n)) return 'Неверный ход';
      if (m.h < 0 || m.h >= s.heaps.length) return 'Такой кучи нет';
      if (m.n < 1 || m.n > s.heaps[m.h]) return 'Нужно взять от 1 до ' + s.heaps[m.h];
      s.heaps[m.h] -= m.n;
      s.last = { h: m.h, n: m.n, p };
      if (s.heaps.every((x) => x === 0)) { s.over = true; s.winner = p; } else s.turn = 1 - p;
      return null;
    },
    view(s) { return { heaps: s.heaps.slice(), turn: s.turn, over: s.over, winner: s.winner, last: s.last }; },
  };

  /* ---------- Память ---------- */
  const MEM_N = 24;
  const memDone = (s) => s.matched.every((x) => x !== null);
  G.memory = {
    id: 'memory',
    title: 'Память',
    blurb: 'Найдите больше пар одинаковых карточек.',
    rules: 'На столе 24 закрытые карточки, это 12 пар. За ход откройте две карточки. Если они одинаковые, пара ваша, и вы ходите ещё раз. Если разные, они остаются открытыми, пока соперник не начнёт свой ход, затем закрываются. Побеждает тот, кто собрал больше пар.',
    seatLabels: null,
    settle(s) { if (memDone(s) && !s.over) { s.over = true; s.winner = s.score[0] > s.score[1] ? 0 : s.score[0] < s.score[1] ? 1 : -1; } },
    init(prev) {
      const cards = []; for (let i = 0; i < 12; i++) cards.push(i, i);
      return { cards: shuffle(cards), matched: Array(MEM_N).fill(null), open: [], score: [0, 0], hints: [null, null], turn: 0, over: false, winner: null, alone: !!(prev && prev.alone), tries: 0 };
    },
    initAlone() { return G.memory.init({ alone: true }); },
    move(s, p, m) {
      if (s.over) return 'Партия окончена';
      if (s.turn !== p) return 'Сейчас не ваш ход';
      const i = m && m.i;
      if (!Number.isInteger(i) || i < 0 || i >= MEM_N) return 'Неверный ход';
      if (s.matched[i] !== null) return 'Эта пара уже собрана';
      if (s.open.length === 2) s.open = [];
      if (s.open.includes(i)) return 'Эта карточка уже открыта';
      s.open.push(i);
      s.hints[p] = null;
      if (s.open.length === 2) {
        const [a, b] = s.open;
        s.tries = (s.tries || 0) + 1;
        if (s.cards[a] === s.cards[b]) { s.matched[a] = s.matched[b] = p; s.score[p]++; s.open = []; G.memory.settle(s); }
        else if (!s.alone) s.turn = 1 - p;
      }
      return null;
    },
    view(s) {
      const shown = (i) => s.matched[i] !== null || s.open.includes(i);
      return { cards: s.cards.map((c, i) => (shown(i) ? c : null)), matched: s.matched.slice(), open: s.open.slice(), score: s.score.slice(), turn: s.turn, over: s.over, winner: s.winner, alone: !!s.alone, tries: s.tries || 0 };
    },
  };

  /* ---------- Мельница ---------- */
  const ML_ADJ = (() => {
    const a = Array.from({ length: 24 }, () => []);
    const link = (x, y) => { a[x].push(y); a[y].push(x); };
    for (let r = 0; r < 3; r++) for (let k = 0; k < 8; k++) link(r * 8 + k, r * 8 + (k + 1) % 8);
    for (let k = 1; k < 8; k += 2) { link(k, 8 + k); link(8 + k, 16 + k); }
    return a;
  })();
  const ML_MILLS = (() => {
    const m = [];
    for (let r = 0; r < 3; r++) for (let k = 0; k < 8; k += 2) m.push([r * 8 + k, r * 8 + (k + 1) % 8, r * 8 + (k + 2) % 8]);
    for (let k = 1; k < 8; k += 2) m.push([k, 8 + k, 16 + k]);
    return m;
  })();
  const mlInMill = (b, pt) => ML_MILLS.some((m) => m.includes(pt) && m.every((q) => b[q] === b[pt]));
  const mlCount = (s, p) => s.board.filter((x) => x === p).length;
  const mlTotal = (s, p) => mlCount(s, p) + s.toPlace[p];
  function mlMoves(s, p) {
    const out = [];
    if (s.rem) {
      const opp = 1 - p, pts = [];
      for (let i = 0; i < 24; i++) if (s.board[i] === opp) pts.push(i);
      const free = pts.filter((i) => !mlInMill(s.board, i));
      for (const i of (free.length ? free : pts)) out.push({ rem: i });
      return out;
    }
    if (s.toPlace[p] > 0) { for (let i = 0; i < 24; i++) if (s.board[i] === null) out.push({ to: i }); return out; }
    const fly = s.flyAll || mlCount(s, p) === 3;
    for (let i = 0; i < 24; i++) {
      if (s.board[i] !== p) continue;
      for (let j = 0; j < 24; j++) if (s.board[j] === null && (fly || ML_ADJ[i].includes(j))) out.push({ from: i, to: j });
    }
    return out;
  }
  /* Итог: меньше трёх фигур или нет ходов у того, чья очередь */
  function mlSettle(s) {
    s.over = false; s.winner = null;
    for (const p of [0, 1]) if (mlTotal(s, p) < 3) { s.over = true; s.winner = 1 - p; return; }
    if (!mlMoves(s, s.turn).length) { s.over = true; s.winner = 1 - s.turn; }
  }
  G.mills = {
    id: 'mills',
    title: 'Мельница',
    blurb: 'Стройте тройки в ряд и снимайте фигуры соперника.',
    rules: 'У каждого по 9 фигур. Сначала фигуры по очереди расставляются на пустые точки, потом двигаются по линиям на соседнюю пустую точку. Тройка своих фигур в ряд по линии называется мельницей: сразу снимите любую фигуру соперника (не из его мельницы, если есть другие). Когда у игрока остаётся три фигуры, он может «прыгать» на любую пустую точку. Проигрывает тот, у кого осталось меньше трёх фигур или нет ходов.',
    seatLabels: ['Светлые', 'Тёмные'],
    adj: ML_ADJ, mills: ML_MILLS, moves: mlMoves, settle: mlSettle, inMill: mlInMill,
    init() { return { board: Array(24).fill(null), toPlace: [9, 9], turn: 0, rem: false, flyAll: false, over: false, winner: null, last: null }; },
    move(s, p, m) {
      if (s.over) return 'Партия окончена';
      if (s.turn !== p) return 'Сейчас не ваш ход';
      if (!m) return 'Неверный ход';
      const ok = mlMoves(s, p).some((x) => x.rem === m.rem && x.to === m.to && x.from === m.from);
      if (!ok) return s.rem ? 'Снимите фигуру соперника' : 'Так ходить нельзя';
      if (s.rem) {
        s.board[m.rem] = null; s.rem = false; s.last = { rem: m.rem };
        s.turn = 1 - p; mlSettle(s); return null;
      }
      if (m.from !== undefined) s.board[m.from] = null; else s.toPlace[p]--;
      s.board[m.to] = p; s.last = { from: m.from === undefined ? null : m.from, to: m.to };
      if (mlInMill(s.board, m.to)) { s.rem = true; if (!mlMoves(s, p).length) s.rem = false; else return null; }
      s.turn = 1 - p; mlSettle(s);
      return null;
    },
    view(s) { return { board: s.board.slice(), toPlace: s.toPlace.slice(), turn: s.turn, rem: s.rem, flyAll: s.flyAll, over: s.over, winner: s.winner, last: s.last }; },
  };

  /* ---------- Виселица ---------- */
  const HG_MAX = 7;
  const HG_LETTERS = 'абвгдежзийклмнопрстуфхцчшщъыьэюя';
  const hgNorm = (x) => String(x || '').trim().toLowerCase().replace(/ё/g, 'е');
  const hgValid = (w) => /^[а-я]{3,12}$/.test(w);
  const hgRandom = () => { const len = 5 + rnd(2); const l = Array.from(wset(len)); return l[rnd(l.length)]; };
  G.hang = {
    id: 'hang',
    title: 'Виселица',
    blurb: 'Один загадывает слово, другой угадывает по буквам.',
    rules: 'Один игрок загадывает слово (от 3 до 12 букв) или берёт случайное, и только он вводит слово. Второй называет буквы: если буква есть в слове, она открывается. Каждая ошибка дорисовывает часть виселицы, на седьмой ошибке угадывающего вешают, и он проигрывает. Можно назвать слово целиком, но неверная попытка тоже считается ошибкой. Если угадывающий откроет всё слово, он побеждает. В новой партии игроки меняются ролями. Буквы «е» и «ё» считаются одной.',
    seatLabels: null,
    max: HG_MAX, letters: HG_LETTERS, valid: hgValid, norm: hgNorm, randomWord: hgRandom,
    free: (m) => !!(m && (m.word || m.random)),
    /* В новой партии роли меняются */
    initAlone() { return { phase: 'play', setter: 1, word: hgRandom(), guessed: [], wrong: 0, turn: 0, over: false, winner: null, alone: true }; },
    init(prev) {
      if (prev && prev.alone) return G.hang.initAlone();
      const setter = prev && prev.setter !== undefined ? 1 - prev.setter : 0;
      return { phase: 'setup', setter, word: null, guessed: [], wrong: 0, turn: setter, over: false, winner: null };
    },
    move(s, p, m) {
      if (s.over) return 'Партия окончена';
      if (!m) return 'Неверный ход';
      const guesser = 1 - s.setter;
      if (s.phase === 'setup') {
        if (p !== s.setter) return 'Сейчас слово загадывает соперник';
        if (m.random) s.word = hgRandom();
        else { const w = hgNorm(m.word); if (!hgValid(w)) return 'Нужно слово из 3-12 русских букв'; s.word = w; }
        s.phase = 'play'; s.turn = guesser;
        return null;
      }
      if (p !== guesser) return 'Вы загадали слово, теперь угадывает соперник';
      if (m.letter !== undefined) {
        const l = hgNorm(m.letter);
        if (!/^[а-я]$/.test(l)) return 'Нужна одна русская буква';
        if (s.guessed.includes(l)) return 'Эта буква уже называлась';
        s.guessed.push(l);
        if (!s.word.includes(l)) s.wrong++;
      } else if (m.word !== undefined) {
        const w = hgNorm(m.word);
        if (!hgValid(w)) return 'Нужно слово из 3-12 русских букв';
        if (w === s.word) s.word.split('').forEach((c) => { if (!s.guessed.includes(c)) s.guessed.push(c); });
        else s.wrong++;
      } else return 'Неверный ход';
      G.hang.settle(s);
      return null;
    },
    /* Итог по текущему состоянию (нужен и после правок админа) */
    settle(s) {
      if (s.phase !== 'play') return;
      s.over = false; s.winner = null;
      if (s.wrong >= HG_MAX) { s.over = true; s.winner = s.setter; }
      else if (s.word.split('').every((c) => s.guessed.includes(c))) { s.over = true; s.winner = 1 - s.setter; }
    },
    mask(s) { return s.word === null ? null : s.word.split('').map((c) => (s.guessed.includes(c) ? c : null)); },
    view(s, p) {
      const isSetter = p === s.setter;
      return {
        phase: s.phase, turn: s.turn, over: s.over, winner: s.winner, max: HG_MAX, setter: s.setter, isSetter,
        hasWord: s.word !== null, word: isSetter ? s.word : null, mask: G.hang.mask(s),
        guessed: s.guessed.slice(), wrong: s.wrong, revealed: s.over ? s.word : null, alone: !!s.alone,
      };
    },
  };

  /* ---------- Тик Так Бумм ---------- */
  const BM_LIVES = 3;
  const bmNorm = (x) => String(x || '').trim().toLowerCase().replace(/ё/g, 'е');
  let BM_SYL = null;
  function bmSyllables() {
    if (BM_SYL) return BM_SYL;
    const cnt = {};
    for (let len = 3; len <= 6; len++) {
      wset(len).forEach((w) => {
        const seen = new Set();
        for (const n of [2, 3]) for (let i = 0; i + n <= w.length; i++) seen.add(w.slice(i, i + n));
        seen.forEach((f) => { cnt[f] = (cnt[f] || 0) + 1; });
      });
    }
    BM_SYL = Object.keys(cnt).filter((f) => cnt[f] >= (f.length === 2 ? 30 : 12) && !/[ъыь]/.test(f[0])).map((f) => [f, cnt[f]]);
    return BM_SYL;
  }
  const bmPick = (hard) => {
    const all = bmSyllables().filter(([f, c]) => (hard ? c < 60 : c >= 60) || false);
    const list = all.length ? all : bmSyllables();
    return list[rnd(list.length)][0];
  };
  function bmWords(syl, used, minlen) {
    const out = [];
    for (let len = Math.max(3, minlen || 3); len <= 6; len++) wset(len).forEach((w) => { if (w.includes(syl) && !used.includes(w)) out.push(w); });
    return out;
  }
  G.boom = {
    id: 'boom',
    title: 'Тик Так Бумм',
    blurb: 'Назови слово со слогом, пока бомба не взорвалась.',
    rules: 'На бомбе написан слог. Игрок, у которого бомба, должен быстро назвать слово из 3-6 букв, где этот слог встречается. Слово принимается, если оно есть в словаре и ещё не называлось. Потом бомба переходит к сопернику с новым слогом. Не успел или не знаешь слова, и бомба взрывается: игрок теряет жизнь (у каждого их по 3), и ход продолжается с новым слогом. У кого жизни закончились, тот проигрывает. На ход даётся 15 секунд, админ может изменить время. Буквы «е» и «ё» считаются одной.',
    seatLabels: null,
    autoTimer: 15,
    lives: BM_LIVES, norm: bmNorm, newSyl: bmPick, words: bmWords,
    init() {
      return { syl: bmPick(false), used: [], lives: [BM_LIVES, BM_LIVES], turn: 0, over: false, winner: null, last: null, rounds: 0, minlen: 3 };
    },
    move(s, p, m) {
      if (s.over) return 'Партия окончена';
      if (p !== s.turn) return 'Сейчас не ваш ход';
      if (!m) return 'Неверный ход';
      if (m.pass) { G.boom.explode(s, p); return null; }
      const w = bmNorm(m.word);
      if (!/^[а-я]{3,6}$/.test(w)) return 'Нужно слово из 3-6 русских букв';
      if (w.length < (s.minlen || 3)) return 'Нужно слово не короче ' + s.minlen + ' букв';
      if (!w.includes(s.syl)) return 'В слове нет слога «' + s.syl.toUpperCase() + '»';
      if (s.used.includes(w)) return 'Это слово уже называли';
      if (!wset(w.length).has(w)) return 'Такого слова нет в словаре';
      s.used.push(w);
      s.last = { seat: p, word: w, boom: false };
      s.rounds++;
      s.syl = bmPick(s.rounds > 6 && Math.random() < 0.5);
      s.turn = 1 - p;
      return null;
    },
    explode(s, p) {
      s.lives[p] = Math.max(0, s.lives[p] - 1);
      s.last = { seat: p, word: null, boom: true, syl: s.syl };
      s.rounds++;
      s.syl = bmPick(false);
      G.boom.settle(s);
    },
    settle(s) {
      s.over = false; s.winner = null;
      if (s.lives[0] <= 0) { s.over = true; s.winner = 1; }
      else if (s.lives[1] <= 0) { s.over = true; s.winner = 0; }
    },
    view(s, p) {
      return { turn: s.turn, over: s.over, winner: s.winner, syl: s.syl, lives: s.lives.slice(), maxLives: BM_LIVES, used: s.used.length, last: s.last, minlen: s.minlen || 3, usedWords: s.used.slice(-8) };
    },
  };

  /* ---------- Хекс ---------- */
  const HX_N = 9;
  const HX_NB = [[-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0]];
  function hxPath(b, p) {
    /* p=0 соединяет левый и правый край, p=1 верх и низ; возвращает цепочку клеток или null */
    const prev = {}, q = [];
    for (let i = 0; i < HX_N; i++) { const [r, c] = p === 0 ? [i, 0] : [0, i]; if (b[r][c] === p) { prev[r * HX_N + c] = -1; q.push([r, c]); } }
    while (q.length) {
      const [r, c] = q.shift();
      if ((p === 0 && c === HX_N - 1) || (p === 1 && r === HX_N - 1)) {
        const path = []; let k = r * HX_N + c;
        while (k !== -1) { path.push([Math.floor(k / HX_N), k % HX_N]); k = prev[k]; }
        return path;
      }
      for (const [dr, dc] of HX_NB) {
        const y = r + dr, x = c + dc;
        if (y < 0 || x < 0 || y >= HX_N || x >= HX_N || b[y][x] !== p || prev[y * HX_N + x] !== undefined) continue;
        prev[y * HX_N + x] = r * HX_N + c; q.push([y, x]);
      }
    }
    return null;
  }
  G.hex = {
    id: 'hex',
    title: 'Хекс',
    blurb: 'Соедините свои стороны цепочкой шестиугольников.',
    rules: 'Поле из шестиугольников 9 на 9. Первый игрок соединяет цепочкой своих камней левый и правый край, второй игрок верхний и нижний. За ход ставится один камень на любую свободную клетку. Ничьих в хексе не бывает: побеждает тот, кто первым замкнёт свою цепочку.',
    seatLabels: ['Красные (слева направо)', 'Синие (сверху вниз)'],
    meta: ['strategy classic', 'hex шестиугольники соединить'],
    N: HX_N, path: hxPath,
    init() { return { board: Array.from({ length: HX_N }, () => Array(HX_N).fill(null)), turn: 0, over: false, winner: null, last: null }; },
    move(s, p, m) {
      if (s.over) return 'Партия окончена';
      if (s.turn !== p) return 'Сейчас не ваш ход';
      if (!m || !int(m.r, 0, HX_N - 1) || !int(m.c, 0, HX_N - 1)) return 'Неверный ход';
      if (s.board[m.r][m.c] !== null) return 'Клетка занята';
      s.board[m.r][m.c] = p; s.last = [m.r, m.c];
      G.hex.settle(s);
      if (!s.over) s.turn = 1 - p;
      return null;
    },
    settle(s) {
      s.over = false; s.winner = null;
      for (const p of [0, 1]) if (hxPath(s.board, p)) { s.over = true; s.winner = p; }
    },
    view(s) {
      const w = s.over ? hxPath(s.board, s.winner) : null;
      return { board: s.board.map((r) => r.slice()), turn: s.turn, over: s.over, winner: s.winner, last: s.last, line: w, n: HX_N };
    },
  };

  /* ---------- Сим ---------- */
  const SIM_E = []; for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) SIM_E.push([a, b]);
  const simEdge = (a, b) => SIM_E.findIndex((e) => (e[0] === a && e[1] === b) || (e[0] === b && e[1] === a));
  function simTri(edges, p) {
    for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) for (let c = b + 1; c < 6; c++) {
      if (edges[simEdge(a, b)] === p && edges[simEdge(b, c)] === p && edges[simEdge(a, c)] === p) return [simEdge(a, b), simEdge(b, c), simEdge(a, c)];
    }
    return null;
  }
  G.sim = {
    id: 'sim',
    title: 'Сим',
    blurb: 'Не соединяйте свои линии в треугольник.',
    rules: 'Шесть точек, между ними 15 возможных линий. Игроки по очереди проводят линию своего цвета между двумя точками. Кто первым замкнёт треугольник из трёх своих линий, тот проигрывает. Линии другого цвета не считаются. Ничьей в этой игре не бывает.',
    seatLabels: null,
    meta: ['strategy', 'сим треугольник линии точки'],
    edges: SIM_E, edge: simEdge, tri: simTri,
    init() { return { edges: Array(15).fill(null), turn: 0, over: false, winner: null, last: null }; },
    move(s, p, m) {
      if (s.over) return 'Партия окончена';
      if (s.turn !== p) return 'Сейчас не ваш ход';
      if (!m || !int(m.e, 0, 14)) return 'Неверный ход';
      if (s.edges[m.e] !== null) return 'Линия уже проведена';
      s.edges[m.e] = p; s.last = m.e;
      G.sim.settle(s);
      if (!s.over) s.turn = 1 - p;
      return null;
    },
    settle(s) {
      s.over = false; s.winner = null;
      for (const p of [0, 1]) { const t = simTri(s.edges, p); if (t) { s.over = true; s.winner = 1 - p; s.tri = t; } }
      if (!s.over) s.tri = null;
      else if (s.edges.every((x) => x !== null) && !s.tri) { s.over = true; s.winner = -1; }
    },
    view(s) { return { edges: s.edges.slice(), turn: s.turn, over: s.over, winner: s.winner, last: s.last, tri: s.tri || null }; },
  };

  /* ---------- Большие крестики-нолики ---------- */
  const UT_LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  const utWin = (c) => { for (const l of UT_LINES) if (c[l[0]] !== null && c[l[0]] !== 'd' && c[l[0]] === c[l[1]] && c[l[1]] === c[l[2]]) return c[l[0]]; return null; };
  const utFull = (c) => c.every((x) => x !== null);
  const utOpen = (s, b) => s.big[b] === null && !s.cells[b].every((x) => x !== null);
  G.utt = {
    id: 'utt',
    title: 'Большие крестики-нолики',
    blurb: 'Девять полей, и каждый ход отправляет соперника на следующее.',
    rules: 'Большое поле состоит из девяти малых. Клетка, в которую вы ходите на малом поле, определяет, на каком малом поле должен ходить соперник. Выигранное малое поле становится вашим. Чтобы победить, выиграйте три малых поля в ряд. Если нужное поле уже занято или заполнено, соперник ходит на любом свободном.',
    seatLabels: null,
    meta: ['strategy', 'крестики нолики ультимативные ultimate'],
    open: utOpen, winOf: utWin,
    init() { return { cells: Array.from({ length: 9 }, () => Array(9).fill(null)), big: Array(9).fill(null), next: -1, turn: 0, over: false, winner: null, last: null }; },
    move(s, p, m) {
      if (s.over) return 'Партия окончена';
      if (s.turn !== p) return 'Сейчас не ваш ход';
      if (!m || !int(m.b, 0, 8) || !int(m.i, 0, 8)) return 'Неверный ход';
      if (s.next !== -1 && s.next !== m.b && utOpen(s, s.next)) return 'Нужно ходить на выделенном поле';
      if (!utOpen(s, m.b)) return 'Это поле уже закрыто';
      if (s.cells[m.b][m.i] !== null) return 'Клетка занята';
      s.cells[m.b][m.i] = p; s.last = [m.b, m.i];
      const w = utWin(s.cells[m.b]);
      if (w !== null) s.big[m.b] = w; else if (utFull(s.cells[m.b])) s.big[m.b] = 'd';
      s.next = utOpen(s, m.i) ? m.i : -1;
      G.utt.settle(s);
      if (!s.over) s.turn = 1 - p;
      return null;
    },
    settle(s) {
      s.over = false; s.winner = null;
      const w = utWin(s.big);
      if (w !== null) { s.over = true; s.winner = w; return; }
      if (s.big.every((x) => x !== null)) {
        s.over = true;
        const a = s.big.filter((x) => x === 0).length, b = s.big.filter((x) => x === 1).length;
        s.winner = a > b ? 0 : a < b ? 1 : -1;
      }
    },
    view(s) {
      const forced = s.next !== -1 && utOpen(s, s.next) ? s.next : -1;
      return { cells: s.cells.map((r) => r.slice()), big: s.big.slice(), next: forced, turn: s.turn, over: s.over, winner: s.winner, last: s.last };
    },
  };

  /* ---------- Конь ---------- */
  const KN_D = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  const knMoves = (s) => KN_D.map(([dr, dc]) => [s.pos[0] + dr, s.pos[1] + dc]).filter(([r, c]) => r >= 0 && c >= 0 && r < 8 && c < 8 && s.used[r][c] === null);
  G.knight = {
    id: 'knight',
    title: 'Конь',
    blurb: 'Двигайте одного коня по очереди, пока у соперника не кончатся ходы.',
    rules: 'На шахматной доске стоит один конь. Игроки по очереди переставляют его ходом коня на клетку, где он ещё не был. Клетка, которую конь покинул, закрывается. Кто не может сделать ход, тот проигрывает.',
    seatLabels: null,
    meta: ['strategy', 'конь шахматная доска ходы'],
    moves: knMoves,
    init() {
      const used = Array.from({ length: 8 }, () => Array(8).fill(null));
      const pos = [rnd(8), rnd(8)];
      used[pos[0]][pos[1]] = -1;
      return { pos, used, turn: 0, over: false, winner: null, count: 0 };
    },
    move(s, p, m) {
      if (s.over) return 'Партия окончена';
      if (s.turn !== p) return 'Сейчас не ваш ход';
      if (!m || !int(m.r, 0, 7) || !int(m.c, 0, 7)) return 'Неверный ход';
      if (!knMoves(s).some(([r, c]) => r === m.r && c === m.c)) return 'Так конь не ходит или клетка закрыта';
      s.used[s.pos[0]][s.pos[1]] = p;
      s.pos = [m.r, m.c]; s.used[m.r][m.c] = -1; s.count++;
      s.turn = 1 - p;
      G.knight.settle(s);
      return null;
    },
    settle(s) {
      s.over = false; s.winner = null;
      if (!knMoves(s).length) { s.over = true; s.winner = 1 - s.turn; }
    },
    view(s) { return { pos: s.pos.slice(), used: s.used.map((r) => r.slice()), turn: s.turn, over: s.over, winner: s.winner, count: s.count, moves: knMoves(s) }; },
  };

  /* ---------- Сто ---------- */
  G.hundred = {
    id: 'hundred',
    title: 'Сто',
    blurb: 'Прибавляйте от 1 до 10, кто первым наберёт 100, тот победил.',
    rules: 'Счёт начинается с нуля. За ход игрок прибавляет к общей сумме число от 1 до 10. Кто первым доведёт сумму ровно до 100, тот побеждает. Есть выигрышная стратегия, но её нужно найти.',
    seatLabels: null,
    meta: ['strategy', 'сто сумма числа считалка'],
    init() { return { total: 0, goal: 100, max: 10, turn: 0, over: false, winner: null, last: null }; },
    move(s, p, m) {
      if (s.over) return 'Партия окончена';
      if (s.turn !== p) return 'Сейчас не ваш ход';
      if (!m || !int(m.n, 1, s.max)) return 'Прибавьте число от 1 до ' + s.max;
      if (s.total + m.n > s.goal) return 'Сумма не может быть больше ' + s.goal;
      s.total += m.n; s.last = { p, n: m.n };
      G.hundred.settle(s);
      if (!s.over) s.turn = 1 - p;
      return null;
    },
    settle(s) { if (s.total >= s.goal && s.last) { s.over = true; s.winner = s.last.p; } else { s.over = false; s.winner = null; } },
    view(s) { return { total: s.total, goal: s.goal, max: s.max, turn: s.turn, over: s.over, winner: s.winner, last: s.last }; },
  };

  /* ---------- Свинья (кости) ---------- */
  G.pig = {
    id: 'pig',
    title: 'Свинья',
    blurb: 'Бросайте кубик и вовремя забирайте очки, пока не выпала единица.',
    rules: 'За ход игрок бросает кубик сколько хочет раз и копит очки в «копилку». Выпала единица: копилка сгорает, и ход переходит к сопернику. Можно в любой момент нажать «Забрать»: очки копилки записываются в счёт, и ход переходит к сопернику. Побеждает тот, кто первым наберёт 100 очков.',
    seatLabels: null,
    meta: ['luck', 'кости кубик свинья pig'],
    init() { return { score: [0, 0], pile: 0, goal: 100, die: null, bust: false, forced: null, turn: 0, over: false, winner: null }; },
    move(s, p, m) {
      if (s.over) return 'Партия окончена';
      if (s.turn !== p) return 'Сейчас не ваш ход';
      if (!m) return 'Неверный ход';
      if (m.roll) {
        const v = s.forced || 1 + rnd(6); s.forced = null; s.die = v; s.bust = false;
        if (v === 1) { s.pile = 0; s.bust = true; s.turn = 1 - p; } else s.pile += v;
        return null;
      }
      if (m.hold) {
        if (!s.pile) return 'Сначала бросьте кубик';
        s.score[p] += s.pile; s.pile = 0; s.die = null; s.bust = false;
        G.pig.settle(s, p);
        if (!s.over) s.turn = 1 - p;
        return null;
      }
      return 'Неверный ход';
    },
    settle(s, p) {
      s.over = false; s.winner = null;
      for (const q of [0, 1]) if (s.score[q] >= s.goal) { s.over = true; s.winner = q; }
    },
    view(s) { return { score: s.score.slice(), pile: s.pile, goal: s.goal, die: s.die, bust: s.bust, turn: s.turn, over: s.over, winner: s.winner }; },
  };

  /* ---------- Кости лжеца ---------- */
  const LD_START = 5;
  const ldRoll = (n) => Array.from({ length: n }, () => 1 + rnd(6));
  const ldHigher = (b, q, f) => !b || q > b.q || (q === b.q && f > b.f);
  G.liars = {
    id: 'liars',
    title: 'Кости лжеца',
    blurb: 'Блефуйте про скрытые кубики и ловите соперника на лжи.',
    rules: 'У каждого по 5 кубиков, свои видны только владельцу. Игрок называет ставку: сколько кубиков с такой гранью лежит на столе у обоих вместе, например «четыре тройки». Следующий должен или повысить ставку (больше кубиков или та же сумма, но грань выше), или сказать «Не верю!». Тогда кубики открываются. Если названное число есть, ошибся тот, кто не поверил, иначе ошибся автор ставки. Ошибившийся теряет один кубик и начинает новый раунд. Без кубиков остаётся проигравший.',
    seatLabels: null,
    meta: ['luck guess', 'кости блеф перудо лжец'],
    roll: ldRoll, higher: ldHigher,
    init() { return { dice: [ldRoll(LD_START), ldRoll(LD_START)], bid: null, turn: 0, over: false, winner: null, last: null, round: 1 }; },
    move(s, p, m) {
      if (s.over) return 'Партия окончена';
      if (s.turn !== p) return 'Сейчас не ваш ход';
      if (!m) return 'Неверный ход';
      const total = s.dice[0].length + s.dice[1].length;
      if (m.call) {
        if (!s.bid) return 'Пока нечему не верить: ставки не было';
        const cnt = s.dice[0].concat(s.dice[1]).filter((x) => x === s.bid.f).length;
        const bidderRight = cnt >= s.bid.q;
        const loser = bidderRight ? p : s.bid.by;
        s.last = { bid: s.bid, count: cnt, dice: [s.dice[0].slice(), s.dice[1].slice()], caller: p, loser };
        s.dice[loser].pop();
        s.bid = null; s.round++;
        G.liars.settle(s);
        if (!s.over) { s.dice = [ldRoll(s.dice[0].length), ldRoll(s.dice[1].length)]; s.turn = loser; }
        return null;
      }
      if (!int(m.q, 1, total) || !int(m.f, 1, 6)) return 'Ставка: от 1 до ' + total + ' кубиков, грань от 1 до 6';
      if (!ldHigher(s.bid, m.q, m.f)) return 'Ставка должна быть выше предыдущей';
      s.bid = { q: m.q, f: m.f, by: p };
      s.turn = 1 - p;
      return null;
    },
    settle(s) {
      s.over = false; s.winner = null;
      if (!s.dice[0].length) { s.over = true; s.winner = 1; } else if (!s.dice[1].length) { s.over = true; s.winner = 0; }
    },
    view(s, p) {
      return {
        myDice: s.dice[p].slice(), oppCount: s.dice[1 - p].length, bid: s.bid, turn: s.turn, over: s.over, winner: s.winner,
        last: s.last, round: s.round, total: s.dice[0].length + s.dice[1].length, oppDice: s.over ? s.dice[1 - p].slice() : null,
      };
    },
  };

  /* ---------- Слово из пяти ---------- */
  const WD_ANS = 'бабка банан банка барыш башня белка берег билет бровь буфет булка вагон ванна ветер вечер вилка вишня вихрь влага волна ворон время выход газон голос гонка гость гроза груша грязь губка дверь дождь досуг дочка дуэль жираф жизнь забор завод загар закат запах зверь земля зебра зерно игрок икона кабан каска кисть класс клоун книга койка комар кошка крыша кубик кукла кулак курок лампа лодка ложка маска масло мечта мешок молот мороз мотор налог нитка носок обувь огонь озеро орган осень осина отель отряд охота пакет палец палка парта пенал перец песня песок печка пилот пират пирог плечо плита погон поезд полка порог поток почта птица радио рамка речка рынок сабля салат самбо свеча север скала склад слива слово смола сосна спина спорт ссора стадо стена стиль столб стопа страх сумка тайга танец топор трава труба туман тропа тучка улица фасад фляга форма фрукт халат хвост холод чайка чашка шахта шапка шарик шмель шоссе штора шторм щетка экран ягода'.split(' ');
  const wdFeedback = (word, guess) => {
    const fb = Array(5).fill(0), left = {};
    for (let i = 0; i < 5; i++) { if (guess[i] === word[i]) fb[i] = 2; else left[word[i]] = (left[word[i]] || 0) + 1; }
    for (let i = 0; i < 5; i++) if (!fb[i] && left[guess[i]]) { fb[i] = 1; left[guess[i]]--; }
    return fb;
  };
  const wdTries = (s, p) => 6 + (s.extra ? s.extra[p] : 0);
  G.wordle = {
    id: 'wordle',
    title: 'Слово из пяти',
    blurb: 'Угадайте загаданное слово из пяти букв за шесть попыток.',
    rules: 'Загадано слово из пяти букв (существительное). За ход называйте любое существительное из пяти букв. Зелёная буква стоит на своём месте, жёлтая есть в слове, но стоит в другом месте, серой в слове нет. На слово даётся шесть попыток. В игре вдвоём слово общее, игроки ходят по очереди, и побеждает тот, кто угадает первым. Если один уже угадал, второй может успеть на последней попытке и свести игру вничью. Буквы «е» и «ё» считаются одной.',
    seatLabels: null,
    meta: ['words guess', 'wordle вордл слово пять букв'],
    feedback: wdFeedback, answers: WD_ANS, tries: wdTries,
    initAlone() { const s = G.wordle.init(); s.alone = true; return s; },
    init(prev) {
      return { word: WD_ANS[rnd(WD_ANS.length)], guesses: [[], []], extra: [0, 0], hints: [[], []], done0: false, turn: 0, over: false, winner: null, alone: !!(prev && prev.alone) };
    },
    move(s, p, m) {
      if (s.over) return 'Партия окончена';
      if (s.turn !== p) return 'Сейчас не ваш ход';
      const w = String((m && m.word) || '').trim().toLowerCase().replace(/ё/g, 'е');
      if (!/^[а-я]{5}$/.test(w)) return 'Нужно слово из пяти русских букв';
      if (!wset(5).has(w)) return 'Такого слова нет в словаре';
      if (s.guesses[p].some((x) => x.w === w)) return 'Это слово вы уже называли';
      if (s.guesses[p].length >= wdTries(s, p)) return 'Попытки закончились';
      s.guesses[p].push({ w, fb: wdFeedback(s.word, w) });
      G.wordle.settle(s, p);
      return null;
    },
    settle(s, p) {
      const win = (q) => s.guesses[q].some((x) => x.w === s.word);
      const out = (q) => !win(q) && s.guesses[q].length >= wdTries(s, q);
      s.over = false; s.winner = null;
      if (s.alone) {
        if (win(0)) { s.over = true; s.winner = 0; } else if (out(0)) { s.over = true; s.winner = 1; }
        return;
      }
      const q = p === undefined ? s.turn : p;
      if (win(q)) {
        if (q === 0 && !win(1) && !out(1)) { s.done0 = true; s.turn = 1; return; }
        s.over = true; s.winner = q === 0 ? 0 : (win(0) ? -1 : 1); return;
      }
      if (s.done0 && q === 1) { s.over = true; s.winner = 0; return; }
      if (out(0) && out(1)) { s.over = true; s.winner = -1; return; }
      s.turn = out(1 - q) ? q : 1 - q;
    },
    view(s, p) {
      return {
        mine: s.guesses[p].map((x) => ({ w: x.w, fb: x.fb.slice() })),
        opp: s.guesses[1 - p].map((x) => ({ fb: x.fb.slice() })),
        tries: wdTries(s, p), oppTries: wdTries(s, 1 - p), hints: s.hints[p].slice(), turn: s.turn, over: s.over, winner: s.winner,
        word: s.over ? s.word : null, alone: !!s.alone, oppDone: s.done0 && p === 1,
      };
    },
  };

  /* ---------- Лиса и гончие ---------- */
  const FX_IN = (r, c) => r >= 0 && c >= 0 && r < 8 && c < 8;
  function fxMoves(s, p) {
    const out = [];
    if (p === 0) {
      for (const [dr, dc] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
        const r = s.fox[0] + dr, c = s.fox[1] + dc;
        if (FX_IN(r, c) && !s.hounds.some((h) => h[0] === r && h[1] === c)) out.push({ to: [r, c] });
      }
    } else {
      s.hounds.forEach((h, i) => {
        for (const [dr, dc] of (s.back ? [[1, -1], [1, 1], [-1, -1], [-1, 1]] : [[1, -1], [1, 1]])) {
          const r = h[0] + dr, c = h[1] + dc;
          if (FX_IN(r, c) && !(s.fox[0] === r && s.fox[1] === c) && !s.hounds.some((x) => x[0] === r && x[1] === c)) out.push({ from: [h[0], h[1]], to: [r, c], i });
        }
      });
    }
    return out;
  }
  G.fox = {
    id: 'fox',
    title: 'Лиса и гончие',
    blurb: 'Одна лиса против четырёх гончих на шахматной доске.',
    rules: 'Все фигуры ходят по тёмным клеткам по диагонали. Первый игрок управляет лисой, она ходит на одну клетку в любую сторону. Второй игрок управляет четырьмя гончими, которые ходят на одну клетку только вперёд (вниз). Лиса побеждает, если доберётся до верхнего ряда. Гончие побеждают, если лиса не может сделать ход.',
    seatLabels: ['Лиса', 'Гончие'],
    meta: ['strategy classic', 'лиса гончие шашки диагональ'],
    moves: fxMoves,
    init() { return { fox: [7, 4], hounds: [[0, 1], [0, 3], [0, 5], [0, 7]], back: false, turn: 0, over: false, winner: null, last: null }; },
    move(s, p, m) {
      if (s.over) return 'Партия окончена';
      if (s.turn !== p) return 'Сейчас не ваш ход';
      if (!m || !Array.isArray(m.to)) return 'Неверный ход';
      const ok = fxMoves(s, p).find((x) => x.to[0] === m.to[0] && x.to[1] === m.to[1] && (p === 0 || (m.from && x.from[0] === m.from[0] && x.from[1] === m.from[1])));
      if (!ok) return p === 0 ? 'Лиса так не ходит' : 'Эта гончая так не ходит';
      if (p === 0) s.fox = ok.to.slice(); else s.hounds[ok.i] = ok.to.slice();
      s.last = ok.to.slice();
      s.turn = 1 - p;
      G.fox.settle(s);
      return null;
    },
    settle(s) {
      s.over = false; s.winner = null;
      if (s.fox[0] === 0) { s.over = true; s.winner = 0; return; }
      if (!fxMoves(s, s.turn).length) { s.over = true; s.winner = s.turn === 0 ? 1 : 0; }
    },
    view(s) { return { fox: s.fox.slice(), hounds: s.hounds.map((h) => h.slice()), turn: s.turn, over: s.over, winner: s.winner, last: s.last, moves: fxMoves(s, s.turn), back: !!s.back }; },
  };

  /* ---------- Бинго ---------- */
  const BG_LINES = [];
  for (let i = 0; i < 5; i++) { BG_LINES.push([0, 1, 2, 3, 4].map((j) => i * 5 + j), [0, 1, 2, 3, 4].map((j) => j * 5 + i)); }
  BG_LINES.push([0, 6, 12, 18, 24], [4, 8, 12, 16, 20]);
  const bgValid = (b) => Array.isArray(b) && b.length === 25 && b.every((x) => Number.isInteger(x) && x >= 1 && x <= 25) && new Set(b).size === 25;
  const bgLines = (board, called) => (board ? BG_LINES.filter((l) => l.every((i) => called.includes(board[i]))).length : 0);
  G.bingo = {
    id: 'bingo',
    title: 'Бинго',
    blurb: 'Расставьте числа на своём поле и вычёркивайте названные.',
    rules: 'Каждый игрок тайно расставляет числа от 1 до 25 по клеткам своего поля 5 на 5 (или берёт случайную расстановку). Потом игроки по очереди называют любое число, которого ещё не было: оно вычёркивается на полях у обоих. Строка, столбец или диагональ, где вычеркнуто всё, приносит одну букву слова Б-И-Н-Г-О. Побеждает тот, кто первым соберёт пять линий. Если у обоих пятая линия появилась от одного числа, ничья.',
    seatLabels: null,
    meta: ['luck guess', 'бинго числа поле лото'],
    lines: BG_LINES, countLines: bgLines, valid: bgValid,
    shuffleBoard() { const a = []; for (let i = 1; i <= 25; i++) a.push(i); return shuffle(a); },
    free: (m) => !!(m && (m.board || m.random)),
    init() { return { phase: 'setup', boards: [null, null], called: [], goal: 5, turn: 0, over: false, winner: null, last: null }; },
    move(s, p, m) {
      if (s.over) return 'Партия окончена';
      if (!m) return 'Неверный ход';
      if (s.phase === 'setup') {
        if (s.boards[p]) return 'Вы уже расставили числа';
        if (m.random) { const a = []; for (let i = 1; i <= 25; i++) a.push(i); s.boards[p] = shuffle(a); }
        else if (bgValid(m.board)) s.boards[p] = m.board.slice();
        else return 'Нужно расставить все числа от 1 до 25 по одному разу';
        if (s.boards[0] && s.boards[1]) { s.phase = 'play'; s.turn = rnd(2); }
        return null;
      }
      if (s.turn !== p) return 'Сейчас не ваш ход';
      if (!int(m.n, 1, 25)) return 'Назовите число от 1 до 25';
      if (s.called.includes(m.n)) return 'Это число уже называли';
      s.called.push(m.n); s.last = { p, n: m.n };
      G.bingo.settle(s, p);
      if (!s.over) s.turn = 1 - p;
      return null;
    },
    settle(s, p) {
      if (s.phase !== 'play') return;
      s.over = false; s.winner = null;
      const a = bgLines(s.boards[0], s.called) >= s.goal, b = bgLines(s.boards[1], s.called) >= s.goal;
      if (a && b) { s.over = true; s.winner = -1; } else if (a) { s.over = true; s.winner = 0; } else if (b) { s.over = true; s.winner = 1; }
    },
    view(s, p) {
      return {
        phase: s.phase, ready: [!!s.boards[p], !!s.boards[1 - p]], turn: s.turn, over: s.over, winner: s.winner, goal: s.goal,
        called: s.called.slice(), board: s.boards[p] ? s.boards[p].slice() : null, last: s.last,
        myLines: bgLines(s.boards[p], s.called), oppLines: bgLines(s.boards[1 - p], s.called), oppBoard: s.over ? s.boards[1 - p] : null,
      };
    },
  };

  /* ---------- Сколько весит? ---------- */
  const WG_ITEMS = [
    ['🍎', 'Яблоко среднее', 180], ['🍌', 'Банан с кожурой', 150], ['🍊', 'Апельсин', 200], ['🍋', 'Лимон', 100], ['🍉', 'Арбуз средний', 5000],
    ['🥚', 'Куриное яйцо', 60], ['🥕', 'Морковь', 80], ['🥔', 'Картофелина', 150], ['🍞', 'Буханка хлеба', 450], ['🍫', 'Плитка шоколада', 100],
    ['🥛', 'Стакан молока', 250], ['📱', 'Смартфон', 190], ['💻', 'Ноутбук', 1800], ['🎧', 'Большие наушники', 280], ['📖', 'Толстая книга в твёрдой обложке', 800],
    ['⚽', 'Футбольный мяч', 430], ['🏀', 'Баскетбольный мяч', 600], ['🎾', 'Теннисный мяч', 58], ['🏐', 'Волейбольный мяч', 270], ['🔑', 'Ключ от квартиры', 10],
    ['🪙', 'Монета в 10 рублей', 6], ['✏️', 'Карандаш', 6], ['🖊️', 'Шариковая ручка', 8], ['✂️', 'Ножницы', 90], ['🔨', 'Молоток', 600],
    ['👟', 'Кроссовок', 300], ['🧦', 'Носок', 40], ['🧢', 'Бейсболка', 100], ['🎒', 'Пустой рюкзак', 800], ['☂️', 'Складной зонт', 400],
    ['🚲', 'Велосипед', 12000], ['🐈', 'Домашняя кошка', 4500], ['🥄', 'Столовая ложка', 40], ['🍳', 'Сковорода', 1200], ['🫖', 'Электрочайник пустой', 1000],
    ['🧴', 'Бутылка воды 0,5 л', 520], ['🍾', 'Полная бутылка шампанского', 1300], ['🥫', 'Банка зелёного горошка', 400], ['🧂', 'Пачка соли', 1000], ['🍚', 'Пачка риса', 900],
    ['🧈', 'Пачка масла', 180], ['🪥', 'Зубная щётка', 20], ['🧼', 'Кусок мыла', 90], ['🔋', 'Батарейка АА', 24], ['🎸', 'Акустическая гитара', 2000],
    ['🖥️', 'Монитор', 4000], ['⌚', 'Наручные часы', 80], ['🕶️', 'Солнечные очки', 30], ['🧱', 'Кирпич', 3500], ['🏋️', 'Гиря', 16000],
    ['🎃', 'Тыква', 4000], ['🍍', 'Ананас', 1500], ['🥥', 'Кокос', 700], ['🍇', 'Гроздь винограда', 500], ['🍅', 'Помидор', 120],
    ['🧅', 'Луковица', 100], ['🥦', 'Кочан брокколи', 300], ['🚗', 'Легковой автомобиль', 1500000], ['🐘', 'Африканский слон', 5000000], ['🪑', 'Деревянный стул', 5000],
  ];
  const wgFmt = (g) => (g >= 1000000 ? (Math.round(g / 10000) / 100) + ' т' : g >= 1000 ? (Math.round(g / 10) / 100) + ' кг' : g + ' г');
  const wgErr = (g, t) => (g > 0 ? Math.abs(Math.log(g / t)) : 99);
  const wgAcc = (g, t) => Math.max(0, Math.round(100 - 100 * Math.abs(g - t) / t));
  G.weigh = {
    id: 'weigh',
    title: 'Сколько весит?',
    blurb: 'Угадайте вес предмета: кто ближе, тот берёт раунд.',
    rules: 'Показывается предмет, например яблоко или велосипед. Оба игрока тайно называют, сколько он весит (в граммах или килограммах). Кто ближе к настоящему весу, получает очко. Ближе считается по отношению, а не по разнице: ошибка в 100 г на яблоке серьёзнее, чем на арбузе. Игра идёт пять раундов, больше очков у того, кто выиграл больше раундов. В одиночной игре считается средняя точность.',
    seatLabels: null,
    meta: ['guess luck', 'вес предмета граммы килограммы взвешивать'],
    items: WG_ITEMS, fmt: wgFmt, err: wgErr, acc: wgAcc,
    init(prev) {
      return { order: shuffle(WG_ITEMS.map((_, i) => i)), picks: [null, null], score: [0, 0], history: [], rounds: 5, w: null, turn: -1, over: false, winner: null, alone: !!(prev && prev.alone), total: 0 };
    },
    initAlone() { return G.weigh.init({ alone: true }); },
    cur(s) { const it = WG_ITEMS[s.order[s.history.length % s.order.length]]; return { e: it[0], n: it[1], w: s.w || it[2] }; },
    move(s, p, m) {
      if (s.over) return 'Партия окончена';
      if (s.alone && p !== 0) return 'В одиночной игре отвечает один игрок';
      const g = m && Number(m.g);
      if (!Number.isFinite(g) || g < 1 || g > 100000000) return 'Введите вес от 1 г до 100 т';
      if (s.picks[p] !== null) return 'Вы уже назвали вес';
      s.picks[p] = Math.round(g);
      if (s.alone) { s.picks[1] = s.picks[0]; } else if (s.picks[0] === null || s.picks[1] === null) return null;
      G.weigh.resolve(s);
      return null;
    },
    resolve(s) {
      const it = G.weigh.cur(s), a = s.picks[0], b = s.alone ? null : s.picks[1];
      const ea = wgErr(a, it.w), eb = s.alone ? 99 : wgErr(b, it.w);
      let w = s.alone ? 0 : Math.abs(ea - eb) < 1e-9 ? -1 : ea < eb ? 0 : 1;
      s.history.push({ e: it.e, n: it.n, t: it.w, a, b, w });
      s.picks = [null, null]; s.w = null;
      if (s.alone) s.total += wgAcc(a, it.w); else if (w >= 0) s.score[w]++;
      G.weigh.settle(s);
    },
    settle(s) {
      if (s.history.length < s.rounds) return;
      s.over = true;
      s.winner = s.alone ? 0 : s.score[0] === s.score[1] ? -1 : s.score[0] > s.score[1] ? 0 : 1;
    },
    view(s, p) {
      const it = G.weigh.cur(s);
      return {
        simul: true, turn: -1, over: s.over, winner: s.winner, score: s.score.slice(), round: Math.min(s.history.length + 1, s.rounds), rounds: s.rounds,
        item: { e: it.e, n: it.n }, mine: s.picks[p], oppPicked: s.picks[1 - p] !== null, history: s.history, alone: !!s.alone,
        avg: s.alone && s.history.length ? Math.round(s.total / s.history.length) : null,
      };
    },
  };

  G.order = ['ttt', 'c4', 'reversi', 'checkers', 'bs', 'durak', 'gomoku', 'dots', 'rps', 'bulls', 'domino', 'bj21', 'ladder', 'chess', 'bus', 'kalah', 'nim', 'memory', 'mills', 'hang', 'boom', 'hex', 'sim', 'utt', 'knight', 'hundred', 'pig', 'liars', 'wordle', 'fox', 'bingo', 'weigh'];
  root.Games = G;
  if (typeof module !== 'undefined' && module.exports) module.exports = G;
})(typeof window !== 'undefined' ? window : globalThis);
