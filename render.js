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
  const RANK = { 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10', 11: 'В', 12: 'Д', 13: 'К', 14: 'Т' };
  const LETTERS = 'АБВГДЕЖЗИК'.split('');
  const RPS_NAME = { r: 'Камень', s: 'Ножницы', p: 'Бумага' };
  const ui = { word: '', promo: null, nim: null, mill: null, path: null, sel: null, key: '', guess: '', side: 'R', wgVal: '', wgUnit: 1 };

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
      if (v.alone && game.id === 'weigh') return { text: 'Игра окончена', tone: 'win' };
      if (v.winner === -1) return { text: 'Ничья', tone: '' };
      if (ctx.local || ctx.readonly) return { text: 'Победа: ' + L[v.winner], tone: 'win' };
      return v.winner === seat ? { text: 'Вы победили!', tone: 'win' } : { text: 'Вы проиграли', tone: 'lose' };
    }
    if (v.simul) {
      if (ctx.readonly) return { text: 'Раунд ' + v.round, tone: '' };
      return v.mine !== null ? { text: 'Выбор сделан. Ждём соперника', tone: '' } : { text: 'Сделайте выбор', tone: 'mine' };
    }
    if (v.alone && game.id === 'memory') return { text: 'Открывайте карточки', tone: 'mine' };
    if (game.id === 'boom') {
      if (ctx.readonly || ctx.local) return { text: 'Бомба у игрока: ' + L[v.turn], tone: '' };
      return v.turn === seat ? { text: 'Бомба у вас! Назовите слово', tone: 'mine' } : { text: 'Бомба у соперника', tone: '' };
    }
    if (game.id === 'hang') {
      if (ctx.readonly) return { text: v.phase === 'setup' ? 'Загадывается слово' : 'Угадывает: ' + L[1 - v.setter], tone: '' };
      if (v.phase === 'setup') return ctx.local || seat === v.setter ? { text: 'Загадайте слово или возьмите случайное', tone: 'mine' } : { text: 'Соперник загадывает слово', tone: '' };
      return seat === v.setter ? { text: 'Соперник угадывает ваше слово', tone: '' } : { text: 'Ваш ход: назовите букву или слово', tone: 'mine' };
    }
    if (game.id === 'bulls' && v.phase === 'setup') {
      if (ctx.readonly) return { text: 'Игроки загадывают числа', tone: '' };
      return v.hasSecret[seat] ? { text: 'Ждём, пока соперник загадает число', tone: '' } : { text: 'Загадайте число из четырёх разных цифр', tone: 'mine' };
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
    if (game.id === 'kalah') { const a = ctx.readonly || ctx.local ? v.pits[6] : v.pits[seat * 7 + 6], b = ctx.readonly || ctx.local ? v.pits[13] : v.pits[(1 - seat) * 7 + 6]; return (ctx.readonly || ctx.local ? 'Калахи: нижний ' : 'Калахи: вы ') + a + ', ' + (ctx.readonly || ctx.local ? 'верхний ' : 'соперник ') + b + (v.noCapture ? ' (захваты отключены)' : ''); }
    if (game.id === 'weigh' && v.history.length) {
      const hh = v.history[v.history.length - 1], W = G.weigh;
      if (v.alone) return (v.over ? 'Средняя точность: ' : 'Точность в последнем раунде: ') + (v.over ? v.avg : W.acc(hh.a, hh.t)) + '%. Было: ' + W.fmt(hh.t);
      const who = hh.w === -1 ? 'ничья' : (ctx.readonly ? L[hh.w] : hh.w === seat ? 'вы ближе' : 'соперник ближе');
      return hh.e + ' ' + hh.n + ': ' + W.fmt(hh.t) + ' на самом деле, ' + who + '. Счёт ' + v.score[0] + ':' + v.score[1];
    }
    if (v.alone && v.over) {
      if (game.id === 'bus') return 'Ошибок за игру: ' + v.fails;
      if (game.id === 'bulls') return 'Попыток: ' + v.myGuesses.length;
      if (game.id === 'ladder') return 'Шагов: ' + (v.myChain.length - 1) + ', кратчайший путь: ' + v.best;
      if (game.id === 'memory') return 'Ходов: ' + v.tries;
    }
    if (v.alone) {
      if (game.id === 'bus') return 'Ошибок: ' + v.fails;
      if (game.id === 'bulls') return 'Попыток: ' + v.myGuesses.length;
      if (game.id === 'ladder') return 'Шагов: ' + (v.myChain.length - 1);
      if (game.id === 'memory') return 'Пар: ' + v.score[0] + ' из 12, ходов: ' + v.tries;
    }
    if (game.id === 'bingo' && v.phase === 'play' && !v.over) return 'Нужно собрать линий: ' + v.goal + ' (строка, столбец или диагональ)';
    if (game.id === 'wordle' && !v.over) return v.alone ? 'Попыток: ' + v.mine.length + ' из ' + v.tries : v.oppDone ? 'Соперник уже угадал: это ваша последняя попытка' : 'Попыток: ' + v.mine.length + ' из ' + v.tries;
    if (game.id === 'fox' && !v.over) return v.turn === 0 ? 'Лиса идёт в любую сторону по диагонали' : 'Выберите гончую, затем клетку впереди неё';
    if (game.id === 'liars' && !v.over) return 'Кубиков у соперника: ' + v.oppCount + ', на столе всего ' + v.total;
    if (game.id === 'pig' && !v.over) return 'Нужно набрать ' + v.goal;
    if (game.id === 'hundred') return 'Нужно набрать ' + v.goal + (v.last ? '. ' + (ctx.local || ctx.readonly ? L[v.last.p] : v.last.p === seat ? 'Вы' : 'Соперник') + ' прибавил ' + v.last.n : '');
    if (game.id === 'knight') return 'Сделано ходов: ' + v.count;
    if (game.id === 'utt' && !v.over) return v.next === -1 ? 'Можно ходить на любом открытом поле' : 'Ходить нужно на поле ' + (v.next + 1) + ' (подсвечено)';
    if (game.id === 'sim' && !v.over) return 'Не замыкайте треугольник из своих линий';
    if (game.id === 'hex' && !v.over) return (ctx.local || ctx.readonly ? '' : seat === 0 ? 'Вы соединяете левый и правый край' : 'Вы соединяете верхний и нижний край');
    if (game.id === 'boom') {
      if (!v.last) return 'Слово должно быть из 3-6 букв, не короче ' + v.minlen;
      const who = ctx.readonly || ctx.local ? L[v.last.seat] : v.last.seat === seat ? 'Вы' : 'Соперник';
      return v.last.boom ? who + ': бомба взорвалась на «' + v.last.syl.toUpperCase() + '»' : who + ': «' + v.last.word.toUpperCase() + '»';
    }
    if (game.id === 'nim') return v.over ? '' : 'Камней осталось: ' + v.heaps.reduce((x, y) => x + y, 0) + (v.last ? '. Последний ход: ' + (v.last.p === seat && !ctx.readonly && !ctx.local ? 'вы' : ctx.local || ctx.readonly ? L[v.last.p] : 'соперник') + ' взял ' + v.last.n : '');
    if (game.id === 'memory') return 'Пары: ' + (ctx.readonly || ctx.local ? L[0] + ' ' + v.score[0] + ', ' + L[1] + ' ' + v.score[1] : 'вы ' + v.score[seat] + ', соперник ' + v.score[1 - seat]);
    if (game.id === 'mills' && !v.over) {
      if (v.rem) return 'Мельница! Нужно снять фигуру соперника';
      if (v.toPlace[0] + v.toPlace[1] > 0) return 'Осталось поставить: ' + L[0] + ' ' + v.toPlace[0] + ', ' + L[1] + ' ' + v.toPlace[1];
      return v.flyAll ? 'Фигуры прыгают на любую пустую точку' : '';
    }
    if (game.id === 'chess') {
      if (v.over) return v.reason ? 'Причина: ' + v.reason : '';
      return v.check ? 'Шах!' : '';
    }
    if (game.id === 'dots') return 'Счёт: ' + L[0] + ' ' + v.scores[0] + ' : ' + v.scores[1] + ' ' + L[1];
    if (game.id === 'rps' && v.history.length) {
      const hh = v.history[v.history.length - 1];
      const who = hh.w === -1 ? 'ничья' : (ctx.readonly ? L[hh.w] : hh.w === seat ? 'вы выиграли' : 'выиграл соперник');
      return 'Раунд ' + v.history.length + ': ' + RPS_NAME[hh.a] + ' и ' + RPS_NAME[hh.b] + ', ' + who + '. Счёт ' + v.score[0] + ':' + v.score[1];
    }
    if (game.id === 'bulls' && v.phase === 'play' && !v.over) {
      const lg = v.oppGuesses[v.oppGuesses.length - 1];
      return lg ? 'Соперник назвал ' + lg.g + ': ' + lg.b + ' б., ' + lg.c + ' к.' : '';
    }
    if (game.id === 'ladder' && !v.over) return v.oppDone ? 'Соперник уже дошёл до цели: это ваш последний ход' : '';
    if (game.id === 'domino' && !v.over) return v.passes === 1 ? 'Предыдущий игрок сказал «пас»' : '';
    if (game.id === 'bj21' && !v.over) return v.oppStood ? 'Соперник остановился и ждёт' : '';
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
    } else if (id === 'chess') {
      box.style.gridTemplateColumns = 'repeat(6, 15px)';
      const pat = ['rnbqkp', '......', '.p..P.', '..N...', '......', 'R.BQKP'];
      pat.forEach((row, r) => [...row].forEach((c, cc) => box.append(h('span', { style: `width:15px;height:15px;border-radius:0;background:${(r + cc) % 2 ? '#b98a58' : '#e9d4ac'};display:grid;place-items:center` }, c === '.' ? null : chPiece(c)))));
    } else if (id === 'checkers') {
      box.style.gridTemplateColumns = 'repeat(6, 15px)';
      const pat = '.b.b.b|b.b.b.|......|......|.w.w.w|w.w.w.'.split('|');
      pat.forEach((row, r) => [...row].forEach((c, cc) => box.append(h('span', { style: `width:15px;height:15px;border-radius:0;background:${(r + cc) % 2 ? '#b98a58' : '#e9d4ac'};display:grid;place-items:center` }, c === '.' ? '' : dot(c === 'w' ? '#f4efe3' : '#2a2420', 10)))));
    } else if (id === 'bs') {
      box.style.gridTemplateColumns = 'repeat(7, 14px)';
      const pat = '.......|.aaa.b.|.......|.b...a.|.b.b.a.|...b.a.|.......'.split('|');
      pat.forEach((row) => [...row].forEach((c) => box.append(h('span', { style: `width:14px;height:14px;border-radius:0;background:${c === 'a' ? '#8fa3b8' : '#1d4f7a'};display:grid;place-items:center` }, c === 'b' ? dot('#dbe9f5', 4) : ''))));
    } else if (id === 'gomoku') {
      box.style.gridTemplateColumns = 'repeat(6, 15px)';
      const pat = '......|.a....|..ab..|..ba..|...b.a|......'.split('|');
      pat.forEach((row) => [...row].forEach((c) => box.append(h('span', { style: 'width:15px;height:15px;border-radius:0;background:#d9b57a;display:grid;place-items:center' }, c === '.' ? '' : dot(c === 'a' ? '#15171c' : '#f2f2ee', 11)))));
    } else if (id === 'dots') {
      box.style.gridTemplateColumns = 'repeat(7, 12px)';
      const pat = ['d-d-d-d', '|a|....', 'd-d d d', '.a|b|..', 'd d-d d'];
      pat.forEach((row) => [...row].forEach((c) => box.append(h('span', { style: 'width:12px;height:12px;border-radius:0;display:grid;place-items:center;font:700 10px/1 var(--font-body);color:' + (c === 'a' ? 'var(--p0)' : c === 'b' ? 'var(--p1)' : 'var(--fg)') }, c === 'd' ? '●' : c === '-' ? '—' : c === '|' ? '|' : c === 'a' || c === 'b' ? '■' : ''))));
    } else if (id === 'rps') {
      box.style.display = 'flex'; box.style.gap = '8px';
      ['К', 'Н', 'Б'].forEach((x, i) => box.append(h('span', { style: 'width:34px;height:34px;border-radius:50%;background:' + ['var(--p0)', 'var(--p1)', '#f1c84a'][i] + ';color:#fff;display:grid;place-items:center;font:700 16px var(--font-display)' }, x)));
    } else if (id === 'hex') {
      box.style.display = 'grid'; box.style.placeItems = 'center';
      box.innerHTML = '<svg viewBox="0 0 60 48" width="56" height="46"><g stroke="var(--fg)" stroke-width="1.6" fill="none"><path id="h" d="M14 6l7 4v8l-7 4-7-4v-8z"/><path d="M28 6l7 4v8l-7 4-7-4v-8z" fill="var(--p0)"/><path d="M42 6l7 4v8l-7 4-7-4v-8z"/><path d="M21 22l7 4v8l-7 4-7-4v-8z" fill="var(--p1)"/><path d="M35 22l7 4v8l-7 4-7-4v-8z"/></g></svg>';
    } else if (id === 'sim') {
      box.style.display = 'grid'; box.style.placeItems = 'center';
      box.innerHTML = '<svg viewBox="0 0 60 60" width="50" height="50"><g stroke-width="2.2" stroke-linecap="round"><path d="M30 6L52 18M52 18L52 42M30 6L30 54M8 42L52 18" stroke="var(--p0)"/><path d="M8 18L30 54M8 18L52 42M8 42L30 6" stroke="var(--p1)"/></g><g fill="var(--fg)"><circle cx="30" cy="6" r="3"/><circle cx="52" cy="18" r="3"/><circle cx="52" cy="42" r="3"/><circle cx="30" cy="54" r="3"/><circle cx="8" cy="42" r="3"/><circle cx="8" cy="18" r="3"/></g></svg>';
    } else if (id === 'utt') {
      box.style.display = 'grid'; box.style.placeItems = 'center';
      box.innerHTML = '<svg viewBox="0 0 54 54" width="50" height="50"><g stroke="var(--fg)" stroke-width="2.5" stroke-linecap="round"><path d="M18 3v48M36 3v48M3 18h48M3 36h48"/></g><g stroke-width="2" stroke-linecap="round" fill="none"><path d="M6 6l8 8M14 6l-8 8" stroke="var(--p0)"/><circle cx="27" cy="27" r="5" stroke="var(--p1)"/><path d="M40 40l8 8M48 40l-8 8" stroke="var(--p0)"/></g></svg>';
    } else if (id === 'knight') {
      box.style.display = 'grid'; box.style.placeItems = 'center';
      box.innerHTML = '<svg viewBox="0 0 48 48" width="48" height="48"><rect x="3" y="3" width="42" height="42" rx="5" fill="var(--board)"/><path d="M3 24h21V3h21v21H24v21H3z" fill="var(--board-2)"/><circle cx="24" cy="24" r="10" fill="var(--fg)"/><text x="24" y="29" text-anchor="middle" font-size="14" font-weight="700" fill="var(--bg)" font-family="sans-serif">К</text></svg>';
    } else if (id === 'hundred') {
      box.style.display = 'grid'; box.style.placeItems = 'center';
      box.innerHTML = '<svg viewBox="0 0 60 40" width="58" height="40"><text x="30" y="30" text-anchor="middle" font-size="30" font-weight="800" fill="var(--fg)" font-family="sans-serif">100</text></svg>';
    } else if (id === 'pig') {
      box.style.display = 'grid'; box.style.placeItems = 'center';
      box.innerHTML = '<svg viewBox="0 0 48 48" width="46" height="46"><rect x="6" y="6" width="36" height="36" rx="8" fill="var(--fg)"/><g fill="var(--bg)"><circle cx="16" cy="16" r="3.4"/><circle cx="32" cy="16" r="3.4"/><circle cx="24" cy="24" r="3.4"/><circle cx="16" cy="32" r="3.4"/><circle cx="32" cy="32" r="3.4"/></g></svg>';
    } else if (id === 'liars') {
      box.style.display = 'grid'; box.style.placeItems = 'center';
      box.innerHTML = '<svg viewBox="0 0 60 48" width="58" height="46"><rect x="3" y="14" width="26" height="26" rx="6" fill="var(--p0)"/><g fill="#fff"><circle cx="11" cy="22" r="2.6"/><circle cx="21" cy="22" r="2.6"/><circle cx="11" cy="32" r="2.6"/><circle cx="21" cy="32" r="2.6"/></g><rect x="31" y="6" width="26" height="26" rx="6" fill="var(--p1)" transform="rotate(14 44 19)"/><g fill="#fff" transform="rotate(14 44 19)"><circle cx="44" cy="19" r="2.6"/><circle cx="37" cy="12" r="2.6"/><circle cx="51" cy="26" r="2.6"/></g></svg>';
    } else if (id === 'wordle') {
      box.style.display = 'grid'; box.style.gridTemplateColumns = 'repeat(5, 11px)'; box.style.gap = '2px';
      [['#6aaa64', '#c9b458', '#787c7e', '#787c7e', '#6aaa64'], ['#787c7e', '#6aaa64', '#c9b458', '#6aaa64', '#787c7e'], ['#6aaa64', '#6aaa64', '#6aaa64', '#6aaa64', '#6aaa64']].flat().forEach((c) => box.append(h('span', { style: 'width:11px;height:11px;border-radius:2px;background:' + c })));
    } else if (id === 'fox') {
      box.style.display = 'grid'; box.style.placeItems = 'center';
      box.innerHTML = '<svg viewBox="0 0 48 48" width="48" height="48"><rect x="3" y="3" width="42" height="42" rx="5" fill="var(--board)"/><path d="M3 24h21V3h21v21H24v21H3z" fill="var(--board-2)"/><circle cx="14" cy="14" r="6" fill="var(--p1)"/><circle cx="34" cy="14" r="6" fill="var(--p1)"/><circle cx="24" cy="34" r="7" fill="var(--p0)"/></svg>';
    } else if (id === 'weigh') {
      box.style.display = 'grid'; box.style.placeItems = 'center';
      box.innerHTML = '<svg viewBox="0 0 48 48" width="46" height="46"><path d="M8 40h32l-4-12H12z" fill="var(--p0)"/><rect x="21" y="8" width="6" height="20" rx="2" fill="var(--fg)"/><circle cx="24" cy="12" r="9" fill="none" stroke="var(--fg)" stroke-width="2.5"/><path d="M24 12l4-4" stroke="var(--fg)" stroke-width="2.5" stroke-linecap="round"/></svg>';
    } else if (id === 'bingo') {
      box.style.display = 'grid'; box.style.gridTemplateColumns = 'repeat(5, 9px)'; box.style.gap = '2px'; box.style.alignContent = 'center'; box.style.justifyContent = 'center';
      [1, 1, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 1].forEach((x) => box.append(h('span', { style: 'width:9px;height:9px;border-radius:2px;background:' + (x ? 'var(--p0)' : 'var(--board-2)') })));
    } else if (id === 'boom') {
      box.style.display = 'grid'; box.style.placeItems = 'center';
      box.innerHTML = '<svg viewBox="0 0 48 48" width="46" height="46"><circle cx="22" cy="28" r="14" fill="var(--fg)"/><path d="M30 17l6-6" stroke="var(--fg)" stroke-width="3" stroke-linecap="round" fill="none"/><path d="M38 6v6M33 9h6M42 11l-3 2" stroke="#f1c84a" stroke-width="2.5" stroke-linecap="round" fill="none"/><text x="22" y="33" text-anchor="middle" font-size="12" font-weight="700" fill="var(--bg)" font-family="sans-serif">БУМ</text></svg>';
    } else if (id === 'hang') {
      box.style.display = 'flex'; box.style.gap = '4px';
      ['В', 'И', '_', 'Е', '_', 'И', 'Ц', 'А'].slice(0, 6).forEach((x) => box.append(h('span', { style: 'width:20px;height:30px;border-bottom:3px solid var(--fg);display:grid;place-items:end center;font:700 15px var(--font-display);color:var(--fg)' }, x === '_' ? '' : x)));
    } else if (id === 'bulls') {
      box.style.display = 'flex'; box.style.gap = '5px';
      ['4', '2', '0', '7'].forEach((x) => box.append(h('span', { style: 'width:26px;height:34px;border-radius:6px;background:var(--panel);border:1px solid var(--line);display:grid;place-items:center;font:700 16px var(--font-display);color:var(--fg)' }, x)));
    } else if (id === 'domino') {
      box.style.display = 'flex'; box.style.gap = '4px';
      [[3, 5], [5, 1], [1, 6]].forEach(([a, b]) => box.append(h('span', { style: 'width:44px;height:24px;border-radius:5px;background:var(--card);color:var(--card-ink);display:flex;align-items:center;justify-content:space-around;font:700 12px var(--font-body);border:1px solid #0003' }, String(a), h('i', { style: 'width:1px;height:14px;background:#0005' }), String(b))));
    } else if (id === 'ladder') {
      box.style.display = 'flex'; box.style.flexDirection = 'column'; box.style.gap = '3px';
      ['ДЕНЬ', 'ТЕНЬ', 'ТЕНТ', 'НОЧЬ'].forEach((x, i) => box.append(h('span', { style: 'padding:3px 10px;border-radius:5px;font:700 12px var(--font-display);letter-spacing:.2em;text-align:center;background:' + (i === 0 || i === 3 ? 'var(--p0)' : 'var(--panel)') + ';color:' + (i === 0 || i === 3 ? '#fff' : 'var(--fg)') + ';border:1px solid var(--line)' }, x)));
    } else if (id === 'bus') {
      [['10', 'H', 1], ['4', 'S', 0], ['К', 'D', 1], ['?', '', 0]].forEach(([t, s2, red], i) => box.append(h('div', { class: 'pcard' + (red ? ' red' : '') + (s2 ? '' : ' back'), style: `transform:rotate(${(i - 1.5) * 7}deg);margin-left:${i ? -14 : 0}px;width:42px;height:62px` }, s2 ? h('span', null, t) : null, s2 ? h('span', { class: 's' }, { H: '♥', S: '♠', D: '♦' }[s2]) : null)));
    } else if (id === 'kalah') {
      box.style.gridTemplateColumns = 'repeat(6, 15px)';
      for (let i = 0; i < 12; i++) box.append(h('span', { style: 'width:15px;height:15px;border-radius:50%;background:#b98a58;border:2px solid #7a5230' }));
    } else if (id === 'nim') {
      box.style.display = 'flex'; box.style.flexDirection = 'column'; box.style.gap = '4px'; box.style.alignItems = 'center';
      [1, 3, 5, 7].forEach((n) => { const r = h('div', { style: 'display:flex;gap:3px' }); for (let i = 0; i < n; i++) r.append(h('span', { style: 'width:8px;height:8px;border-radius:50%;background:var(--accent)' })); box.append(r); });
    } else if (id === 'memory') {
      box.style.gridTemplateColumns = 'repeat(4, 20px)';
      ['', '\u25CF', '', '\u25B2', '\u25C6', '', '\u25CF', '', '', '\u25B2', '', '\u25C6'].forEach((t, i) => box.append(h('span', { style: `width:20px;height:26px;border-radius:4px;display:grid;place-items:center;font-size:12px;background:${t ? '#fff' : 'var(--p1)'};color:${['#c2453a', '#2d6fb5', '#2c8a4a'][i % 3]}` }, t)));
    } else if (id === 'mills') {
      box.style.display = 'block';
      box.innerHTML = '<svg viewBox="0 0 60 60" width="60" height="60"><g fill="none" stroke="currentColor" stroke-width="1.6"><rect x="6" y="6" width="48" height="48"/><rect x="16" y="16" width="28" height="28"/><rect x="25" y="25" width="10" height="10"/><path d="M30 6v19M30 35v19M6 30h19M35 30h19"/></g><circle cx="6" cy="6" r="4" fill="#f4efe3" stroke="#2a2420"/><circle cx="30" cy="6" r="4" fill="#f4efe3" stroke="#2a2420"/><circle cx="54" cy="6" r="4" fill="#f4efe3" stroke="#2a2420"/><circle cx="16" cy="44" r="4" fill="#2a2420"/><circle cx="54" cy="30" r="4" fill="#2a2420"/></svg>';
    } else if (id === 'bj21') {
      box.style.display = 'flex';
      [['-10deg', 'Т', 'S'], ['10deg', '10', 'H']].forEach(([rot, r, s], i) => box.append(
        h('div', { class: 'pcard' + (s === 'H' ? ' red' : ''), style: 'transform:rotate(' + rot + ');margin-left:' + (i ? -14 : 0) + 'px;width:46px;height:68px' }, h('span', null, r), h('span', { class: 's' }, SUIT[s]))));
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

  /* ---------- гомоку ---------- */
  function drawGomoku(ctx) {
    const { v } = ctx;
    const win = new Set((v.line || []).map(([r, c]) => r * 15 + c));
    const grid = h('div', { class: 'grid gm' });
    for (let r = 0; r < 15; r++) for (let c = 0; c < 15; c++) {
      const x = v.board[r][c];
      grid.append(h('button', {
        class: 'cell' + (win.has(r * 15 + c) ? ' win' : '') + (v.last && v.last[0] === r && v.last[1] === c ? ' last' : ''),
        disabled: !(ctx.canMove && x === null),
        'aria-label': 'Ряд ' + (r + 1) + ', колонка ' + (c + 1),
        onclick: () => ctx.send({ r, c }),
      }, x === null ? null : h('i', { class: 'stone s' + x })));
    }
    return h('div', { class: 'board', style: 'width:min(100%,640px)' }, grid);
  }

  /* ---------- точки и квадраты ---------- */
  function drawDots(ctx) {
    const { v, game } = ctx;
    const L = labels(game);
    const grid = h('div', { class: 'grid dots' });
    const lastE = v.last;
    for (let i = 0; i < 11; i++) for (let j = 0; j < 11; j++) {
      const ie = i % 2 === 0, je = j % 2 === 0;
      if (ie && je) { grid.append(h('i', { class: 'dot' })); continue; }
      if (!ie && !je) {
        const o = v.boxes[(i - 1) / 2][(j - 1) / 2];
        grid.append(h('div', { class: 'bx' + (o === null ? '' : ' b' + o) }));
        continue;
      }
      const t = ie ? 'h' : 'v';
      const r = ie ? i / 2 : (i - 1) / 2, c = ie ? (j - 1) / 2 : j / 2;
      const o = (t === 'h' ? v.h : v.v)[r][c];
      const isLast = lastE && lastE.t === t && lastE.r === r && lastE.c === c;
      grid.append(h('button', {
        class: 'edge ' + t + (o === null ? '' : ' o' + o) + (isLast ? ' last' : ''),
        disabled: !(ctx.canMove && o === null),
        'aria-label': (t === 'h' ? 'Горизонтальная' : 'Вертикальная') + ' линия',
        onclick: () => ctx.send({ t, r, c }),
      }));
    }
    return h('div', { class: 'board', style: 'width:min(100%,520px)' },
      h('div', { class: 'score' },
        h('span', null, h('i', { class: 'disc', style: 'background:var(--p0)' }), L[0] + ': ' + v.scores[0]),
        h('span', null, h('i', { class: 'disc', style: 'background:var(--p1)' }), L[1] + ': ' + v.scores[1])),
      grid);
  }

  /* ---------- камень, ножницы, бумага ---------- */
  function drawRps(ctx) {
    const { v, seat, game } = ctx;
    const L = labels(game);
    const nm = (p) => (ctx.readonly ? L[p] : p === seat ? 'Вы' : 'Соперник');
    const mineOf = (hh) => (seat === 0 ? hh.a : hh.b);
    const oppOf = (hh) => (seat === 0 ? hh.b : hh.a);
    const btns = h('div', { class: 'rps-row' });
    ['r', 's', 'p'].forEach((k, i) => btns.append(h('button', {
      class: 'rps-btn' + (v.mine === k ? ' sel' : ''), disabled: !ctx.canMove || v.mine !== null,
      onclick: () => ctx.send({ pick: k }),
    }, h('b', null, ['К', 'Н', 'Б'][i]), h('span', null, RPS_NAME[k]))));
    const hist = h('div', { class: 'rps-hist' });
    v.history.slice().reverse().forEach((hh, idx) => {
      const n = v.history.length - idx;
      const res = hh.w === -1 ? 'ничья' : 'побеждает: ' + nm(hh.w);
      hist.append(h('div', null, 'Раунд ' + n + ': ' + RPS_NAME[mineOf(hh)] + ' : ' + RPS_NAME[oppOf(hh)] + ', ' + res));
    });
    return h('div', { class: 'board', style: 'width:min(100%,560px)' },
      h('div', { class: 'score' }, h('span', null, nm(0) + ': ' + v.score[0]), h('span', null, 'до ' + v.to + ' побед'), h('span', null, nm(1) + ': ' + v.score[1])),
      v.reverse ? h('p', { class: 'hint-text' }, 'Правила перевёрнуты: побеждает проигрывающий выбор') : null,
      btns,
      h('p', { class: 'hint-text' },
        v.mine !== null ? 'Вы выбрали: ' + RPS_NAME[v.mine] + '. Соперник этого не видит.' : 'Выберите, что покажете. Выбор тайный.',
        v.oppPick ? ' Соперник уже выбрал: ' + RPS_NAME[v.oppPick] + '.' : (v.oppPicked && v.mine === null ? ' Соперник уже выбрал.' : '')),
      hist);
  }

  /* ---------- сколько весит ---------- */
  function drawWeigh(ctx) {
    const { v, seat } = ctx, W = G.weigh, L = labels(ctx.game);
    const nm = (p) => (ctx.readonly ? L[p] : p === seat ? 'Вы' : 'Соперник');
    const mineOf = (hh) => (seat === 0 ? hh.a : hh.b);
    const oppOf = (hh) => (seat === 0 ? hh.b : hh.a);
    const wonBy = (hh) => (hh.w === -1 ? 'ничья' : v.alone ? '' : 'ближе: ' + nm(hh.w));
    const input = h('input', { id: 'wgInput', class: 'bc-input wg-input', inputmode: 'decimal', autocomplete: 'off', placeholder: '0', value: ui.wgVal, disabled: !ctx.canMove || v.mine !== null,
      'aria-label': 'Вес предмета',
      oninput: (e) => { ui.wgVal = e.target.value.replace(',', '.').replace(/[^\d.]/g, '').slice(0, 10); e.target.value = ui.wgVal; },
      onkeydown: (e) => { if (e.key === 'Enter') go(); } });
    function go() {
      const x = parseFloat(ui.wgVal);
      if (!(x > 0)) return;
      ui.wgVal = ''; ctx.send({ g: Math.round(x * ui.wgUnit) });
    }
    const units = h('div', { class: 'wg-units' }, [[1, 'г'], [1000, 'кг']].map(([m, l]) => h('button', { type: 'button', class: 'wg-unit' + (ui.wgUnit === m ? ' on' : ''), disabled: !ctx.canMove || v.mine !== null,
      onclick: (e) => { ui.wgUnit = m; e.currentTarget.parentNode.querySelectorAll('.wg-unit').forEach((b) => b.classList.toggle('on', b === e.currentTarget)); } }, l)));
    const hist = h('div', { class: 'rps-hist' });
    v.history.slice().reverse().forEach((hh, idx) => {
      const n = v.history.length - idx;
      hist.append(h('div', null, 'Раунд ' + n + ': ' + hh.e + ' ' + hh.n + ' — ' + W.fmt(hh.t) + '. '
        + (v.alone ? 'Вы: ' + W.fmt(hh.a) + ' (точность ' + W.acc(hh.a, hh.t) + '%)' : nm(0) + ': ' + W.fmt(mineOf(hh)) + ', ' + nm(1) + ': ' + W.fmt(oppOf(hh)) + ', ' + wonBy(hh))));
    });
    return h('div', { class: 'board', style: 'width:min(100%,560px)' },
      v.alone ? h('div', { class: 'score' }, h('span', null, 'Раунд ' + v.round + ' из ' + v.rounds), h('span', null, v.avg !== null ? 'Точность: ' + v.avg + '%' : ''))
        : h('div', { class: 'score' }, h('span', null, nm(0) + ': ' + v.score[0]), h('span', null, 'раунд ' + v.round + ' из ' + v.rounds), h('span', null, nm(1) + ': ' + v.score[1])),
      v.over ? null : h('div', { class: 'wg-item' }, h('div', { class: 'wg-emoji' }, v.item.e), h('div', { class: 'wg-name' }, v.item.n)),
      v.over ? null : h('div', { class: 'bc-form wg-form' }, input, units, h('button', { class: 'btn primary', disabled: !ctx.canMove || v.mine !== null, onclick: go }, 'Ответить')),
      v.over ? null : h('p', { class: 'hint-text' },
        v.mine !== null ? 'Вы назвали ' + W.fmt(v.mine) + '. Соперник этого не видит.' : 'Сколько он весит? Ответ тайный, побеждает тот, кто ближе.',
        v.truth ? ' Настоящий вес: ' + W.fmt(v.truth) + '.' : '',
        v.oppGuess ? ' Соперник назвал: ' + W.fmt(v.oppGuess) + '.' : (v.oppPicked && v.mine === null ? ' Соперник уже ответил.' : '')),
      hist);
  }

  /* ---------- быки и коровы ---------- */
  function digitsEl(str) { return h('span', { class: 'digits' }, [...str].map((d) => h('b', null, d))); }
  function drawBulls(ctx) {
    const { v, seat } = ctx;
    const validGuess = (x) => /^\d{4}$/.test(x) && new Set(x).size === 4;
    const input = h('input', {
      id: 'bcInput', class: 'bc-input', inputmode: 'numeric', maxlength: 4, autocomplete: 'off', placeholder: '0000', value: ui.guess,
      'aria-label': 'Четыре разные цифры',
      oninput: (e) => { ui.guess = e.target.value.replace(/\D/g, '').slice(0, 4); e.target.value = ui.guess; },
    });
    const out = h('div', { class: 'board', style: 'width:min(100%,560px)' });
    if (v.phase === 'setup') {
      if (ctx.readonly) { out.append(h('p', { class: 'hint-text' }, 'Игроки загадывают числа.')); return out; }
      if (v.hasSecret[seat]) { out.append(h('p', { class: 'hint-text' }, 'Ваше число: '), digitsEl(v.mySecret || '????'), h('p', { class: 'hint-text' }, 'Ждём, пока соперник загадает своё.')); return out; }
      const go = () => { if (!validGuess(ui.guess)) { ctx.toast('Нужны четыре разные цифры'); return; } const s = ui.guess; ui.guess = ''; ctx.send({ secret: s }); };
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
      out.append(h('p', { class: 'hint-text' }, 'Загадайте число из четырёх разных цифр. Ведущий ноль разрешён.'),
        h('div', { class: 'bc-form' }, input, h('button', { class: 'btn primary', onclick: go }, 'Загадать'), h('button', { class: 'btn', onclick: () => ctx.send({ random: true }) }, 'Случайное')));
      return out;
    }
    const go = () => { if (!validGuess(ui.guess)) { ctx.toast('Нужны четыре разные цифры'); return; } const g = ui.guess; ui.guess = ''; ctx.send({ guess: g }); };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && ctx.canMove) go(); });
    input.disabled = !ctx.canMove;
    const row = (x) => h('div', { class: 'bc-row' }, digitsEl(x.g), h('span', null, x.b + ' б. · ' + x.c + ' к.'));
    out.append(...[
      v.mySecret ? h('p', { class: 'hint-text' }, 'Ваше число: ', digitsEl(v.mySecret)) : null,
      v.oppSecret ? h('p', { class: 'hint-text' }, 'Число соперника: ', digitsEl(v.oppSecret)) : null,
      v.hints.length ? h('p', { class: 'hint-text' }, 'Подсказки: ' + v.hints.map((x) => 'цифра ' + x.digit + ' на месте ' + (x.pos + 1)).join('; ')) : null,
      h('div', { class: 'bc-form' }, input, h('button', { class: 'btn primary', disabled: !ctx.canMove, onclick: go }, 'Назвать')),
      h('div', { class: 'fleets', style: 'margin-top:16px' },
        h('div', null, h('h4', { class: 'bc-h' }, 'Ваши попытки'), v.myGuesses.slice().reverse().map(row)),
        v.alone ? null : h('div', null, h('h4', { class: 'bc-h' }, 'Попытки соперника'), v.oppGuesses.slice().reverse().map(row)))].filter(Boolean));
    return out;
  }


  /* ---------- тик так бумм ---------- */
  function drawBoom(ctx) {
    const { v, seat } = ctx;
    const L = labels(ctx.game);
    const mine = ctx.local || (!ctx.readonly && v.turn === seat);
    const lives = (p) => h('div', { class: 'bm-lives', 'aria-label': 'Жизни' }, Array.from({ length: Math.max(v.maxLives, v.lives[p]) }, (_, i) => h('span', { class: 'bm-life' + (i < v.lives[p] ? '' : ' lost') }, '♥')));
    const who = (p) => (ctx.readonly || ctx.local ? L[p] : p === seat ? 'Вы' : 'Соперник');
    const bomb = h('div', { class: 'bm-bomb' + (v.over ? ' boom' : ''), 'data-seat': v.turn },
      h('span', { class: 'bm-fuse' }), h('span', { class: 'bm-syl' }, v.over ? 'БУМ' : v.syl.toUpperCase()));
    const go = () => {
      const w = ui.word.trim();
      if (!/^[а-яё]{3,6}$/i.test(w)) { ctx.toast('Нужно слово из 3-6 русских букв'); return; }
      ui.word = ''; ctx.send({ word: w });
    };
    const input = h('input', {
      id: 'bmInput', class: 'bc-input hg-input', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: 6, placeholder: 'слово', value: ui.word,
      disabled: !ctx.canMove, 'aria-label': 'Слово со слогом',
      oninput: (e) => { ui.word = e.target.value.replace(/[^а-яёА-ЯЁ]/g, '').slice(0, 6); e.target.value = ui.word; },
      onkeydown: (e) => { if (e.key === 'Enter' && ctx.canMove) go(); },
    });
    const kids = [
      h('div', { class: 'bm-players' }, [0, 1].map((p) => h('div', { class: 'bm-player' + (v.turn === p && !v.over ? ' has' : '') }, h('b', null, who(p)), lives(p)))),
      bomb,
      !v.over ? h('div', { class: 'bc-form' }, input, h('button', { class: 'btn primary', disabled: !ctx.canMove, onclick: go }, 'Назвать'), h('button', { class: 'btn', disabled: !ctx.canMove, onclick: () => ctx.send({ pass: true }) }, 'Не знаю')) : null,
      v.usedWords.length ? h('p', { class: 'hint-text' }, 'Слова: ' + v.usedWords.map((x) => x.toUpperCase()).join(', ')) : null,
    ].filter(Boolean);
    return h('div', { class: 'board', style: 'width:min(100%,560px)' }, kids);
  }

  /* ---------- хекс ---------- */
  function drawHex(ctx) {
    const { v } = ctx;
    const n = v.n, s = 20, w = Math.sqrt(3) * s;
    const W = w * (n + (n - 1) / 2) + 40, H = s * 1.5 * (n - 1) + s * 2 + 40;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('class', 'hx-svg');
    const pt = (r, c) => [20 + w / 2 + w * (c + r / 2), 20 + s + s * 1.5 * r];
    const win = new Set((v.line || []).map(([r, c]) => r * n + c));
    const hexPts = (cx, cy, k) => Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 180 * (60 * i - 30); return (cx + k * Math.cos(a)).toFixed(1) + ',' + (cy + k * Math.sin(a)).toFixed(1); }).join(' ');
    const edge = (cls, x1, y1, x2, y2) => { const l = document.createElementNS(ns, 'line'); l.setAttribute('class', cls); l.setAttribute('x1', x1); l.setAttribute('y1', y1); l.setAttribute('x2', x2); l.setAttribute('y2', y2); svg.append(l); };
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const [cx, cy] = pt(r, c);
      const x = v.board[r][c];
      const poly = document.createElementNS(ns, 'polygon');
      poly.setAttribute('points', hexPts(cx, cy, s - 1));
      poly.setAttribute('class', 'hx-cell' + (x === 0 ? ' p0' : x === 1 ? ' p1' : '') + (win.has(r * n + c) ? ' win' : '') + (v.last && v.last[0] === r && v.last[1] === c ? ' last' : '') + (ctx.canMove && x === null ? ' free' : ''));
      if (ctx.canMove && x === null) poly.addEventListener('click', () => ctx.send({ r, c }));
      svg.append(poly);
    }
    for (let i = 0; i < n; i++) {
      const [x1, y1] = pt(0, i), [x2, y2] = pt(n - 1, i), [a1, b1] = pt(i, 0), [a2, b2] = pt(i, n - 1);
      edge('hx-side p1', x1 - w / 2, y1 - s * 0.9, x1 + w / 2, y1 - s * 0.9); edge('hx-side p1', x2 - w / 2, y2 + s * 0.9, x2 + w / 2, y2 + s * 0.9);
      edge('hx-side p0', a1 - w / 2 - 3, b1 - s / 2, a1 - w / 2 - 3, b1 + s / 2); edge('hx-side p0', a2 + w / 2 + 3, b2 - s / 2, a2 + w / 2 + 3, b2 + s / 2);
    }
    return h('div', { class: 'board', style: 'display:grid;place-items:center' }, svg);
  }

  /* ---------- сим ---------- */
  function drawSim(ctx) {
    const { v } = ctx;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 300 300'); svg.setAttribute('class', 'sim-svg');
    const P = Array.from({ length: 6 }, (_, i) => [150 + 115 * Math.cos(Math.PI / 3 * i - Math.PI / 2), 150 + 115 * Math.sin(Math.PI / 3 * i - Math.PI / 2)]);
    const tri = new Set(v.tri || []);
    G.sim.edges.forEach(([a, b], i) => {
      const x = v.edges[i];
      const mk = (cls) => { const l = document.createElementNS(ns, 'line'); l.setAttribute('class', cls); l.setAttribute('x1', P[a][0]); l.setAttribute('y1', P[a][1]); l.setAttribute('x2', P[b][0]); l.setAttribute('y2', P[b][1]); return l; };
      svg.append(mk('sim-line' + (x === 0 ? ' p0' : x === 1 ? ' p1' : '') + (tri.has(i) ? ' tri' : '') + (v.last === i ? ' last' : '')));
      if (x === null && ctx.canMove) { const hit = mk('sim-hit'); hit.addEventListener('click', () => ctx.send({ e: i })); svg.append(hit); }
    });
    P.forEach(([x, y], i) => {
      const c = document.createElementNS(ns, 'circle'); c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', 11); c.setAttribute('class', 'sim-pt'); svg.append(c);
      const t = document.createElementNS(ns, 'text'); t.setAttribute('x', x); t.setAttribute('y', y + 4); t.setAttribute('text-anchor', 'middle'); t.setAttribute('class', 'sim-n'); t.textContent = String(i + 1); svg.append(t);
    });
    return h('div', { class: 'board', style: 'display:grid;place-items:center' }, svg);
  }

  /* ---------- большие крестики-нолики ---------- */
  function drawUtt(ctx) {
    const { v } = ctx;
    const big = h('div', { class: 'utt' });
    for (let b = 0; b < 9; b++) {
      const w = v.big[b];
      const open = w === null && (v.next === -1 || v.next === b);
      const sub = h('div', { class: 'utt-sub' + (open && !v.over ? ' open' : '') + (w === 0 ? ' w0' : w === 1 ? ' w1' : w === 'd' ? ' wd' : '') });
      for (let i = 0; i < 9; i++) {
        const x = v.cells[b][i];
        sub.append(h('button', {
          class: 'utt-cell' + (x === 0 ? ' p0' : x === 1 ? ' p1' : '') + (v.last && v.last[0] === b && v.last[1] === i ? ' last' : ''),
          disabled: !(ctx.canMove && open && x === null), 'aria-label': 'Поле ' + (b + 1) + ', клетка ' + (i + 1),
          onclick: () => ctx.send({ b, i }),
        }, x === 0 ? '✕' : x === 1 ? '○' : ''));
      }
      if (w !== null) sub.append(h('span', { class: 'utt-win' }, w === 0 ? '✕' : w === 1 ? '○' : '='));
      big.append(sub);
    }
    return h('div', { class: 'board', style: 'display:grid;place-items:center' }, big);
  }

  /* ---------- конь ---------- */
  function drawKnight(ctx) {
    const { v } = ctx;
    const grid = h('div', { class: 'kn' });
    const can = new Set(v.moves.map(([r, c]) => r * 8 + c));
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const u = v.used[r][c], here = v.pos[0] === r && v.pos[1] === c;
      const ok = ctx.canMove && can.has(r * 8 + c);
      grid.append(h('button', {
        class: 'kn-cell ' + ((r + c) % 2 ? 'dk' : 'lt') + (u === 0 ? ' u0' : u === 1 ? ' u1' : u === 9 ? ' blk' : '') + (ok ? ' ok' : '') + (can.has(r * 8 + c) ? ' reach' : ''),
        disabled: !ok, 'aria-label': 'Клетка ' + 'абвгдежз'[c] + (8 - r), onclick: () => ctx.send({ r, c }),
      }, here ? h('span', { class: 'kn-horse' }, 'К') : u === 9 ? '×' : ''));
    }
    return h('div', { class: 'board', style: 'display:grid;place-items:center' }, grid);
  }

  /* ---------- сто ---------- */
  function drawHundred(ctx) {
    const { v } = ctx;
    const rest = v.goal - v.total;
    const btns = h('div', { class: 'hd-btns' }, Array.from({ length: v.max }, (_, i) => i + 1).map((n) => h('button', { class: 'btn' + (n === v.max ? ' primary' : ''), disabled: !(ctx.canMove && n <= rest), onclick: () => ctx.send({ n }) }, '+' + n)));
    return h('div', { class: 'board', style: 'width:min(100%,560px)' },
      h('div', { class: 'hd-total' }, h('span', null, String(v.total)), h('small', null, 'из ' + v.goal)),
      h('div', { class: 'hd-bar' }, h('i', { style: 'width:' + Math.min(100, v.total / v.goal * 100) + '%' })),
      btns);
  }

  /* ---------- кубики ---------- */
  const DPIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  const dieEl = (n, cls) => h('span', { class: 'die ' + (cls || ''), 'aria-label': n ? 'Кубик ' + n : 'Скрытый кубик' },
    n ? Array.from({ length: 9 }, (_, i) => h('i', { class: DPIPS[n].includes(i) ? 'on' : '' })) : h('b', null, '?'));

  /* ---------- свинья ---------- */
  function drawPig(ctx) {
    const { v, seat } = ctx;
    const L = labels(ctx.game);
    const name = (p) => (ctx.local || ctx.readonly ? L[p] : p === seat ? 'Вы' : 'Соперник');
    const sc = (p) => h('div', { class: 'pig-score' + (v.turn === p && !v.over ? ' has' : '') }, h('b', null, name(p)), h('span', null, String(v.score[p])));
    const bar = h('div', { class: 'hd-bar' }, h('i', { style: 'width:' + Math.min(100, Math.max(v.score[0], v.score[1]) / v.goal * 100) + '%' }));
    return h('div', { class: 'board', style: 'width:min(100%,520px)' },
      h('div', { class: 'pig-scores' }, sc(0), sc(1)), bar,
      h('div', { class: 'pig-table' }, v.die ? dieEl(v.die, v.bust ? 'bust' : '') : dieEl(null, ''),
        h('div', null, h('div', { class: 'pig-pile' }, 'В копилке: ' + v.pile), v.bust ? h('p', { class: 'hint-text' }, 'Выпала единица, очки сгорели') : h('p', { class: 'hint-text' }, 'Цель: ' + v.goal))),
      h('div', { class: 'btns', style: 'justify-content:center;margin-top:12px' },
        h('button', { class: 'btn primary', disabled: !ctx.canMove, onclick: () => ctx.send({ roll: true }) }, 'Бросить кубик'),
        h('button', { class: 'btn', disabled: !(ctx.canMove && v.pile), onclick: () => ctx.send({ hold: true }) }, 'Забрать ' + v.pile)));
  }

  /* ---------- кости лжеца ---------- */
  function drawLiars(ctx) {
    const { v, seat } = ctx;
    const L = labels(ctx.game);
    const name = (p) => (ctx.local || ctx.readonly ? L[p] : p === seat ? 'Вы' : 'Соперник');
    const minQ = !v.bid ? 1 : v.bid.q, minF = !v.bid ? 1 : v.bid.f;
    if (!ui.bid || ui.bid.round !== v.round + ':' + (v.bid ? v.bid.q + v.bid.f : 0)) ui.bid = { round: v.round + ':' + (v.bid ? v.bid.q + v.bid.f : 0), q: v.bid ? (v.bid.f === 6 ? v.bid.q + 1 : v.bid.q) : 1, f: v.bid ? (v.bid.f === 6 ? 1 : v.bid.f + 1) : 2 };
    const b = ui.bid;
    const valid = G.liars.higher(v.bid, b.q, b.f) && b.q <= v.total;
    const out = h('div', { class: 'board', style: 'width:min(100%,560px)' });
    const row = (title, dice, cls) => h('div', { class: 'ld-row' }, h('b', null, title), h('div', { class: 'ld-dice' }, dice.map((x) => dieEl(x, cls))));
    if (v.last) {
      const l = v.last;
      out.append(h('div', { class: 'ld-last' },
        h('p', null, name(l.caller) + ' не поверил: ' + name(l.bid.by) + ' называл ' + l.bid.q + ' × ' + l.bid.f + ', на столе оказалось ' + l.count + '. Кубик потерял: ' + name(l.loser) + '.'),
        row(name(0), l.dice[0], ''), row(name(1), l.dice[1], '')));
    }
    const oppDice = v.oppDice || Array(v.oppCount).fill(0);
    out.append(
      row(ctx.local ? name(1 - v.turn) : 'Соперник', oppDice.length ? oppDice : [], ''),
      h('div', { class: 'ld-bid' }, v.bid ? 'Ставка: ' + v.bid.q + ' × ' + v.bid.f + ' (' + name(v.bid.by) + ')' : 'Ставок пока нет'),
      row('Ваши кубики', v.myDice, ''));
    if (!ctx.readonly && !v.over) {
      const step = (k, d, lo, hi) => h('button', { class: 'btn', disabled: !ctx.canMove, onclick: () => { b[k] = Math.max(lo, Math.min(hi, b[k] + d)); ctx.redraw(); } }, d > 0 ? '+' : '−');
      out.append(h('div', { class: 'ld-form' },
        h('div', { class: 'ld-pick' }, step('q', -1, 1, v.total), h('b', null, b.q + ' шт.'), step('q', 1, 1, v.total)),
        h('div', { class: 'ld-faces' }, [1, 2, 3, 4, 5, 6].map((f) => h('button', { class: 'ld-face' + (b.f === f ? ' on' : ''), disabled: !ctx.canMove, onclick: () => { b.f = f; ctx.redraw(); }, 'aria-label': 'Грань ' + f }, dieEl(f, 'mini')))),
        h('div', { class: 'btns', style: 'justify-content:center' },
          h('button', { class: 'btn primary', disabled: !(ctx.canMove && valid), onclick: () => ctx.send({ q: b.q, f: b.f }) }, 'Ставка: ' + b.q + ' × ' + b.f),
          h('button', { class: 'btn', disabled: !(ctx.canMove && v.bid), onclick: () => ctx.send({ call: true }) }, 'Не верю!'))));
    }
    return out;
  }

  /* ---------- слово из пяти ---------- */
  const WD_KEYS = ['йцукенгшщзхъ', 'фывапролджэ', 'ячсмитьбю'];
  function drawWordle(ctx) {
    const { v } = ctx;
    const out = h('div', { class: 'board', style: 'width:min(100%,420px)' });
    const grid = (rows, total, hidden) => h('div', { class: 'wd-grid' + (hidden ? ' small' : '') }, Array.from({ length: total }, (_, r) => {
      const g = rows[r];
      return h('div', { class: 'wd-row' }, Array.from({ length: 5 }, (_, c) => h('span', { class: 'wd-cell' + (g ? ' f' + g.fb[c] : '') }, g && g.w ? g.w[c].toUpperCase() : '')));
    }));
    const st = {};
    v.mine.forEach((g) => g.w.split('').forEach((ch, i) => { st[ch] = Math.max(st[ch] || 0, g.fb[i] + 1); }));
    const known = v.hints.map((x) => 'Буква ' + (x.pos + 1) + ': ' + x.letter.toUpperCase()).join(', ');
    const go = () => { const w = ui.word.trim(); if (!/^[а-яё]{5}$/i.test(w)) { ctx.toast('Нужно слово из пяти русских букв'); return; } ui.word = ''; ctx.send({ word: w }); };
    const input = h('input', { id: 'wdInput', class: 'bc-input hg-input', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: 5, placeholder: 'слово', value: ui.word, disabled: !ctx.canMove, 'aria-label': 'Слово из пяти букв',
      oninput: (e) => { ui.word = e.target.value.replace(/[^а-яёА-ЯЁ]/g, '').slice(0, 5); e.target.value = ui.word; }, onkeydown: (e) => { if (e.key === 'Enter' && ctx.canMove) go(); } });
    out.append(...[grid(v.mine, v.tries, false),
      known ? h('p', { class: 'hint-text' }, 'Подсказки: ' + known) : null,
      v.over || v.word ? h('p', { class: 'hint-text' }, 'Загаданное слово: ' + (v.word || '').toUpperCase()) : null,
      !v.over ? h('div', { class: 'bc-form' }, input, h('button', { class: 'btn primary', disabled: !ctx.canMove, onclick: go }, 'Назвать')) : null,
      h('div', { class: 'wd-keys' }, WD_KEYS.map((row) => h('div', null, row.split('').map((ch) => h('span', { class: 'wd-key' + (st[ch] ? ' f' + (st[ch] - 1) : '') }, ch.toUpperCase()))))),
      v.alone ? null : h('h4', { class: 'bc-h' }, 'Соперник' + (v.oppDone ? ' (уже угадал)' : '')),
      v.alone ? null : grid(v.opp.map((x) => ({ fb: x.fb })), Math.max(v.oppTries, v.opp.length), true)].filter(Boolean));
    return out;
  }

  /* ---------- лиса и гончие ---------- */
  function drawFox(ctx) {
    const { v, seat } = ctx;
    const grid = h('div', { class: 'kn fx' });
    const mine = ctx.local ? v.turn : seat;
    const sel = ui.sel && v.turn === 1 ? ui.sel : null;
    const dests = v.moves.filter((m) => (v.turn === 0 ? true : sel && m.from[0] === sel[0] && m.from[1] === sel[1]));
    const canFrom = new Set(v.turn === 1 ? v.moves.map((m) => m.from[0] * 8 + m.from[1]) : []);
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const dark = (r + c) % 2 === 1;
      const isFox = v.fox[0] === r && v.fox[1] === c, hound = v.hounds.some((x) => x[0] === r && x[1] === c);
      const dest = ctx.canMove && dests.some((m) => m.to[0] === r && m.to[1] === c);
      const pick = ctx.canMove && v.turn === 1 && hound && canFrom.has(r * 8 + c);
      let onclick = null;
      if (dest) onclick = () => { ui.sel = null; ctx.send(v.turn === 0 ? { to: [r, c] } : { from: sel, to: [r, c] }); };
      else if (pick) onclick = () => { ui.sel = [r, c]; ctx.redraw(); };
      grid.append(h('button', {
        class: 'kn-cell ' + (dark ? 'dk' : 'lt') + (dest ? ' ok reach' : '') + (pick ? ' ok' : '') + (sel && sel[0] === r && sel[1] === c ? ' reach' : '') + (v.last && v.last[0] === r && v.last[1] === c ? ' lastm' : ''),
        disabled: !onclick, 'aria-label': 'Клетка ' + 'абвгдежз'[c] + (8 - r), onclick,
      }, isFox ? h('span', { class: 'fx-p fox' }, 'Л') : hound ? h('span', { class: 'fx-p hnd' }, 'Г') : ''));
    }
    return h('div', { class: 'board', style: 'display:grid;place-items:center' }, grid);
  }

  /* ---------- бинго ---------- */
  function bingoGrid(board, called, opts) {
    const L = G.bingo.lines;
    const done = new Set(); L.forEach((l) => { if (l.every((i) => called.includes(board[i]))) l.forEach((i) => done.add(i)); });
    return h('div', { class: 'bg-grid' }, board.map((n, i) => {
      const hit = called.includes(n);
      const can = opts && opts.can && !hit;
      return h('button', { class: 'bg-cell' + (hit ? ' hit' : '') + (done.has(i) ? ' line' : '') + (opts && opts.last === n ? ' last' : ''), disabled: !can, 'aria-label': 'Число ' + n, onclick: can ? () => opts.pick(n) : null }, String(n));
    }));
  }
  function bingoLetters(k, goal) {
    const word = 'БИНГО';
    return h('span', { class: 'bg-letters' }, goal === 5 ? word.split('').map((c, i) => h('i', { class: i < k ? 'on' : '' }, c)) : h('b', null, k + ' из ' + goal));
  }
  function drawBingo(ctx) {
    const { v } = ctx;
    const out = h('div', { class: 'board', style: 'width:min(100%,460px)' });
    if (v.phase === 'setup') {
      if (ctx.readonly) return h('div', { class: 'board' }, h('p', { class: 'hint-text' }, 'Игроки расставляют числа.'));
      if (v.ready[0]) {
        out.append(h('p', { class: 'hint-text' }, 'Вы расставили числа. Ждём соперника.'), bingoGrid(v.board, [], null));
        return out;
      }
      if (!ui.bgb || ui.bgb.length !== 25) ui.bgb = Array(25).fill(null);
      const b = ui.bgb, cnt = b.filter((x) => x !== null).length;
      const redo = () => ctx.redraw();
      out.append(h('p', { class: 'hint-text' }, cnt < 25 ? 'Нажимайте на клетки: числа ставятся по порядку, следующее число ' + (cnt + 1) + '. Соперник ваше поле не увидит.' : 'Все числа расставлены. Нажмите «Готово».'),
        h('div', { class: 'bg-grid' }, b.map((n, i) => h('button', { class: 'bg-cell' + (n !== null ? ' hit set' : ''), 'aria-label': 'Клетка ' + (i + 1),
          onclick: () => { if (n === null && cnt < 25) { b[i] = cnt + 1; redo(); } else if (n === cnt) { b[i] = null; redo(); } else if (n !== null) ctx.toast('Убрать можно только последнее число'); } }, n === null ? '' : String(n)))),
        h('div', { class: 'btns', style: 'justify-content:center;margin-top:12px' },
          h('button', { class: 'btn', disabled: !cnt, onclick: () => { const i = b.indexOf(cnt); if (i >= 0) b[i] = null; redo(); } }, 'Отменить'),
          h('button', { class: 'btn', disabled: !cnt, onclick: () => { ui.bgb = Array(25).fill(null); redo(); } }, 'Очистить'),
          h('button', { class: 'btn', onclick: () => { ui.bgb = null; ctx.send({ random: true }); } }, 'Случайно'),
          h('button', { class: 'btn primary', disabled: cnt < 25, onclick: () => { const bd = b.slice(); ui.bgb = null; ctx.send({ board: bd }); } }, 'Готово')));
      return out;
    }
    const last = v.last ? v.last.n : null;
    out.append(
      h('div', { class: 'bg-lines' }, h('div', null, h('b', null, ctx.local || ctx.readonly ? 'Игрок 1' : 'Вы'), bingoLetters(v.myLines, v.goal)),
        h('div', null, h('b', null, ctx.local || ctx.readonly ? 'Игрок 2' : 'Соперник'), bingoLetters(v.oppLines, v.goal))),
      bingoGrid(v.board || Array.from({ length: 25 }, (_, i) => i + 1), v.called, { can: ctx.canMove, pick: (n) => ctx.send({ n }), last }),
      v.called.length ? h('p', { class: 'hint-text' }, 'Названо: ' + v.called.slice(-12).join(', ')) : h('p', { class: 'hint-text' }, 'Называйте число, нажав на него на своём поле.'));
    if (v.oppBoard) out.append(h('h4', { class: 'bc-h' }, 'Поле соперника'), bingoGrid(v.oppBoard, v.called, null));
    return out;
  }

  /* ---------- виселица ---------- */
  function hangSvg(n) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 160 190'); svg.setAttribute('class', 'hg-svg');
    const parts = [
      '<path d="M10 180H90M50 180V15" />',
      '<path d="M50 15H112M50 42L75 15" /><path d="M112 15V38" />',
      '<circle cx="112" cy="52" r="14" />',
      '<path d="M112 66V118" />',
      '<path d="M112 80L92 104M112 80L132 104" />',
      '<path d="M112 118L94 152" />',
      '<path d="M112 118L130 152" />',
    ];
    svg.innerHTML = '<g fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">' + parts.slice(0, n).join('') + '</g>';
    return svg;
  }
  function drawHang(ctx) {
    const { v, seat } = ctx;
    const out = h('div', { class: 'board', style: 'width:min(100%,560px)' });
    const asSetter = ctx.local || seat === v.setter;
    if (v.phase === 'setup') {
      if (ctx.readonly || !asSetter) { out.append(h('p', { class: 'hint-text' }, ctx.readonly ? 'Загадывается слово.' : 'Соперник загадывает слово. Подождите.')); return out; }
      const ok = (x) => /^[а-яё]{3,12}$/i.test(x);
      const go = () => { if (!ok(ui.word.trim())) { ctx.toast('Нужно слово из 3-12 русских букв'); return; } const w = ui.word.trim(); ui.word = ''; ctx.send({ word: w }); };
      const input = h('input', {
        id: 'hgInput', class: 'bc-input hg-input', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: 12, placeholder: 'слово', value: ui.word,
        'aria-label': 'Загаданное слово',
        oninput: (e) => { ui.word = e.target.value.replace(/[^а-яёА-ЯЁ]/g, '').slice(0, 12); e.target.value = ui.word; },
        onkeydown: (e) => { if (e.key === 'Enter') go(); },
      });
      out.append(h('p', { class: 'hint-text' }, 'Загадайте слово от 3 до 12 букв. Соперник его не увидит.'),
        h('div', { class: 'bc-form' }, input, h('button', { class: 'btn primary', onclick: go }, 'Загадать'), h('button', { class: 'btn', onclick: () => ctx.send({ random: true }) }, 'Случайное')));
      return out;
    }
    const mask = v.mask || [];
    const word = v.word || v.revealed;
    const guessed = v.guessed || [];
    const cells = mask.map((c, i) => {
      const shown = c || (v.over && word ? word[i] : null);
      return h('span', { class: 'hg-cell' + (c ? ' on' : shown ? ' miss' : (word && !c ? ' hid' : '')) }, shown ? shown.toUpperCase() : (word ? word[i].toUpperCase() : ''));
    });
    const canGuess = ctx.canMove && !asSetter || (ctx.local && ctx.canMove);
    const guessBlock = [];
    if (!asSetter || ctx.local) {
      const key = (l) => {
        const used = guessed.includes(l);
        const hit = used && word ? word.includes(l) : used && mask.includes(l);
        return h('button', { class: 'hg-key' + (used ? (hit ? ' hit' : ' bad') : ''), disabled: used || !ctx.canMove, onclick: () => ctx.send({ letter: l }) }, l.toUpperCase());
      };
      const go = () => { const w = ui.guess.trim(); if (!/^[а-яё]{3,12}$/i.test(w)) { ctx.toast('Нужно слово из 3-12 русских букв'); return; } ui.guess = ''; ctx.send({ word: w }); };
      guessBlock.push(h('div', { class: 'hg-keys' }, 'абвгдежзийклмнопрстуфхцчшщъыьэюя'.split('').filter((l) => l !== 'ё').map(key)));
      guessBlock.push(h('div', { class: 'bc-form' },
        h('input', { id: 'hgGuess', class: 'bc-input hg-input', autocomplete: 'off', spellcheck: 'false', maxlength: 12, placeholder: 'слово целиком', value: ui.guess, disabled: !ctx.canMove,
          oninput: (e) => { ui.guess = e.target.value.replace(/[^а-яёА-ЯЁ]/g, '').slice(0, 12); e.target.value = ui.guess; },
          onkeydown: (e) => { if (e.key === 'Enter' && ctx.canMove) go(); } }),
        h('button', { class: 'btn', disabled: !ctx.canMove, onclick: go }, 'Назвать слово')));
    }
    out.append(...[
      h('div', { class: 'hg-top' }, hangSvg(v.wrong), h('div', null, h('p', { class: 'hg-count' }, 'Ошибки: ' + v.wrong + ' из ' + v.max),
        h('p', { class: 'hint-text' }, guessed.length ? 'Названо: ' + guessed.map((x) => x.toUpperCase()).join(' ') : 'Букв пока не называли'))),
      h('div', { class: 'hg-word' }, cells),
      asSetter && !ctx.local && !v.over ? h('p', { class: 'hint-text' }, 'Это ваше слово, соперник видит только закрытые буквы.') : null,
      ...guessBlock].filter(Boolean));
    return out;
  }

  /* ---------- превращение слова ---------- */
  function drawLadder(ctx) {
    const { v } = ctx;
    const word = (w, cls) => h('span', { class: 'lw' + (cls ? ' ' + cls : '') }, w.toUpperCase());
    const go = () => {
      const w = ui.word.trim();
      if (!w) { ctx.toast('Введите слово'); return; }
      ui.word = ''; ctx.send({ word: w });
    };
    const input = h('input', {
      id: 'lwInput', class: 'bc-input lw-input', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: 8, placeholder: '…',
      value: ui.word, 'aria-label': 'Следующее слово',
      oninput: (e) => { ui.word = e.target.value.replace(/[^а-яёА-ЯЁ]/g, '').slice(0, 8); e.target.value = ui.word; },
    });
    input.disabled = !ctx.canMove;
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && ctx.canMove) go(); });
    const chainEl = (arr, mark) => {
      const box = h('div', { class: 'lw-chain' });
      arr.forEach((w, i) => { if (i) box.append(h('span', { class: 'lw-arrow' }, '→')); box.append(word(w, i === arr.length - 1 && mark ? 'cur' : '')); });
      return box;
    };
    const out = h('div', { class: 'board', style: 'width:min(100%,560px)' });
    out.append(...[
      h('div', { class: 'lw-goal' }, word(v.start, 'edge'), h('span', { class: 'lw-arrow' }, '⇒'), word(v.target, 'edge')),
      h('p', { class: 'hint-text' }, v.best ? 'Кратчайший путь: ' + v.best + (v.best % 10 === 1 && v.best !== 11 ? ' шаг.' : v.best % 10 >= 2 && v.best % 10 <= 4 && (v.best < 10 || v.best > 20) ? ' шага.' : ' шагов.') : ''),
      h('h4', { class: 'bc-h' }, 'Ваша цепочка'), chainEl(v.myChain.length ? v.myChain : ['?'], true),
      v.hint ? h('p', { class: 'hint-text' }, 'Подсказка: ' + v.hint.toUpperCase()) : null,
      h('div', { class: 'bc-form' }, input,
        h('button', { class: 'btn primary', disabled: !ctx.canMove, onclick: go }, 'Сходить'),
        h('button', { class: 'btn', disabled: !ctx.canMove || v.myChain.length < 2, onclick: () => ctx.send({ back: true }) }, 'Шаг назад')),
      v.alone ? null : h('h4', { class: 'bc-h' }, 'Соперник'),
      v.alone ? null : v.oppChain ? chainEl(v.oppChain, false) : h('p', { class: 'hint-text' }, 'Сделано шагов: ' + v.oppLen + (v.oppDone ? ' (дошёл до цели)' : ''))].filter(Boolean));
    return out;
  }


  /* ---------- шахматы ---------- */
  const chOwner = (x) => (x === null ? null : x === x.toUpperCase() ? 0 : 1);
  /* Фигуры нарисованы SVG, а не символами Юникода: символ пешки на многих системах превращается в цветной эмодзи. */
  const CH_PATHS = {
    P: ['M22.5 17c-3.6 0-6 2.7-6 5.8 0 1.8.9 3.2 2.1 4.2-3 1.2-5.1 4.2-5.1 8h18c0-3.8-2.1-6.800-5.100-8 1.200-1 2.100-2.400 2.100-4.200 0-3.100-2.400-5.800-6-5.800z', 'M9.500 39h26v-3h-26z'],
    R: ['M10 38h25v-4l-3-3V19l3-3v-6h-5v3h-4v-3h-6v3h-4v-3h-5v6l3 3v12l-3 3z', 'M8.500 39.500h28v-2h-28z'],
    N: ['M10 38c0-9 3-13 7-17-3 0-5 1.500-7 5l-3-3c2-4 5-7 9-9l1-5 4 3c10 1 17 8 17 26z'],
    B: ['M22.500 5c-3 3-6.500 6-6.500 11 0 3 2 5 4 6-1 2-5 4-6 8 0 2 1 3 2 4h13c1-1 2-2 2-4-1-4-5-6-6-8 2-1 4-3 4-6 0-5-3.500-8-6.500-11z', 'M9.500 39h26v-3h-26z'],
    Q: ['M8 13l5 18h19l5-18-7 9-2-11-5 11-5-11-2 11z', 'M11 31h23v5H11z', 'M9 39.500h27v-3H9z'],
    K: ['M21 3h3v4h4v3h-4v4h-3v-4h-4V7h4z', 'M22.500 15c-6.500 0-12 3.500-12 10.500 0 3.500 2 6 4.500 7v5h15v-5c2.500-1 4.500-3.500 4.500-7 0-7-5.500-10.500-12-10.500z', 'M9.500 39.500h26v-2.500h-26z'],
  };
  function chPiece(x) {
    const NS = 'http://www.w3.org/2000/svg', t = x.toUpperCase(), white = chOwner(x) === 0;
    const s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 45 45'); s.setAttribute('class', 'cp ' + (white ? 'p0' : 'p1')); s.setAttribute('aria-hidden', 'true');
    CH_PATHS[t].forEach((d) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); s.append(p); });
    if (t === 'N') { const e = document.createElementNS(NS, 'circle'); e.setAttribute('cx', '19'); e.setAttribute('cy', '15'); e.setAttribute('r', '1.600'); e.setAttribute('class', 'eye'); s.append(e); }
    if (t === 'B') { const l = document.createElementNS(NS, 'path'); l.setAttribute('d', 'M22.500 11v7M19.500 14.500h6'); l.setAttribute('class', 'cut'); s.append(l); }
    if (t === 'Q') [8, 15.500, 22.500, 29.500, 37].forEach((cx, i) => { const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', cx); c.setAttribute('cy', i % 2 ? 10 : 12.500); c.setAttribute('r', '2.200'); s.append(c); });
    return s;
  }
  function drawChess(ctx) {
    const { v, game } = ctx;
    const who = ctx.local ? v.turn : ctx.seat;
    const flip = !ctx.local && ctx.seat === 1;
    const legal = ctx.canMove ? game.legal(v, who) : [];
    const sel = ui.sel && v.board[ui.sel[0]][ui.sel[1]] !== null && chOwner(v.board[ui.sel[0]][ui.sel[1]]) === who ? ui.sel : null;
    const from = sel ? legal.filter((m) => m.from[0] === sel[0] && m.from[1] === sel[1]) : [];
    const dests = new Map(from.map((m) => [m.to[0] * 8 + m.to[1], m]));
    const starts = new Set(legal.map((m) => m.from[0] * 8 + m.from[1]));
    const lastSet = new Set((v.last || []).map(([r, c]) => r * 8 + c));
    let kingAt = -1;
    if (v.check) { const k = v.turn === 0 ? 'K' : 'k'; v.board.forEach((row, r) => row.forEach((x, c) => { if (x === k) kingAt = r * 8 + c; })); }
    const promo = ui.promo && ctx.canMove ? ui.promo : null;
    if (ui.promo && !promo) ui.promo = null;

    function click(r, c) {
      if (promo) { ui.promo = null; ctx.redraw(); return; }
      const k = r * 8 + c;
      if (sel && dests.has(k)) {
        const mv = dests.get(k);
        if (mv.promo) { ui.promo = { from: mv.from, to: mv.to }; ctx.redraw(); return; }
        ui.sel = null; ctx.send({ from: mv.from, to: mv.to }); return;
      }
      ui.sel = chOwner(v.board[r][c]) === who && starts.has(k) ? [r, c] : null;
      ctx.redraw();
    }

    const grid = h('div', { class: 'grid chs' });
    for (let dr = 0; dr < 8; dr++) for (let dc = 0; dc < 8; dc++) {
      const r = flip ? 7 - dr : dr, c = flip ? 7 - dc : dc;
      const k = r * 8 + c, x = v.board[r][c];
      let cls = 'cell' + ((r + c) % 2 === 1 ? ' dark' : '');
      if (lastSet.has(k)) cls += ' trail';
      if (sel && sel[0] === r && sel[1] === c) cls += ' sel';
      else if (dests.has(k)) cls += x !== null ? ' cap' : ' dest';
      else if (starts.has(k) && !sel) cls += ' can';
      if (k === kingAt) cls += ' chk-check';
      grid.append(h('button', { class: cls, disabled: !ctx.canMove, onclick: () => click(r, c), 'aria-label': 'Ряд ' + (8 - r) + ', колонка ' + 'abcdefgh'[c] },
        x === null ? null : chPiece(x)));
    }
    const out = h('div', { class: 'board' }, grid);
    if (promo) {
      const bar = h('div', { class: 'promo' }, h('span', null, 'Превратить пешку в:'));
      ['Q', 'R', 'B', 'N'].forEach((q) => bar.append(h('button', { class: 'btn cp-btn', onclick: () => { const mv = ui.promo; ui.promo = null; ui.sel = null; ctx.send({ from: mv.from, to: mv.to, promo: q }); } }, chPiece(who === 0 ? q : q.toLowerCase()))));
      out.append(bar);
    }
    return out;
  }


  /* ---------- угадай карту ---------- */
  function drawBus(ctx) {
    const { v } = ctx;
    const stage = v.run.length;
    const Q = ['Красная или чёрная?', 'Больше ⬆ или меньше ⬇ предыдущей?', 'По центру или сбоку от двух карт?', 'Какая масть?'];
    const OPTS = [
      [['red', '♥♦ Красная', 'red'], ['black', '♠♣ Чёрная', '']],
      [['high', '⬆ Больше', ''], ['low', '⬇ Меньше', '']],
      [['in', 'По центру', ''], ['out', 'Сбоку', '']],
      [['S', '♠', ''], ['H', '♥', 'red'], ['D', '♦', 'red'], ['C', '♣', '']],
    ];
    const steps = h('div', { class: 'bus-steps' });
    Q.forEach((q, i) => steps.append(h('div', { class: 'bus-step' + (i < stage ? ' done' : i === stage ? ' cur' : '') }, (i < stage ? '✓ ' : '') + q)));
    const row = (arr, next) => {
      const el = h('div', { class: 'row bus-row' });
      arr.forEach((c) => el.append(cardEl(c)));
      if (next) el.append(next.r ? cardEl(next, { cls: 'peek' }) : cardEl({ s: '?' }));
      return el;
    };
    const lastLine = (l, who) => l ? h('div', { class: 'bus-last ' + (l.ok ? 'ok' : 'bad') }, h('span', null, who + (l.ok ? ': верно' : ': ошибка') + ' — '), ...l.cards.map((c) => cardEl(c, { cls: 'mini' }))) : null;
    const btns = h('div', { class: 'btns bus-btns' });
    if (!ctx.readonly) OPTS[stage].forEach(([a, t, cls]) => btns.append(h('button', { class: 'btn primary bus-opt ' + cls, disabled: !ctx.canMove, onclick: () => ctx.send({ a }) }, t)));
    return h('div', { class: 'board', style: 'width:min(100%,640px)' },
      h('div', { class: 'table' },
        h('div', { class: 'bus-h' }, 'Этап ' + (stage + 1) + ' из 4'),
        steps,
        row(v.run, v.next || { s: '?' }),
        v.hint ? h('p', { class: 'hint-text' }, 'Подсказка: следующая карта ' + v.hint) : null,
        lastLine(v.last, 'Ваша попытка'),
        h('div', { class: 'deck' }, h('div', null, 'Ваших ошибок: ' + v.fails), h('div', null, 'В колоде: ' + v.deckCount)),
        v.alone ? null : h('h4', { class: 'bc-h' }, 'Соперник · этап ' + (v.oppRun.length + 1) + ' · ошибок: ' + v.oppFails + (v.oppDone ? ' · уже прошёл все этапы' : '')),
        !v.alone && v.oppRun.length ? row(v.oppRun) : null,
        v.alone ? null : lastLine(v.oppLast, 'Соперник')),
      btns);
  }


  /* ---------- калах ---------- */
  function drawKalah(ctx) {
    const { v } = ctx;
    const who = ctx.local ? v.turn : ctx.seat;
    const flip = !ctx.local && ctx.seat === 1;
    const bottom = flip ? [7, 8, 9, 10, 11, 12] : [0, 1, 2, 3, 4, 5];
    const top = flip ? [5, 4, 3, 2, 1, 0] : [12, 11, 10, 9, 8, 7];
    const store = (idx, who2, side) => h('div', { class: 'kl-store ' + side + (v.last === idx ? ' last' : ''), 'aria-label': 'Калах' }, h('b', null, String(v.pits[idx])), h('span', null, who2));
    const pit = (idx) => {
      const owner = idx < 7 ? 0 : 1, n = v.pits[idx];
      const dots = h('div', { class: 'kl-dots' });
      for (let i = 0; i < Math.min(n, 12); i++) dots.append(h('i', null));
      const b = h('button', { class: 'kl-pit' + (v.last === idx ? ' last' : '') + (owner === who ? ' own' : ''), disabled: !(ctx.canMove && owner === who && n > 0), onclick: () => ctx.send({ i: idx - owner * 7 }) },
        h('b', null, String(n)), dots);
      return b;
    };
    const mine = flip ? 13 : 6, opp = flip ? 6 : 13;
    const g = h('div', { class: 'kl-board' });
    g.append(store(opp, ctx.local ? 'Верхний' : 'Соперник', 'l'));
    top.forEach((i) => g.append(pit(i)));
    g.append(store(mine, ctx.local ? 'Нижний' : 'Вы', 'r'));
    bottom.forEach((i) => g.append(pit(i)));
    return h('div', { class: 'board', style: 'width:min(100%,720px)' }, g);
  }

  /* ---------- ним ---------- */
  function drawNim(ctx) {
    const { v } = ctx;
    const sel = ui.nim && ui.nim.h < v.heaps.length && ui.nim.n <= v.heaps[ui.nim.h] ? ui.nim : null;
    const out = h('div', { class: 'board', style: 'width:min(100%,520px)' });
    v.heaps.forEach((n, hi) => {
      const row = h('div', { class: 'nim-row' }, h('span', { class: 'nim-n' }, String(n)));
      for (let j = 0; j < n; j++) {
        const taken = sel && sel.h === hi && j >= n - sel.n;
        row.append(h('button', { class: 'nim-stone' + (taken ? ' sel' : ''), disabled: !ctx.canMove, 'aria-label': 'Камень ' + (j + 1), onclick: () => { ui.nim = { h: hi, n: n - j }; ctx.redraw(); } }));
      }
      out.append(row);
    });
    const go = h('button', { class: 'btn primary', disabled: !(ctx.canMove && sel), onclick: () => { const mv = ui.nim; ui.nim = null; ctx.send({ h: mv.h, n: mv.n }); } }, sel ? 'Взять ' + sel.n : 'Выберите камни');
    out.append(h('div', { class: 'btns', style: 'justify-content:center;margin-top:14px' }, go));
    return out;
  }

  /* ---------- память ---------- */
  const MEM_SHAPE = ['●', '■', '▲', '◆'];
  const memSym = (c) => h('span', { class: 'mem-sym c' + Math.floor(c / 4) }, MEM_SHAPE[c % 4]);
  function drawMemory(ctx) {
    const { v } = ctx;
    const prev = ui.memPrev && ui.memPrev.length === v.cards.length ? ui.memPrev : null;
    const grid = h('div', { class: 'mem-grid' });
    v.cards.forEach((c, i) => {
      const open = c !== null;
      const own = v.matched[i];
      const hinted = v.hint && v.hint.includes(i);
      const fresh = prev && open && !prev[i];
      const newGot = prev && own !== null && prev[i] !== 'got';
      const cls = 'mem-card' + (open ? ' open' : '') + (own !== null ? ' got p' + own : '') + (hinted ? ' hint' : '') + (fresh ? ' flip' : '') + (newGot ? ' match' : '');
      const peek = !open && v.all ? h('span', { class: 'mem-peek' }, memSym(v.all[i])) : null;
      grid.append(h('button', { class: cls, disabled: !ctx.canMove || own !== null, 'aria-label': 'Карточка ' + (i + 1), onclick: () => ctx.send({ i }) }, open ? memSym(c) : peek));
    });
    ui.memPrev = v.cards.map((c, i) => (v.matched[i] !== null ? 'got' : c !== null));
    return h('div', { class: 'board', style: 'width:min(100%,520px)' }, grid);
  }

  /* ---------- мельница ---------- */
  function drawMills(ctx) {
    const { v, game } = ctx;
    const who = ctx.local ? v.turn : ctx.seat;
    const NS = 'http://www.w3.org/2000/svg';
    const el = (tag, attrs) => { const e = document.createElementNS(NS, tag); Object.entries(attrs || {}).forEach(([k, x]) => e.setAttribute(k, x)); return e; };
    const pos = (i) => {
      const r = Math.floor(i / 8), k = i % 8, lo = 25 + 50 * r, hi = 275 - 50 * r, mid = 150;
      return [[lo, lo], [mid, lo], [hi, lo], [hi, mid], [hi, hi], [mid, hi], [lo, hi], [lo, mid]][k];
    };
    const moves = ctx.canMove ? game.moves(v, who) : [];
    const sel = ui.mill !== undefined && ui.mill !== null && v.board[ui.mill] === who && !v.rem ? ui.mill : null;
    if (ui.mill !== undefined && sel === null) ui.mill = null;
    const remSet = new Set(moves.filter((m) => m.rem !== undefined).map((m) => m.rem));
    const toSet = new Set(moves.filter((m) => m.to !== undefined && (m.from === undefined || m.from === sel)).map((m) => m.to));
    const fromSet = new Set(moves.filter((m) => m.from !== undefined).map((m) => m.from));
    const click = (i) => {
      if (!ctx.canMove) return;
      if (v.rem) { if (remSet.has(i)) ctx.send({ rem: i }); return; }
      if (v.toPlace[who] > 0) { if (toSet.has(i)) ctx.send({ to: i }); return; }
      if (v.board[i] === who && fromSet.has(i)) { ui.mill = i; ctx.redraw(); return; }
      if (sel !== null && toSet.has(i)) { ui.mill = null; ctx.send({ from: sel, to: i }); return; }
      ui.mill = null; ctx.redraw();
    };
    const svg = el('svg', { viewBox: '0 0 300 300', class: 'mill-svg', role: 'group', 'aria-label': 'Поле мельницы' });
    [0, 1, 2].forEach((r) => { const lo = 25 + 50 * r, w = 250 - 100 * r; svg.append(el('rect', { x: lo, y: lo, width: w, height: w, class: 'mill-line', fill: 'none' })); });
    [[150, 25, 150, 125], [150, 175, 150, 275], [25, 150, 125, 150], [175, 150, 275, 150]].forEach(([a, b, c, d]) => svg.append(el('line', { x1: a, y1: b, x2: c, y2: d, class: 'mill-line' })));
    const last = v.last || {};
    for (let i = 0; i < 24; i++) {
      const [x, y] = pos(i), p = v.board[i];
      const g = el('g', { class: 'mill-pt' + (ctx.canMove ? ' live' : ''), tabindex: ctx.canMove ? '0' : '-1', role: 'button', 'aria-label': 'Точка ' + (i + 1) });
      g.append(el('circle', { cx: x, cy: y, r: 20, class: 'mill-hit' }));
      if (p === null) {
        g.append(el('circle', { cx: x, cy: y, r: toSet.has(i) ? 8 : 4.5, class: 'mill-empty' + (toSet.has(i) ? ' dest' : '') }));
      } else {
        g.append(el('circle', { cx: x, cy: y, r: 14, class: 'mill-piece p' + p + (sel === i ? ' sel' : '') + (remSet.has(i) ? ' rem' : '') + (last.to === i ? ' last' : '') + (fromSet.has(i) && sel === null && !v.rem && v.toPlace[who] === 0 ? ' can' : '') }));
      }
      g.addEventListener('click', () => click(i));
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); click(i); } });
      svg.append(g);
    }
    return h('div', { class: 'board', style: 'width:min(100%,480px)' }, svg);
  }

  /* ---------- домино ---------- */
  const PIPS = { 0: [], 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  function half(n) {
    const g = h('div', { class: 'half' });
    for (let i = 0; i < 9; i++) g.append(h('i', { class: PIPS[n].includes(i) ? 'pip on' : 'pip' }));
    return g;
  }
  function tileEl(t, o) {
    o = o || {};
    const back = t[0] < 0;
    const cls = 'dom' + (back ? ' back' : '') + (o.cls ? ' ' + o.cls : '');
    const kids = back ? [] : [half(t[0]), h('b', { class: 'sep' }), half(t[1])];
    if (o.onclick) return h('button', { class: cls, disabled: o.disabled, onclick: o.onclick, 'aria-label': back ? 'Кость' : 'Кость ' + t[0] + ':' + t[1] }, kids);
    return h('div', { class: cls }, kids);
  }
  function drawDomino(ctx) {
    const { v, game } = ctx;
    const ends = v.chain.length ? [v.chain[0][0], v.chain[v.chain.length - 1][1]] : null;
    const blind = !!v.blind;
    const idx = blind ? v.hand.map((_, i) => i) : game.playable(v.hand, ends);
    const myTurn = ctx.canMove;
    const opp = h('div', { class: 'row' }, h('span', { class: 'lbl' }, 'Соперник: ' + v.oppCount));
    if (v.oppHand) v.oppHand.forEach((x) => opp.append(tileEl(x)));
    else for (let i = 0; i < v.oppCount; i++) opp.append(tileEl([-1, -1]));
    const chain = h('div', { class: 'row center chain' });
    if (!v.chain.length) chain.append(h('span', { class: 'lbl' }, blind ? 'Стол скрыт' : 'Стол пуст: ходите любой костью'));
    v.chain.forEach((x) => chain.append(tileEl(x)));
    const hand = h('div', { class: 'row' }, h('span', { class: 'lbl' }, 'Ваши кости'));
    v.hand.forEach((x, i) => {
      const can = myTurn && idx.includes(i);
      hand.append(tileEl(x, {
        disabled: !can, cls: (can && !blind ? 'playable' : '') + (ui.sel === i ? ' sel' : ''),
        onclick: () => {
          if (blind) { const side = ui.side; ui.side = side === 'R' ? 'L' : 'R'; ctx.send({ place: { i, side } }); return; }
          if (!ends) { ctx.send({ place: { i, side: 'R' } }); return; }
          const t = x;
          const L = t[0] === ends[0] || t[1] === ends[0], R = t[0] === ends[1] || t[1] === ends[1];
          if (L && R) { ui.sel = ui.sel === i ? null : i; ctx.redraw(); } else ctx.send({ place: { i, side: R ? 'R' : 'L' } });
        },
      }));
    });
    const btns = h('div', { class: 'btns', style: 'justify-content:center;margin-top:12px' });
    if (!ctx.readonly) {
      if (ui.sel !== null && ends) {
        const i = ui.sel;
        btns.append(h('button', { class: 'btn primary', onclick: () => { ui.sel = null; ctx.send({ place: { i, side: 'L' } }); } }, 'Слева (к ' + ends[0] + ')'),
          h('button', { class: 'btn primary', onclick: () => { ui.sel = null; ctx.send({ place: { i, side: 'R' } }); } }, 'Справа (к ' + ends[1] + ')'));
      } else if (myTurn && !blind && !idx.length) {
        if (v.stockCount > 0) btns.append(h('button', { class: 'btn primary', onclick: () => ctx.send({ draw: true }) }, 'Взять из базара'));
        else btns.append(h('button', { class: 'btn primary', onclick: () => ctx.send({ pass: true }) }, 'Пас'));
      } else if (myTurn && blind) {
        btns.append(h('button', { class: 'btn', onclick: () => ctx.send({ draw: true }) }, 'Взять из базара'), h('button', { class: 'btn', onclick: () => ctx.send({ pass: true }) }, 'Пас'));
      }
    }
    return h('div', { class: 'board', style: 'width:min(100%,760px)' },
      h('div', { class: 'table' }, opp, h('div', { class: 'deck' }, h('div', null, 'В базаре: ' + v.stockCount), ends ? h('div', null, 'Концы: ' + ends[0] + ' и ' + ends[1]) : null), chain, hand),
      btns);
  }

  /* ---------- очко ---------- */
  function drawBJ(ctx) {
    const { v } = ctx;
    const opp = h('div', { class: 'row' }, h('span', { class: 'lbl' }, 'Соперник: ' + v.oppCount + (v.oppStood ? ', остановился' : '')));
    if (v.oppHand) v.oppHand.forEach((c) => opp.append(cardEl(c)));
    else for (let i = 0; i < v.oppCount; i++) opp.append(cardEl({ s: '?' }));
    const hand = h('div', { class: 'row' }, h('span', { class: 'lbl' }, 'Ваши карты'));
    v.hand.forEach((c) => hand.append(cardEl(c)));
    const info = h('div', { class: 'deck' },
      h('div', null, 'Цель: ' + v.goal), h('div', null, 'Ваши очки: ' + (v.total === null ? '?' : v.total)),
      v.oppTotal !== null && v.oppTotal !== undefined ? h('div', null, 'У соперника: ' + v.oppTotal) : null,
      h('div', null, 'В колоде: ' + v.deckCount));
    const btns = h('div', { class: 'btns', style: 'justify-content:center;margin-top:12px' });
    if (!ctx.readonly) {
      btns.append(h('button', { class: 'btn primary', disabled: !ctx.canMove || !v.deckCount, onclick: () => ctx.send({ hit: true }) }, 'Ещё карту'),
        h('button', { class: 'btn', disabled: !ctx.canMove, onclick: () => ctx.send({ stand: true }) }, 'Хватит'));
    }
    return h('div', { class: 'board', style: 'width:min(100%,640px)' }, h('div', { class: 'table' }, opp, info, hand), btns);
  }

  const DRAW = { ttt: drawTTT, c4: drawC4, reversi: drawReversi, checkers: drawCheckers, bs: drawBS, durak: drawDurak, gomoku: drawGomoku, dots: drawDots, rps: drawRps, bulls: drawBulls, domino: drawDomino, bj21: drawBJ, ladder: drawLadder, chess: drawChess, bus: drawBus, kalah: drawKalah, nim: drawNim, memory: drawMemory, mills: drawMills, hang: drawHang, boom: drawBoom, hex: drawHex, sim: drawSim, utt: drawUtt, knight: drawKnight, hundred: drawHundred, pig: drawPig, liars: drawLiars, wordle: drawWordle, fox: drawFox, bingo: drawBingo, weigh: drawWeigh };

  R.draw = function (el, ctx) {
    const key = ctx.game.id + JSON.stringify(ctx.v);
    if (ui.key !== key) { ui.key = key; ui.path = null; ui.sel = null; }
    ctx.canMove = !ctx.readonly && !ctx.v.over && (ctx.local || ctx.v.simul || ctx.v.turn === ctx.seat);
    ctx.redraw = () => R.draw(el, ctx);
    el.replaceChildren(DRAW[ctx.game.id](ctx));
    /* плавное появление только изменившихся элементов */
    try {
      const all = Array.from(el.querySelectorAll('*'));
      const snap = all.map((n) => n.outerHTML);
      const gid = ctx.game.id;
      if (ui.snap && ui.snap.gid === gid && ui.snap.list.length === snap.length && !ctx.noAnim) {
        all.forEach((n, i) => { if (!n.firstElementChild && n.tagName !== 'path' && n.tagName !== 'g' && snap[i] !== ui.snap.list[i]) n.classList.add('pop'); });
      }
      ui.snap = { gid, list: snap };
    } catch (e) { /* анимация не критична */ }
    if (ctx.v.blind) el.append(h('p', { class: 'hint-text' }, ctx.v.selfHidden ? 'Вы спрятали игру от учителя' : 'Администратор скрыл от вас игру'));
    if (ctx.v.modNotes && ctx.v.modNotes.length) el.append(h('p', { class: 'hint-text' }, 'Включены модификаторы: ' + ctx.v.modNotes.join('; ')));
  };
  R.reset = function () { ui.snap = null; ui.memPrev = null; ui.path = null; ui.sel = null; ui.key = ''; };

  root.Render = R;
})(window);
