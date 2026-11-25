/* Модификаторы партии. Чистые функции без DOM: работают и в браузере, и в Node.
 *
 * Есть два вида модификаторов:
 *   persistent - включаются и действуют, пока администратор их не снимет
 *                (заморозить игрока, скрыть игру от игрока, заблокировать столбец ...);
 *   action     - применяются один раз и меняют состояние партии
 *                (поставить знак, выдать карты, сменить козырь, дать лишний ход ...).
 *
 * Состояние партии меняет только хозяин стола, поэтому скрытая информация
 * вырезается на его стороне: игрок получает уже готовый view без секретов.
 */
(function (root) {
  'use strict';
  const G = root.Games || require('./games.js');
  const M = {};

  const SEAT = { key: 'seat', label: 'Игрок', type: 'seat' };
  const num = (key, label, min, max) => ({ key, label, type: 'num', min, max });
  const sel = (key, label, options) => ({ key, label, type: 'select', options });
  const TURN_GAMES = ['ttt', 'c4', 'reversi', 'checkers', 'bs'];

  const ALL = [
    /* ----- для всех игр ----- */
    { id: 'freeze', kind: 'persistent', title: 'Заморозить игрока', params: [SEAT],
      desc: 'Игрок не может делать ходы, пока модификатор включён.' },
    { id: 'blind', kind: 'persistent', title: 'Скрыть игру от игрока', params: [SEAT],
      desc: 'Игрок не видит поле. В «Дураке» ему скрыты лица своих и столовых карт, но ходить он может по месту карты.' },
    { id: 'undo', kind: 'action', title: 'Отменить последний ход', params: [],
      desc: 'Возвращает партию на один ход назад.' },
    { id: 'setturn', kind: 'action', title: 'Передать ход игроку', params: [SEAT], games: TURN_GAMES,
      desc: 'Ход сразу переходит к выбранному игроку.' },
    { id: 'extra', kind: 'action', title: 'Дополнительный ход', params: [SEAT], games: TURN_GAMES,
      desc: 'Игрок сделает ещё один ход подряд после своего следующего хода.' },

    /* ----- крестики-нолики ----- */
    { id: 'ttt_set', kind: 'action', title: 'Поставить или стереть знак', games: ['ttt'],
      params: [num('cell', 'Клетка (1-9)', 1, 9), sel('value', 'Что поставить', [['0', 'Крестик'], ['1', 'Нолик'], ['x', 'Очистить']])],
      desc: 'Клетки считаются слева направо, сверху вниз.' },
    { id: 'play_ttt', kind: 'action', title: 'Сходить за игрока', games: ['ttt'],
      params: [SEAT, num('cell', 'Клетка (1-9)', 1, 9)], desc: 'Ход делается за выбранного игрока, даже если сейчас не его очередь.' },

    /* ----- четыре в ряд ----- */
    { id: 'c4_block', kind: 'persistent', title: 'Заблокировать столбец', games: ['c4'],
      params: [num('col', 'Столбец (1-7)', 1, 7)], desc: 'В этот столбец нельзя бросать фишки.' },
    { id: 'c4_pop', kind: 'action', title: 'Убрать верхнюю фишку', games: ['c4'],
      params: [num('col', 'Столбец (1-7)', 1, 7)], desc: 'Верхняя фишка столбца исчезает, остальные остаются на местах.' },
    { id: 'play_c4', kind: 'action', title: 'Сходить за игрока', games: ['c4'],
      params: [SEAT, num('col', 'Столбец (1-7)', 1, 7)], desc: 'Фишка бросается за выбранного игрока.' },

    /* ----- реверси ----- */
    { id: 'rev_set', kind: 'action', title: 'Поставить или убрать фишку', games: ['reversi'],
      params: [num('row', 'Ряд (1-8)', 1, 8), num('col', 'Колонка (1-8)', 1, 8), sel('value', 'Что поставить', [['0', 'Чёрную'], ['1', 'Белую'], ['x', 'Убрать']])],
      desc: 'Фишки вокруг не переворачиваются.' },
    { id: 'play_rev', kind: 'action', title: 'Сходить за игрока', games: ['reversi'],
      params: [SEAT, num('row', 'Ряд (1-8)', 1, 8), num('col', 'Колонка (1-8)', 1, 8)], desc: 'Ход должен быть разрешён правилами.' },

    /* ----- шашки ----- */
    { id: 'chk_set', kind: 'action', title: 'Поставить или убрать шашку', games: ['checkers'],
      params: [num('row', 'Ряд (1-8)', 1, 8), num('col', 'Колонка (1-8)', 1, 8),
        sel('value', 'Что поставить', [['w', 'Белая шашка'], ['W', 'Белая дамка'], ['b', 'Чёрная шашка'], ['B', 'Чёрная дамка'], ['x', 'Убрать']])],
      desc: 'Ряды считаются сверху, колонки слева. Ставить можно только на тёмные клетки.' },

    /* ----- морской бой ----- */
    { id: 'bs_reveal', kind: 'persistent', title: 'Показать игроку вражеские корабли', games: ['bs'], params: [SEAT],
      desc: 'Игрок видит расстановку соперника на своём поле выстрелов.' },

    /* ----- дурак ----- */
    { id: 'dk_peek', kind: 'persistent', title: 'Показать игроку карты соперника', games: ['durak'], params: [SEAT],
      desc: 'Игрок видит руку соперника всю партию.' },
    { id: 'dk_hidetrump', kind: 'persistent', title: 'Спрятать козырь от всех', games: ['durak'], params: [],
      desc: 'Игроки не видят козырную масть, но правила работают как обычно.' },
    { id: 'dk_deal', kind: 'action', title: 'Выдать карты из колоды', games: ['durak'],
      params: [SEAT, num('n', 'Сколько карт', 1, 6)], desc: 'Карты берутся сверху колоды.' },
    { id: 'dk_discard', kind: 'action', title: 'Забрать случайные карты', games: ['durak'],
      params: [SEAT, num('n', 'Сколько карт', 1, 6)], desc: 'Карты выходят из игры.' },
    { id: 'dk_trump', kind: 'action', title: 'Сменить козырную масть', games: ['durak'],
      params: [sel('suit', 'Новый козырь', [['S', '♠ Пики'], ['H', '♥ Червы'], ['D', '♦ Бубны'], ['C', '♣ Трефы']])],
      desc: 'Масть меняется сразу, карты на руках остаются.' },
  ];

  M.catalog = (gameId) => ALL.filter((d) => !d.games || d.games.includes(gameId));
  M.def = (id) => ALL.find((d) => d.id === id) || null;

  const seatLabels = (gameId) => (G[gameId] && G[gameId].seatLabels) || ['Игрок 1', 'Игрок 2'];
  M.seatName = (gameId, seat) => seatLabels(gameId)[seat] || 'Игрок';

  /* Проверяет и приводит параметры к нужным типам. Возвращает {params} или {error}. */
  M.normalize = (gameId, id, raw) => {
    const def = M.def(id);
    if (!def) return { error: 'Неизвестный модификатор' };
    if (def.games && !def.games.includes(gameId)) return { error: 'Не подходит к этой игре' };
    const out = {};
    for (const p of def.params) {
      const v = raw ? raw[p.key] : undefined;
      if (p.type === 'seat') {
        const n = Number(v);
        if (n !== 0 && n !== 1) return { error: 'Выберите игрока' };
        out[p.key] = n;
      } else if (p.type === 'num') {
        const n = Number(v);
        if (!Number.isInteger(n) || n < p.min || n > p.max) return { error: `${p.label}: число от ${p.min} до ${p.max}` };
        out[p.key] = n;
      } else {
        const s = String(v);
        if (!p.options.some((o) => o[0] === s)) return { error: `${p.label}: выберите значение` };
        out[p.key] = s;
      }
    }
    return { params: out, def };
  };

  const hasOver = (s) => s.over;
  const inPlay = (gameId, s) => !s.over && !(gameId === 'bs' && s.phase !== 'play');

  /* Вызывается перед ходом игрока. Возвращает текст ошибки или null. */
  M.guard = (gameId, s, p, m, mods) => {
    for (const mod of mods) {
      if (mod.id === 'freeze' && mod.params.seat === p) return 'Администратор запретил вам ходить';
      if (mod.id === 'c4_block' && gameId === 'c4' && m && m.c === mod.params.col - 1) return 'Этот столбец заблокирован';
    }
    return null;
  };

  /* Вызывается после успешного хода игрока p: выдаёт дополнительные ходы. */
  M.after = (gameId, s, p) => {
    const ex = s._extra;
    if (!ex || !ex[p] || s.over || s.turn === p) return;
    if (gameId === 'bs' && s.phase !== 'play') return;
    const g = G[gameId];
    if (g.legal && !g.legal(s.board, p).length) return;
    ex[p]--;
    s.turn = p;
  };

  /* ----- что видит игрок ----- */
  const nulls = (r, c) => Array.from({ length: r }, () => Array(c).fill(null));
  const zeros = (n) => Array.from({ length: n }, () => Array(n).fill(0));
  const fleetGrid = (ships) => {
    const g = zeros(10);
    ships.forEach((sh) => sh.cells.forEach(([y, x]) => { g[y][x] = 1; }));
    return g;
  };
  const BACK = () => ({ r: 0, s: '?' });

  function blind(gameId, v) {
    if (gameId === 'ttt') { v.board = Array(9).fill(null); v.line = null; }
    else if (gameId === 'c4') { v.board = nulls(6, 7); v.line = null; v.last = null; }
    else if (gameId === 'reversi' || gameId === 'checkers') { v.board = nulls(8, 8); v.last = null; }
    else if (gameId === 'bs') { v.mine = zeros(10); v.incoming = zeros(10); v.myShots = zeros(10); v.last = null; v.oppFleet = null; }
    else if (gameId === 'durak') {
      v.hand = v.hand.map((c, i) => ({ r: 0, s: '?', i }));
      v.table = v.table.map((t) => ({ a: BACK(), d: t.d ? BACK() : null }));
      v.oppHand = null;
    }
    v.blind = true;
  }

  /* Подпись активных модификаторов для баннера у игроков. */
  M.note = (gameId, mod) => {
    const def = M.def(mod.id);
    if (!def) return '';
    const parts = [];
    for (const p of def.params) {
      const val = mod.params[p.key];
      if (p.type === 'seat') parts.push(M.seatName(gameId, val));
      else if (p.type === 'num') parts.push(String(val));
      else { const o = p.options.find((x) => x[0] === val); if (o) parts.push(o[1]); }
    }
    return def.title + (parts.length ? ': ' + parts.join(', ') : '');
  };

  /* view игрока p с учётом модификаторов.
   * opts.god - вид администратора: всё открыто, скрытие игнорируется.
   * opts.announce - добавить в view список активных модификаторов. */
  M.view = (gameId, s, p, mods, opts) => {
    const god = !!(opts && opts.god);
    const v = JSON.parse(JSON.stringify(G[gameId].view(s, p)));
    if (god) {
      if (gameId === 'bs') v.oppFleet = fleetGrid(s.fleets[1 - p]);
      if (gameId === 'durak') v.oppHand = s.hands[1 - p].map((c) => ({ r: c.r, s: c.s }));
    }
    for (const mod of mods) {
      const seat = mod.params.seat;
      if (mod.id === 'blind' && seat === p && !god) blind(gameId, v);
      else if (mod.id === 'bs_reveal' && gameId === 'bs' && seat === p) v.oppFleet = fleetGrid(s.fleets[1 - p]);
      else if (mod.id === 'dk_peek' && gameId === 'durak' && seat === p) v.oppHand = s.hands[1 - p].map((c) => ({ r: c.r, s: c.s }));
      else if (mod.id === 'dk_hidetrump' && gameId === 'durak' && !god) { v.trump = '?'; v.trumpCard = null; }
    }
    if (opts && opts.announce) v.modNotes = mods.map((m) => M.note(gameId, m));
    return v;
  };

  /* ----- одноразовые действия ----- */
  const LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  function tttRecheck(s) {
    s.over = false; s.winner = null; s.line = null;
    for (const l of LINES) {
      const v = s.board[l[0]];
      if (v !== null && v === s.board[l[1]] && v === s.board[l[2]]) { s.over = true; s.winner = v; s.line = l; return; }
    }
    if (s.board.every((x) => x !== null)) { s.over = true; s.winner = -1; }
  }
  function revRecheck(s) {
    s.over = false; s.winner = null;
    const L = G.reversi.legal;
    if (L(s.board, s.turn).length) return;
    if (L(s.board, 1 - s.turn).length) { s.turn = 1 - s.turn; return; }
    let a = 0, b = 0;
    for (const row of s.board) for (const x of row) { if (x === 0) a++; else if (x === 1) b++; }
    s.over = true; s.winner = a > b ? 0 : b > a ? 1 : -1;
  }
  function playAs(gameId, s, seat, move) {
    if (s.over) return 'Партия окончена';
    const saved = s.turn;
    s.turn = seat;
    const e = G[gameId].move(s, seat, move);
    if (e) s.turn = saved;
    return e;
  }

  /* Меняет состояние s. Возвращает текст ошибки или null. 'undo' обрабатывает хозяин стола. */
  M.run = (gameId, s, id, a) => {
    switch (id) {
      case 'setturn':
        if (!inPlay(gameId, s)) return 'Сейчас нельзя передать ход';
        s.turn = a.seat; return null;
      case 'extra':
        if (!inPlay(gameId, s)) return 'Сейчас нельзя выдать ход';
        s._extra = s._extra || [0, 0];
        s._extra[a.seat]++; return null;
      case 'ttt_set':
        s.board[a.cell - 1] = a.value === 'x' ? null : Number(a.value);
        tttRecheck(s); return null;
      case 'play_ttt': return playAs('ttt', s, a.seat, { i: a.cell - 1 });
      case 'c4_pop': {
        let r = 0;
        while (r < 6 && s.board[r][a.col - 1] === null) r++;
        if (r === 6) return 'Столбец пуст';
        s.board[r][a.col - 1] = null;
        s.over = false; s.winner = null; s.line = null; s.last = null;
        return null;
      }
      case 'play_c4': return playAs('c4', s, a.seat, { c: a.col - 1 });
      case 'rev_set':
        s.board[a.row - 1][a.col - 1] = a.value === 'x' ? null : Number(a.value);
        s.last = null; revRecheck(s); return null;
      case 'play_rev': return playAs('reversi', s, a.seat, { r: a.row - 1, c: a.col - 1 });
      case 'chk_set': {
        const r = a.row - 1, c = a.col - 1;
        if ((r + c) % 2 !== 1) return 'Шашки стоят только на тёмных клетках';
        s.board[r][c] = a.value === 'x' ? null : a.value;
        s.last = null; s.over = false; s.winner = null;
        if (!G.checkers.legal(s.board, s.turn).length) { s.over = true; s.winner = 1 - s.turn; }
        return null;
      }
      case 'dk_deal': {
        if (!s.deck.length) return 'Колода пуста';
        for (let i = 0; i < a.n && s.deck.length; i++) s.hands[a.seat].push(s.deck.pop());
        return null;
      }
      case 'dk_discard': {
        if (!s.hands[a.seat].length) return 'У игрока нет карт';
        for (let i = 0; i < a.n && s.hands[a.seat].length; i++) {
          s.hands[a.seat].splice(Math.floor(Math.random() * s.hands[a.seat].length), 1);
        }
        return null;
      }
      case 'dk_trump':
        s.trump = a.suit;
        s.trumpCard = { r: s.trumpCard.r, s: a.suit };
        return null;
      default: return 'Неизвестное действие';
    }
  };

  /* SHA-256 в виде hex: нужен для проверки пароля администратора (работает по https и на localhost). */
  M.sha256 = async (text) => {
    const bytes = new TextEncoder().encode(text);
    const subtle = (root.crypto && root.crypto.subtle) || require('crypto').webcrypto.subtle;
    const buf = await subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  };

  root.Mods = M;
  if (typeof module !== 'undefined' && module.exports) module.exports = M;
})(typeof window !== 'undefined' ? window : globalThis);
