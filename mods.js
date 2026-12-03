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
  const WIDE = { n: [0, 99], sec: [1, 3600], limit: [1, 600], every: [5, 3600], max: [0, 99], guess: null };
  const num = (key, label, min, max) => {
    const w = WIDE[key];
    return { key, label: label.replace(/\s*\([^)]*\)/, (x) => (/\d-\d|\d+-\d+/.test(x) ? x : '')), type: 'num', min: w ? w[0] : min, max: w ? w[1] : max };
  };
  const sel = (key, label, options) => ({ key, label, type: 'select', options });
  const TURN_GAMES = ['ttt', 'c4', 'reversi', 'checkers', 'chess', 'bus', 'bs', 'gomoku', 'dots', 'bulls', 'domino', 'bj21', 'ladder', 'kalah', 'nim', 'memory', 'mills', 'hang', 'boom', 'hex', 'sim', 'utt', 'knight', 'hundred', 'pig', 'liars', 'wordle', 'fox'];
  const MISERE_GAMES = ['ttt', 'c4', 'reversi', 'checkers', 'chess', 'kalah', 'nim', 'mills', 'gomoku', 'dots'];
  const PENALTY = (g) => {
    if (g === 'durak') return [['cards', 'Взять 2 карты из колоды'], ['none', 'Без штрафа']];
    if (g === 'domino') return [['cards', 'Взять 2 кости из базара'], ['none', 'Без штрафа']];
    if (g === 'bj21') return [['cards', 'Взять 1 карту'], ['none', 'Без штрафа']];
    if (g === 'rps') return [['point', 'Соперник получает очко'], ['none', 'Без штрафа']];
    return [['skip', 'Потерять ход'], ['none', 'Без штрафа']];
  };
  const T_LIMIT = num('limit', 'Секунд, чтобы спрятать', 2, 15);
  const T_PEN = sel('penalty', 'Штраф, если не успел', PENALTY);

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
    { id: 'timer', kind: 'persistent', title: 'Ход на время', params: [num('sec', 'Секунд на ход', 5, 120)],
      desc: 'Не успел сходить, и за игрока ходит компьютер. Работает, когда за столом сидят двое.' },
    { id: 'teacher_now', kind: 'action', title: 'Учитель идёт!', params: [T_LIMIT, T_PEN],
      desc: 'У обоих игроков появляется тревога и кнопка «Спрятать карты». Кто не успел нажать за отведённое время, получает штраф. Спрятанные карты не видны даже самому игроку.' },
    { id: 'teacher_patrol', kind: 'persistent', title: 'Учитель ходит по коридору', params: [num('every', 'В среднем раз в (сек)', 20, 600), T_LIMIT, T_PEN],
      desc: 'Учитель появляется сам в случайные моменты. Чтобы игроки не знали, когда ждать, отключите показ модификаторов галочкой выше.' },
    { id: 'pause', kind: 'persistent', title: 'Пауза', params: [],
      desc: 'Оба игрока не могут ходить, пока пауза не снята. Таймер хода при этом не идёт.' },
    { id: 'say', kind: 'action', title: 'Отправить сообщение игрокам', params: [sel('to', 'Кому', [['all', 'Обоим'], ['0', 'Хозяину'], ['1', 'Гостю']]), { key: 'text', label: 'Текст (до 120 знаков)', type: 'text', max: 120 }],
      desc: 'Игрокам на несколько секунд показывается ваше сообщение.' },
    { id: 'auto_play', kind: 'action', title: 'Сходить за игрока (компьютер)', params: [SEAT],
      desc: 'Компьютер делает за выбранного игрока допустимый ход, даже если сейчас не его очередь.' },
    { id: 'force_win', kind: 'action', title: 'Объявить победителя', params: [SEAT],
      desc: 'Партия заканчивается победой выбранного игрока.' },
    { id: 'force_draw', kind: 'action', title: 'Объявить ничью', params: [],
      desc: 'Партия заканчивается вничью.' },
    { id: 'misere', kind: 'persistent', title: 'Наоборот: побеждает проигравший', params: [], games: MISERE_GAMES,
      desc: 'Когда партия заканчивается, победа достаётся другому игроку. Ничья остаётся ничьей.' },

    /* ----- крестики-нолики ----- */
    { id: 'ttt_set', kind: 'action', title: 'Поставить или стереть знак', games: ['ttt'],
      params: [num('cell', 'Клетка (1-9)', 1, 9), sel('value', 'Что поставить', [['0', 'Крестик'], ['1', 'Нолик'], ['x', 'Очистить']])],
      desc: 'Клетки считаются слева направо, сверху вниз.' },
    { id: 'play_ttt', kind: 'action', title: 'Сходить за игрока', games: ['ttt'],
      params: [SEAT, num('cell', 'Клетка (1-9)', 1, 9)], desc: 'Ход делается за выбранного игрока, даже если сейчас не его очередь.' },
    { id: 'ttt_swap', kind: 'action', title: 'Поменять знаки местами', params: [], games: ['ttt'],
      desc: 'Все крестики становятся ноликами, а нолики крестиками.' },

    /* ----- четыре в ряд ----- */
    { id: 'c4_block', kind: 'persistent', title: 'Заблокировать столбец', games: ['c4'],
      params: [num('col', 'Столбец (1-7)', 1, 7)], desc: 'В этот столбец нельзя бросать фишки.' },
    { id: 'c4_pop', kind: 'action', title: 'Убрать верхнюю фишку', games: ['c4'],
      params: [num('col', 'Столбец (1-7)', 1, 7)], desc: 'Верхняя фишка столбца исчезает, остальные остаются на местах.' },
    { id: 'play_c4', kind: 'action', title: 'Сходить за игрока', games: ['c4'],
      params: [SEAT, num('col', 'Столбец (1-7)', 1, 7)], desc: 'Фишка бросается за выбранного игрока.' },
    { id: 'c4_swap', kind: 'action', title: 'Поменять цвета всех фишек', params: [], games: ['c4'],
      desc: 'Красные становятся жёлтыми, жёлтые красными. Победа пересчитывается.' },

    /* ----- реверси ----- */
    { id: 'rev_set', kind: 'action', title: 'Поставить или убрать фишку', games: ['reversi'],
      params: [num('row', 'Ряд (1-8)', 1, 8), num('col', 'Колонка (1-8)', 1, 8), sel('value', 'Что поставить', [['0', 'Чёрную'], ['1', 'Белую'], ['x', 'Убрать']])],
      desc: 'Фишки вокруг не переворачиваются.' },
    { id: 'play_rev', kind: 'action', title: 'Сходить за игрока', games: ['reversi'],
      params: [SEAT, num('row', 'Ряд (1-8)', 1, 8), num('col', 'Колонка (1-8)', 1, 8)], desc: 'Ход должен быть разрешён правилами.' },
    { id: 'rev_corners', kind: 'persistent', title: 'Углы под запретом', params: [], games: ['reversi'],
      desc: 'В угол нельзя ходить, пока есть другие ходы.' },
    { id: 'rev_swap', kind: 'action', title: 'Поменять цвета всех фишек', params: [], games: ['reversi'],
      desc: 'Чёрные становятся белыми, белые чёрными.' },

    /* ----- шашки ----- */
    { id: 'chk_set', kind: 'action', title: 'Поставить или убрать шашку', games: ['checkers'],
      params: [num('row', 'Ряд (1-8)', 1, 8), num('col', 'Колонка (1-8)', 1, 8),
        sel('value', 'Что поставить', [['w', 'Белая шашка'], ['W', 'Белая дамка'], ['b', 'Чёрная шашка'], ['B', 'Чёрная дамка'], ['x', 'Убрать']])],
      desc: 'Ряды считаются сверху, колонки слева. Ставить можно только на тёмные клетки.' },
    { id: 'chk_kill', kind: 'action', title: 'Убрать случайную шашку', params: [SEAT], games: ['checkers'],
      desc: 'У выбранного игрока исчезает одна случайная шашка.' },
    { id: 'chk_king', kind: 'action', title: 'Сделать случайную шашку дамкой', params: [SEAT], games: ['checkers'],
      desc: 'Одна простая шашка игрока становится дамкой.' },

    /* ----- шахматы ----- */
    { id: 'chess_set', kind: 'action', title: 'Поставить или убрать фигуру', games: ['chess'],
      params: [num('row', 'Ряд (1-8, сверху вниз)', 1, 8), num('col', 'Колонка (1-8, слева направо)', 1, 8),
        sel('value', 'Что поставить', [['Q', 'Белый ферзь'], ['R', 'Белая ладья'], ['B', 'Белый слон'], ['N', 'Белый конь'], ['P', 'Белая пешка'],
          ['q', 'Чёрный ферзь'], ['r', 'Чёрная ладья'], ['b', 'Чёрный слон'], ['n', 'Чёрный конь'], ['p', 'Чёрная пешка'], ['x', 'Убрать']])],
      desc: 'Королей ставить и убирать нельзя. Пешки не ставятся на крайние ряды. Итог партии пересчитывается.' },
    { id: 'chess_kill', kind: 'action', title: 'Убрать случайную фигуру', params: [SEAT], games: ['chess'],
      desc: 'У игрока исчезает одна случайная фигура, кроме короля и пешек.' },
    { id: 'chess_queen', kind: 'action', title: 'Превратить случайную пешку в ферзя', params: [SEAT], games: ['chess'],
      desc: 'Одна пешка игрока становится ферзём.' },
    { id: 'chess_forbid', kind: 'persistent', title: 'Запретить ходить фигурой', games: ['chess'],
      params: [SEAT, sel('piece', 'Фигура', [['P', 'Пешка'], ['N', 'Конь'], ['B', 'Слон'], ['R', 'Ладья'], ['Q', 'Ферзь'], ['K', 'Король']])],
      desc: 'Игрок не может ходить этой фигурой. Если других ходов нет, он не сможет ходить совсем.' },
    { id: 'chess_nocastle', kind: 'persistent', title: 'Запретить рокировку', params: [], games: ['chess'],
      desc: 'Рокировка недоступна обоим игрокам.' },
    { id: 'play_chess', kind: 'action', title: 'Сходить за игрока', games: ['chess'],
      params: [SEAT, num('fr', 'Откуда: ряд (1-8)', 1, 8), num('fc', 'Откуда: колонка (1-8)', 1, 8), num('tr', 'Куда: ряд (1-8)', 1, 8), num('tc', 'Куда: колонка (1-8)', 1, 8)],
      desc: 'Ход должен быть разрешён правилами. Пешка при превращении становится ферзём.' },

    /* ----- морской бой ----- */
    { id: 'bs_reveal', kind: 'persistent', title: 'Показать игроку вражеские корабли', games: ['bs'], params: [SEAT],
      desc: 'Игрок видит расстановку соперника на своём поле выстрелов.' },
    { id: 'bs_shot', kind: 'action', title: 'Выстрел за игрока', games: ['bs'],
      params: [SEAT, num('row', 'Ряд (1-10)', 1, 10), num('col', 'Колонка (1-10)', 1, 10)],
      desc: 'Выстрел засчитывается игроку, а очередь хода не меняется. Работает, когда идёт стрельба.' },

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
    { id: 'dk_limit', kind: 'persistent', title: 'Лимит карт на столе', games: ['durak'], params: [num('n', 'Не больше карт в раунде', 1, 6)],
      desc: 'Атаковать и подкидывать можно, пока на столе меньше выбранного числа карт.' },
    { id: 'dk_swaphands', kind: 'action', title: 'Поменять руки игроков', games: ['durak'], params: [],
      desc: 'Игроки обмениваются всеми картами на руках.' },
    { id: 'dk_shuffle', kind: 'action', title: 'Перемешать колоду', games: ['durak'], params: [],
      desc: 'Порядок карт в колоде меняется, козырная карта внизу остаётся.' },

    /* ----- гомоку ----- */
    { id: 'gm_radius', kind: 'persistent', title: 'Ходить только рядом с камнями', games: ['gomoku'], params: [num('n', 'Не дальше (клеток)', 1, 3)],
      desc: 'Новый камень нужно ставить не дальше выбранного числа клеток от любого камня на поле.' },
    { id: 'gm_wall', kind: 'action', title: 'Поставить камень-преграду', games: ['gomoku'],
      params: [num('row', 'Ряд (1-15)', 1, 15), num('col', 'Колонка (1-15)', 1, 15)], desc: 'Серый камень занимает клетку и не принадлежит никому.' },
    { id: 'gm_set', kind: 'action', title: 'Поставить или убрать камень', games: ['gomoku'],
      params: [num('row', 'Ряд (1-15)', 1, 15), num('col', 'Колонка (1-15)', 1, 15), sel('value', 'Что поставить', [['0', 'Чёрный камень'], ['1', 'Белый камень'], ['x', 'Убрать']])],
      desc: 'Победа пересчитывается по всему полю.' },
    { id: 'play_gm', kind: 'action', title: 'Сходить за игрока', games: ['gomoku'],
      params: [SEAT, num('row', 'Ряд (1-15)', 1, 15), num('col', 'Колонка (1-15)', 1, 15)], desc: 'Камень ставится за выбранного игрока.' },
    { id: 'gm_swap', kind: 'action', title: 'Поменять цвета всех камней', games: ['gomoku'], params: [],
      desc: 'Чёрные становятся белыми, белые чёрными. Преграды остаются.' },

    /* ----- точки и квадраты ----- */
    { id: 'dots_fill', kind: 'action', title: 'Закрасить квадрат за игрока', games: ['dots'],
      params: [SEAT, num('row', 'Ряд (1-5)', 1, 5), num('col', 'Колонка (1-5)', 1, 5)], desc: 'Квадрат переходит к игроку, счёт пересчитывается.' },
    { id: 'dots_edge', kind: 'action', title: 'Провести линию за игрока', games: ['dots'],
      params: [SEAT, sel('type', 'Линия', [['h', 'Горизонтальная'], ['v', 'Вертикальная']]), num('row', 'Ряд (1-6)', 1, 6), num('col', 'Колонка (1-6)', 1, 6)],
      desc: 'У горизонтальной колонки 1-5, у вертикальной ряды 1-5. Остальное игра отклонит.' },

    /* ----- камень, ножницы, бумага ----- */
    { id: 'rps_reveal', kind: 'persistent', title: 'Показать игроку выбор соперника', games: ['rps'], params: [SEAT],
      desc: 'Игрок видит, что выбрал соперник, ещё до своего выбора.' },
    { id: 'rps_pick', kind: 'action', title: 'Сделать выбор за игрока', games: ['rps'],
      params: [SEAT, sel('pick', 'Выбор', [['r', 'Камень'], ['s', 'Ножницы'], ['p', 'Бумага']])], desc: 'Если соперник уже выбрал, раунд сразу разыгрывается.' },
    { id: 'rps_point', kind: 'action', title: 'Добавить очко игроку', games: ['rps'],
      params: [SEAT, num('n', 'Сколько очков', 1, 2)], desc: 'Игра идёт до трёх очков.' },
    { id: 'rps_reverse', kind: 'action', title: 'Перевернуть правила', games: ['rps'], params: [],
      desc: 'Включает или выключает режим, где побеждает проигрывающий выбор: ножницы бьют камень, а камень бьёт бумагу.' },

    /* ----- быки и коровы ----- */
    { id: 'bulls_reveal', kind: 'persistent', title: 'Показать игроку число соперника', games: ['bulls'], params: [SEAT],
      desc: 'Игрок видит загаданное число соперника.' },
    { id: 'bulls_hint', kind: 'action', title: 'Подсказка: открыть одну цифру', games: ['bulls'], params: [SEAT],
      desc: 'Игроку открывается одна цифра числа соперника вместе с её местом.' },
    { id: 'play_bulls', kind: 'action', title: 'Назвать число за игрока', games: ['bulls'],
      params: [SEAT, num('guess', 'Число (0-9999)', 0, 9999)], desc: 'Нужны четыре разные цифры, ведущие нули добавляются.' },

    /* ----- превращение слова ----- */
    { id: 'ladder_reveal', kind: 'persistent', title: 'Показать игроку цепочку соперника', games: ['ladder'], params: [SEAT],
      desc: 'Игрок видит все слова, которые написал соперник.' },
    { id: 'ladder_ban', kind: 'persistent', title: 'Запретить букву', games: ['ladder'],
      params: [SEAT, sel('letter', 'Буква', 'аеиклмнорстьчя'.split('').map((x) => [x, x.toUpperCase()]))],
      desc: 'Игрок не может писать слова с этой буквой. Старые слова цепочки остаются.' },
    { id: 'ladder_hint', kind: 'action', title: 'Подсказка: следующее слово', games: ['ladder'], params: [SEAT],
      desc: 'Игроку показывается слово на кратчайшем пути к цели.' },
    { id: 'ladder_give', kind: 'action', title: 'Продвинуть игрока на шаг', games: ['ladder'], params: [SEAT],
      desc: 'К цепочке игрока добавляется слово с кратчайшего пути, ход при этом не тратится. Не работает за один шаг до цели.' },
    { id: 'ladder_back', kind: 'action', title: 'Отбросить игрока назад', games: ['ladder'],
      params: [SEAT, num('n', 'На сколько слов', 1, 5)], desc: 'Из конца цепочки игрока убираются слова, но начальное остаётся.' },
    { id: 'ladder_new', kind: 'action', title: 'Новая пара слов', games: ['ladder'], params: [],
      desc: 'Выбирается другая пара слов, цепочки обоих игроков начинаются заново.' },

    /* ----- угадай карту ----- */
    { id: 'bus_peek', kind: 'persistent', title: 'Показать игроку следующую карту', games: ['bus'], params: [SEAT],
      desc: 'Игрок видит карту, которую ему предстоит угадать. Колода общая, поэтому карта достанется тому, кто ходит.' },
    { id: 'bus_hint', kind: 'action', title: 'Подсказка: цвет следующей карты', games: ['bus'], params: [SEAT],
      desc: 'Игроку сообщается, красная или чёрная следующая карта. Подсказка исчезнет после его ответа.' },
    { id: 'bus_advance', kind: 'action', title: 'Засчитать этап', games: ['bus'], params: [SEAT],
      desc: 'Игроку открывается следующая карта, и этап засчитывается без вопроса. Работает на этапах 1-3.' },
    { id: 'bus_reset', kind: 'action', title: 'Сбросить серию игрока', games: ['bus'], params: [SEAT],
      desc: 'Игрок возвращается на первый этап, ошибка ему не засчитывается.' },
    { id: 'bus_shuffle', kind: 'action', title: 'Перемешать колоду', games: ['bus'], params: [],
      desc: 'Берётся свежая колода из 52 карт.' },

    /* ----- калах ----- */
    { id: 'kalah_set', kind: 'action', title: 'Задать число камней в ямке', games: ['kalah'],
      params: [SEAT, num('pit', 'Ямка (1-6, слева направо у владельца)', 1, 6), num('n', 'Камней', 0, 30)],
      desc: 'Если после этого у одного из игроков не осталось камней в ямках, партия заканчивается по правилам.' },
    { id: 'kalah_gift', kind: 'action', title: 'Добавить камни в калах', games: ['kalah'], params: [SEAT, num('n', 'Сколько камней', 1, 20)],
      desc: 'Камни сразу попадают в калах игрока.' },
    { id: 'kalah_swap', kind: 'action', title: 'Поменять камни местами', games: ['kalah'], params: [],
      desc: 'Игроки обмениваются содержимым ямок и калахов.' },
    { id: 'kalah_nocapture', kind: 'action', title: 'Включить или выключить захваты', games: ['kalah'], params: [],
      desc: 'Переключает правило: забирать камни из ямки напротив можно или нельзя.' },
    { id: 'play_kalah', kind: 'action', title: 'Сходить за игрока', games: ['kalah'], params: [SEAT, num('pit', 'Ямка (1-6)', 1, 6)],
      desc: 'Игрок делает ход из выбранной ямки, если в ней есть камни.' },

    /* ----- ним ----- */
    { id: 'nim_add', kind: 'action', title: 'Добавить камни в кучу', games: ['nim'], params: [num('heap', 'Куча (1-8)', 1, 8), num('n', 'Сколько камней', 1, 15)],
      desc: 'Куча должна существовать.' },
    { id: 'nim_take', kind: 'action', title: 'Убрать камни из кучи', games: ['nim'], params: [num('heap', 'Куча (1-8)', 1, 8), num('n', 'Сколько камней', 1, 15)],
      desc: 'Если всё закончилось, выигрывает тот, кто ходил последним.' },
    { id: 'nim_heap', kind: 'action', title: 'Добавить новую кучу', games: ['nim'], params: [num('n', 'Камней в куче', 1, 15)],
      desc: 'Всего может быть не больше 8 куч.' },
    { id: 'nim_reset', kind: 'action', title: 'Начать заново: кучи 1, 3, 5, 7', games: ['nim'], params: [], desc: 'Счёт и очередь сохраняются.' },
    { id: 'nim_limit', kind: 'persistent', title: 'Ограничить число камней за ход', games: ['nim'], params: [SEAT, num('max', 'Не больше', 1, 6)],
      desc: 'Игрок может брать за ход не больше указанного числа камней.' },
    { id: 'play_nim', kind: 'action', title: 'Сходить за игрока', games: ['nim'], params: [SEAT, num('heap', 'Куча (1-8)', 1, 8), num('n', 'Сколько взять', 1, 15)],
      desc: 'Ход выполняется по обычным правилам.' },

    /* ----- память ----- */
    { id: 'mem_peek', kind: 'persistent', title: 'Показать игроку все карточки', games: ['memory'], params: [SEAT],
      desc: 'Игрок видит бледные подсказки на всех закрытых карточках.' },
    { id: 'mem_hint', kind: 'action', title: 'Подсказка: подсветить пару', games: ['memory'], params: [SEAT],
      desc: 'Игроку подсвечиваются две карточки одной пары. Подсказка исчезнет после его ближайшей карточки.' },
    { id: 'mem_match', kind: 'action', title: 'Отдать игроку случайную пару', games: ['memory'], params: [SEAT],
      desc: 'Одна пара из ещё не открытых достаётся игроку и приносит ему очко.' },
    { id: 'mem_shuffle', kind: 'action', title: 'Перемешать закрытые карточки', games: ['memory'], params: [],
      desc: 'Закрытые карточки меняются местами, и всё запомненное теряет смысл.' },
    { id: 'mem_hide', kind: 'action', title: 'Закрыть открытые карточки', games: ['memory'], params: [],
      desc: 'Закрывает карточки, которые сейчас лежат лицом вверх (не собранные пары).' },
    { id: 'play_mem', kind: 'action', title: 'Открыть карточку за игрока', games: ['memory'], params: [SEAT, num('card', 'Номер карточки (1-24, слева направо, сверху вниз)', 1, 24)],
      desc: 'Игрок открывает выбранную карточку, если сейчас его ход.' },

    /* ----- мельница ----- */
    { id: 'mills_remove', kind: 'action', title: 'Снять случайную фигуру', games: ['mills'], params: [SEAT],
      desc: 'С поля исчезает одна фигура игрока (по возможности не из мельницы).' },
    { id: 'mills_gift', kind: 'action', title: 'Выдать игроку фигуру', games: ['mills'], params: [SEAT],
      desc: 'Во время расстановки игрок получает лишнюю фигуру. Позже фигура ставится на случайную пустую точку.' },
    { id: 'mills_set', kind: 'action', title: 'Поставить или убрать фигуру', games: ['mills'],
      params: [num('pt', 'Точка (1-24: внешний квадрат 1-8, средний 9-16, внутренний 17-24)', 1, 24), sel('v', 'Что поставить', [['0', 'Светлую'], ['1', 'Тёмную'], ['x', 'Убрать']])],
      desc: 'Точки идут по часовой стрелке от верхнего левого угла каждого квадрата.' },
    { id: 'mills_fly', kind: 'action', title: 'Разрешить прыжки обоим игрокам', games: ['mills'], params: [],
      desc: 'Переключает: фигуры прыгают на любую пустую точку, а не только на соседнюю.' },

    /* ----- виселица ----- */
    { id: 'hang_reveal', kind: 'persistent', title: 'Показать угадывающему слово', games: ['hang'], params: [],
      desc: 'Игрок, который угадывает, видит слово целиком, но ходить ему всё равно нужно.' },
    { id: 'hang_nowords', kind: 'persistent', title: 'Запретить называть слово целиком', games: ['hang'], params: [],
      desc: 'Угадывающий может называть только буквы.' },
    { id: 'hang_letter', kind: 'action', title: 'Подсказка: открыть случайную букву', games: ['hang'], params: [],
      desc: 'В слове открываются все места одной ещё не названной буквы, ошибок это не даёт.' },
    { id: 'hang_life', kind: 'action', title: 'Убрать ошибки угадывающему', games: ['hang'], params: [num('n', 'Сколько ошибок убрать', 1, 7)],
      desc: 'Виселица становится на несколько частей короче.' },
    { id: 'hang_hit', kind: 'action', title: 'Добавить ошибки угадывающему', games: ['hang'], params: [num('n', 'Сколько ошибок добавить', 1, 7)],
      desc: 'Если ошибок станет семь, угадывающего вешают, и партия заканчивается.' },
    { id: 'hang_word', kind: 'action', title: 'Сменить слово на случайное', games: ['hang'], params: [],
      desc: 'Загаданное слово заменяется другим, названные буквы забываются, ошибки остаются.' },
    { id: 'play_hang', kind: 'action', title: 'Назвать букву за угадывающего', games: ['hang'],
      params: [sel('letter', 'Буква', 'абвгдежзийклмнопрстуфхцчшщъыьэюя'.split('').map((x) => [x, x.toUpperCase()]))],
      desc: 'Игрок называет эту букву, если слово уже загадано.' },

    /* ----- тик так бумм ----- */
    { id: 'boom_minlen', kind: 'persistent', title: 'Слова не короче N букв', games: ['boom'], params: [num('n', 'Минимальная длина', 3, 6)],
      desc: 'Короткие слова не принимаются.' },
    { id: 'boom_syl', kind: 'action', title: 'Задать свой слог', games: ['boom'], params: [{ key: 'text', label: 'Слог (2-3 буквы)', type: 'text', max: 3 }],
      desc: 'Бомба получает именно этот слог. Если подходящих слов нет в словаре, слог лучше не задавать.' },
    { id: 'boom_new', kind: 'action', title: 'Сменить слог', games: ['boom'], params: [],
      desc: 'Слог на бомбе заменяется случайным другим.' },
    { id: 'boom_life', kind: 'action', title: 'Выдать жизнь игроку', games: ['boom'], params: [SEAT],
      desc: 'У игрока становится на одну жизнь больше (не больше пяти).' },
    { id: 'boom_hit', kind: 'action', title: 'Взорвать бомбу у игрока', games: ['boom'], params: [SEAT],
      desc: 'Игрок теряет одну жизнь, слог меняется. Если жизней не осталось, игрок проигрывает.' },
    { id: 'play_boom', kind: 'action', title: 'Назвать слово за игрока', games: ['boom'], params: [SEAT, { key: 'text', label: 'Слово', type: 'text', max: 6 }],
      desc: 'Слово засчитывается так, будто его назвал сам игрок, если оно подходит.' },

    /* ----- хекс ----- */
    { id: 'hex_stone', kind: 'action', title: 'Поставить камень игрока', games: ['hex'], params: [SEAT, num('row', 'Ряд (1-9)', 1, 9), num('col', 'Колонка (1-9)', 1, 9)],
      desc: 'Камень ставится на клетку, даже если там уже стоит чужой. Итог пересчитывается.' },
    { id: 'hex_clear', kind: 'action', title: 'Убрать камень с клетки', games: ['hex'], params: [num('row', 'Ряд (1-9)', 1, 9), num('col', 'Колонка (1-9)', 1, 9)],
      desc: 'Клетка становится свободной.' },
    { id: 'hex_swap', kind: 'action', title: 'Поменять цвета камней', games: ['hex'], params: [],
      desc: 'Все красные камни становятся синими и наоборот. Стороны игроков остаются прежними.' },
    { id: 'hex_center', kind: 'persistent', title: 'Запретить центр поля', games: ['hex'], params: [],
      desc: 'Нельзя ставить камни в центральную клетку.' },
    { id: 'play_hex', kind: 'action', title: 'Сходить за игрока', games: ['hex'], params: [SEAT, num('row', 'Ряд (1-9)', 1, 9), num('col', 'Колонка (1-9)', 1, 9)],
      desc: 'Игрок ставит камень на свободную клетку.' },

    /* ----- сим ----- */
    { id: 'sim_paint', kind: 'action', title: 'Провести линию за игрока', games: ['sim'], params: [SEAT, num('a', 'Первая точка (1-6)', 1, 6), num('b', 'Вторая точка (1-6)', 1, 6)],
      desc: 'Линия получает цвет игрока, даже если она уже была проведена. Итог пересчитывается.' },
    { id: 'sim_erase', kind: 'action', title: 'Стереть линию', games: ['sim'], params: [num('a', 'Первая точка (1-6)', 1, 6), num('b', 'Вторая точка (1-6)', 1, 6)],
      desc: 'Линия между точками исчезает.' },
    { id: 'sim_recolor', kind: 'action', title: 'Перекрасить случайную линию', games: ['sim'], params: [],
      desc: 'Одна из проведённых линий меняет цвет на противоположный.' },
    { id: 'sim_win', kind: 'persistent', title: 'Треугольник приносит победу', games: ['sim'], params: [],
      desc: 'Правило наоборот: кто замкнул треугольник, тот выиграл.' },
    { id: 'play_sim', kind: 'action', title: 'Сходить за игрока', games: ['sim'], params: [SEAT, num('a', 'Первая точка (1-6)', 1, 6), num('b', 'Вторая точка (1-6)', 1, 6)],
      desc: 'Игрок проводит свою линию между точками.' },

    /* ----- большие крестики-нолики ----- */
    { id: 'utt_free', kind: 'action', title: 'Разрешить ходить на любом поле', games: ['utt'], params: [],
      desc: 'Принудительное поле для следующего хода снимается.' },
    { id: 'utt_force', kind: 'action', title: 'Отправить на конкретное поле', games: ['utt'], params: [num('board', 'Малое поле (1-9)', 1, 9)],
      desc: 'Следующий ход должен быть на этом поле, если оно ещё открыто.' },
    { id: 'utt_claim', kind: 'action', title: 'Отдать малое поле игроку', games: ['utt'], params: [SEAT, num('board', 'Малое поле (1-9)', 1, 9)],
      desc: 'Малое поле засчитывается игроку. Итог пересчитывается.' },
    { id: 'utt_clear', kind: 'action', title: 'Очистить малое поле', games: ['utt'], params: [num('board', 'Малое поле (1-9)', 1, 9)],
      desc: 'Все клетки малого поля становятся пустыми, и оно снова открыто.' },
    { id: 'play_utt', kind: 'action', title: 'Сходить за игрока', games: ['utt'], params: [SEAT, num('board', 'Малое поле (1-9)', 1, 9), num('cell', 'Клетка (1-9)', 1, 9)],
      desc: 'Ход выполняется по обычным правилам.' },

    /* ----- конь ----- */
    { id: 'knight_block', kind: 'action', title: 'Закрыть клетку', games: ['knight'], params: [num('row', 'Ряд (1-8)', 1, 8), num('col', 'Колонка (1-8)', 1, 8)],
      desc: 'Конь больше не может встать на эту клетку.' },
    { id: 'knight_open', kind: 'action', title: 'Открыть клетку', games: ['knight'], params: [num('row', 'Ряд (1-8)', 1, 8), num('col', 'Колонка (1-8)', 1, 8)],
      desc: 'Закрытая клетка снова доступна.' },
    { id: 'knight_jump', kind: 'action', title: 'Переставить коня', games: ['knight'], params: [num('row', 'Ряд (1-8)', 1, 8), num('col', 'Колонка (1-8)', 1, 8)],
      desc: 'Конь оказывается на клетке, а старая клетка закрывается. Очередь сохраняется.' },
    { id: 'knight_reset', kind: 'action', title: 'Открыть все клетки', games: ['knight'], params: [],
      desc: 'Закрытые клетки становятся свободными, конь остаётся на месте.' },
    { id: 'play_knight', kind: 'action', title: 'Сходить за игрока', games: ['knight'], params: [SEAT, num('row', 'Ряд (1-8)', 1, 8), num('col', 'Колонка (1-8)', 1, 8)],
      desc: 'Конь идёт на выбранную клетку, если так можно.' },

    /* ----- сто ----- */
    { id: 'hundred_set', kind: 'action', title: 'Задать сумму', games: ['hundred'], params: [num('n', 'Новая сумма', 0, 99)],
      desc: 'Текущая сумма заменяется. Если она достигла цели, партия заканчивается.' },
    { id: 'hundred_goal', kind: 'action', title: 'Изменить цель', games: ['hundred'], params: [num('n', 'Новая цель', 10, 999)],
      desc: 'Выигрывает тот, кто доведёт сумму до новой цели.' },
    { id: 'hundred_max', kind: 'action', title: 'Изменить максимальную прибавку', games: ['hundred'], params: [num('n', 'Максимум за ход', 2, 20)],
      desc: 'Максимальное число, которое можно прибавить за один ход.' },
    { id: 'hundred_limit', kind: 'persistent', title: 'Игроку нельзя брать больше N', games: ['hundred'], params: [SEAT, num('max', 'Не больше', 1, 10)],
      desc: 'Ограничение действует только на выбранного игрока.' },
    { id: 'play_hundred', kind: 'action', title: 'Прибавить за игрока', games: ['hundred'], params: [SEAT, num('n', 'Сколько прибавить', 1, 20)],
      desc: 'Прибавка по обычным правилам.' },

    /* ----- свинья ----- */
    { id: 'pig_score', kind: 'action', title: 'Задать очки игрока', games: ['pig'], params: [SEAT, num('pts', 'Очки', 0, 999)],
      desc: 'Счёт игрока заменяется. Если он достиг цели, партия заканчивается.' },
    { id: 'pig_pile', kind: 'action', title: 'Задать копилку хода', games: ['pig'], params: [num('pts', 'Очки в копилке', 0, 999)],
      desc: 'Копилка текущего хода получает это значение.' },
    { id: 'pig_force', kind: 'action', title: 'Следующий бросок: заданное число', games: ['pig'], params: [num('v', 'Выпадет (1-6)', 1, 6)],
      desc: 'Ближайший бросок кубика даст это число.' },
    { id: 'pig_goal', kind: 'action', title: 'Изменить цель', games: ['pig'], params: [num('goal', 'Сколько очков нужно набрать', 10, 999)],
      desc: 'Побеждает тот, кто первым достигнет новой цели.' },
    { id: 'pig_cap', kind: 'persistent', title: 'Ограничить копилку', games: ['pig'], params: [num('max', 'Бросать нельзя, если в копилке уже', 5, 99)],
      desc: 'Если в копилке набралось столько очков, нужно забрать их.' },
    { id: 'play_pig', kind: 'action', title: 'Сходить за игрока', games: ['pig'], params: [SEAT, sel('what', 'Что сделать', [['roll', 'Бросить кубик'], ['hold', 'Забрать очки']])],
      desc: 'Ход выполняется по обычным правилам.' },

    /* ----- кости лжеца ----- */
    { id: 'liar_peek', kind: 'persistent', title: 'Показать игроку кубики соперника', games: ['liars'], params: [SEAT],
      desc: 'Игрок видит кубики соперника, но блефовать всё равно придётся.' },
    { id: 'liar_reroll', kind: 'action', title: 'Перебросить кубики игрока', games: ['liars'], params: [SEAT],
      desc: 'Все кубики игрока бросаются заново.' },
    { id: 'liar_add', kind: 'action', title: 'Добавить кубик игроку', games: ['liars'], params: [SEAT],
      desc: 'У игрока становится на один кубик больше (не больше восьми).' },
    { id: 'liar_remove', kind: 'action', title: 'Убрать кубик у игрока', games: ['liars'], params: [SEAT],
      desc: 'Если кубиков не осталось, игрок проигрывает.' },
    { id: 'liar_clear', kind: 'action', title: 'Сбросить ставку', games: ['liars'], params: [],
      desc: 'Текущая ставка отменяется, и ход остаётся у того, у кого он сейчас.' },
    { id: 'play_liar', kind: 'action', title: 'Назвать ставку за игрока', games: ['liars'], params: [SEAT, num('q', 'Сколько кубиков', 1, 16), num('f', 'Грань (1-6)', 1, 6)],
      desc: 'Ставка по обычным правилам.' },
    { id: 'play_liar_call', kind: 'action', title: 'Сказать «Не верю» за игрока', games: ['liars'], params: [SEAT],
      desc: 'Кубики открываются, как обычно.' },

    /* ----- слово из пяти ----- */
    { id: 'wd_hint', kind: 'action', title: 'Подсказка: открыть букву', games: ['wordle'], params: [SEAT],
      desc: 'Игрок узнаёт одну букву загаданного слова и её место.' },
    { id: 'wd_extra', kind: 'action', title: 'Дать ещё одну попытку', games: ['wordle'], params: [SEAT],
      desc: 'У игрока на одну попытку больше. Если партия уже закончилась из-за попыток, она продолжится.' },
    { id: 'wd_new', kind: 'action', title: 'Загадать новое слово', games: ['wordle'], params: [],
      desc: 'Слово заменяется, попытки и подсказки обнуляются.' },
    { id: 'wd_peek', kind: 'persistent', title: 'Показать игроку слово', games: ['wordle'], params: [SEAT],
      desc: 'Игрок видит загаданное слово, но ход делать всё равно нужно.' },
    { id: 'play_wd', kind: 'action', title: 'Назвать слово за игрока', games: ['wordle'], params: [SEAT, { key: 'text', label: 'Слово из пяти букв', type: 'text', max: 5 }],
      desc: 'Слово принимается по обычным правилам: оно должно быть в словаре.' },

    /* ----- лиса и гончие ----- */
    { id: 'fox_back', kind: 'persistent', title: 'Гончие ходят и назад', games: ['fox'], params: [],
      desc: 'Гончие могут ходить по диагонали во все четыре стороны.' },
    { id: 'fox_remove', kind: 'action', title: 'Убрать одну гончую', games: ['fox'], params: [],
      desc: 'С поля исчезает случайная гончая.' },
    { id: 'fox_add', kind: 'action', title: 'Добавить гончую', games: ['fox'], params: [],
      desc: 'Новая гончая появляется на случайной свободной тёмной клетке верхних рядов (не больше шести).' },
    { id: 'fox_jump', kind: 'action', title: 'Переставить лису', games: ['fox'], params: [num('row', 'Ряд (1-8, сверху)', 1, 8), num('col', 'Колонка (1-8)', 1, 8)],
      desc: 'Лиса оказывается на тёмной свободной клетке. Итог пересчитывается.' },
    { id: 'play_fox', kind: 'action', title: 'Сходить за игрока', games: ['fox'], params: [SEAT, num('row', 'Куда: ряд (1-8)', 1, 8), num('col', 'Куда: колонка (1-8)', 1, 8), num('hound', 'Номер гончей (1-6, для гончих)', 1, 6)],
      desc: 'Лиса идёт на клетку; для гончих указывается и номер гончей (в порядке слева направо на старте).' },

    /* ----- домино ----- */
    { id: 'dom_peek', kind: 'persistent', title: 'Показать игроку кости соперника', games: ['domino'], params: [SEAT],
      desc: 'Игрок видит все кости соперника.' },
    { id: 'dom_deal', kind: 'action', title: 'Выдать кости из базара', games: ['domino'],
      params: [SEAT, num('n', 'Сколько костей', 1, 6)], desc: 'Кости берутся из базара.' },
    { id: 'dom_discard', kind: 'action', title: 'Забрать случайные кости', games: ['domino'],
      params: [SEAT, num('n', 'Сколько костей', 1, 6)], desc: 'Кости выходят из игры. Если рука опустела, игрок побеждает.' },
    { id: 'dom_swaphands', kind: 'action', title: 'Поменять руки игроков', games: ['domino'], params: [],
      desc: 'Игроки обмениваются всеми костями.' },

    /* ----- очко ----- */
    { id: 'bj_peek', kind: 'persistent', title: 'Показать игроку карты соперника', games: ['bj21'], params: [SEAT],
      desc: 'Игрок видит карты соперника.' },
    { id: 'bj_deal', kind: 'action', title: 'Выдать карты из колоды', games: ['bj21'],
      params: [SEAT, num('n', 'Сколько карт', 1, 3)], desc: 'При переборе игрок проигрывает сразу.' },
    { id: 'bj_discard', kind: 'action', title: 'Забрать последнюю карту', games: ['bj21'], params: [SEAT],
      desc: 'У игрока исчезает последняя взятая карта. Одну карту оставить нужно.' },
    { id: 'bj_goal', kind: 'action', title: 'Сменить цель игры', games: ['bj21'], params: [num('n', 'Новая цель (15-30)', 15, 30)],
      desc: 'Вместо 21 нужно набрать выбранное число. Перебор пересчитывается сразу.' },
  ];

  // Список вариантов у параметра может зависеть от игры (штрафы учителя).
  const resolve = (d, gameId) => Object.assign({}, d, {
    params: d.params.map((p) => (typeof p.options === 'function' ? Object.assign({}, p, { options: p.options(gameId) }) : p)),
  });
  M.catalog = (gameId) => ALL.filter((d) => !d.games || d.games.includes(gameId)).map((d) => resolve(d, gameId));
  M.def = (id) => ALL.find((d) => d.id === id) || null;

  const seatLabels = (gameId) => (G[gameId] && G[gameId].seatLabels) || ['Игрок 1', 'Игрок 2'];
  M.seatName = (gameId, seat) => seatLabels(gameId)[seat] || 'Игрок';

  /* Проверяет и приводит параметры к нужным типам. Возвращает {params} или {error}. */
  M.normalize = (gameId, id, raw) => {
    const def0 = M.def(id);
    if (!def0) return { error: 'Неизвестный модификатор' };
    if (def0.games && !def0.games.includes(gameId)) return { error: 'Не подходит к этой игре' };
    const def = resolve(def0, gameId);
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
      } else if (p.type === 'text') {
        const t = String(v === undefined ? '' : v).replace(/\s+/g, ' ').trim().slice(0, p.max);
        if (!t) return { error: 'Введите текст' };
        out[p.key] = t;
      } else {
        const s = String(v);
        if (!p.options.some((o) => o[0] === s)) return { error: `${p.label}: выберите значение` };
        out[p.key] = s;
      }
    }
    return { params: out, def };
  };

  const hasOver = (s) => s.over;
  M.inSetup = (gameId, s) => (gameId === 'bs' || gameId === 'bulls' || gameId === 'hang') && s.phase !== 'play';
  M.simul = (gameId) => gameId === 'rps';
  /* Кто должен сходить: у «Камня, ножниц, бумаги» оба сразу. */
  M.autoSeats = (gameId, s) => {
    if (gameId === 'rps') return [0, 1].filter((p) => s.picks[p] === null);
    if (gameId === 'bulls' && s.phase === 'setup') return [0, 1].filter((p) => s.secrets[p] === null);
    if (gameId === 'hang' && s.phase === 'setup') return [s.setter];
    return [s.turn];
  };

  /* ----- компьютер-соперник для игры в одиночку ----- */
  M.aiSeats = (gameId, s) => {
    if (s.over) return [];
    if (gameId === 'bs' && s.phase === 'setup') return [0, 1].filter((p) => !s.ready[p]);
    return M.autoSeats(gameId, s);
  };
  M.aiMove = (gameId, s, seat) => {
    const pick = (a) => a[Math.floor(Math.random() * a.length)];
    if (gameId === 'bs' && s.phase === 'setup') return s.ready[seat] ? null : { ready: true };
    if (gameId === 'boom') {
      if (seat !== s.turn) return null;
      const w = G.boom.words(s.syl, s.used, s.minlen);
      return w.length && Math.random() < 0.8 ? { word: pick(w) } : { pass: true };
    }
    if (gameId === 'memory') {
      if (seat !== s.turn) return null;
      const free = [];
      for (let i = 0; i < s.cards.length; i++) if (s.matched[i] === null) free.push(i);
      if (s.open.length === 1) {
        const first = s.open[0], mate = free.find((i) => i !== first && s.cards[i] === s.cards[first]);
        if (mate !== undefined && Math.random() < 0.5) return { i: mate };
        const rest = free.filter((i) => i !== first);
        return rest.length ? { i: pick(rest) } : null;
      }
      if (Math.random() < 0.4) {
        const pair = free.find((i) => free.some((j) => j !== i && s.cards[j] === s.cards[i]));
        if (pair !== undefined) return { i: pair };
      }
      return free.length ? { i: pick(free) } : null;
    }
    return M.autoMove(gameId, s, seat);
  };
  const inPlay = (gameId, s) => !s.over && !M.inSetup(gameId, s);

  /* Вызывается перед ходом игрока. Возвращает текст ошибки или null. */
  M.guard = (gameId, s, p, m, mods) => {
    for (const mod of mods) {
      if (mod.id === 'pause') return 'Игра на паузе';
      if (mod.id === 'boom_minlen' && gameId === 'boom' && m && m.word !== undefined && bmLen(m.word) < mod.params.n) return 'Нужно слово не короче ' + mod.params.n + ' букв';
      if (mod.id === 'freeze' && mod.params.seat === p) return 'Администратор запретил вам ходить';
      if (mod.id === 'c4_block' && gameId === 'c4' && m && m.c === mod.params.col - 1) return 'Этот столбец заблокирован';
      if (mod.id === 'rev_corners' && gameId === 'reversi' && m && (m.r === 0 || m.r === 7) && (m.c === 0 || m.c === 7)) {
        const other = G.reversi.legal(s.board, p).some(([r, c]) => !((r === 0 || r === 7) && (c === 0 || c === 7)));
        if (other) return 'Углы под запретом: выберите другой ход';
      }
      if (mod.id === 'ladder_ban' && gameId === 'ladder' && mod.params.seat === p && m && typeof m.word === 'string' && G.ladder.wnorm(m.word).includes(mod.params.letter)) return 'Администратор запретил букву «' + mod.params.letter.toUpperCase() + '»';
      if (mod.id === 'chess_nocastle' && gameId === 'chess' && m && Array.isArray(m.from) && Array.isArray(m.to)) {
        const x = s.board[m.from[0]] && s.board[m.from[0]][m.from[1]];
        if (x && x.toUpperCase() === 'K' && Math.abs(m.to[1] - m.from[1]) === 2) return 'Рокировка запрещена администратором';
      }
      if (mod.id === 'chess_forbid' && gameId === 'chess' && mod.params.seat === p && m && Array.isArray(m.from)) {
        const x = s.board[m.from[0]] && s.board[m.from[0]][m.from[1]];
        if (x && x.toUpperCase() === mod.params.piece) return 'Администратор запретил вам ходить этой фигурой';
      }
      if (mod.id === 'nim_limit' && gameId === 'nim' && mod.params.seat === p && m && Number.isInteger(m.n) && m.n > mod.params.max) return 'Администратор разрешил брать не больше ' + mod.params.max;
      if (mod.id === 'pig_cap' && gameId === 'pig' && m && m.roll && s.pile >= mod.params.max) return 'Копилка полна, нужно забрать очки';
      if (mod.id === 'hex_center' && gameId === 'hex' && m && m.r === 4 && m.c === 4) return 'Центр поля закрыт администратором';
      if (mod.id === 'hundred_limit' && gameId === 'hundred' && mod.params.seat === p && m && Number.isInteger(m.n) && m.n > mod.params.max) return 'Администратор разрешил вам прибавлять не больше ' + mod.params.max;
      if (mod.id === 'hang_nowords' && gameId === 'hang' && m && m.word !== undefined && s.phase === 'play') return 'Администратор разрешил называть только буквы';
      if (mod.id === 'dk_limit' && gameId === 'durak' && m && m.attack && s.table.length >= mod.params.n) return 'Лимит карт на столе: ' + mod.params.n;
      if (mod.id === 'gm_radius' && gameId === 'gomoku' && m && Number.isInteger(m.r) && Number.isInteger(m.c)) {
        let any = false, close = false;
        for (let y = 0; y < 15; y++) for (let x = 0; x < 15; x++) {
          if (s.board[y][x] === null) continue;
          any = true;
          if (Math.abs(y - m.r) <= mod.params.n && Math.abs(x - m.c) <= mod.params.n) close = true;
        }
        if (any && !close) return 'Ставить можно не дальше ' + mod.params.n + ' от других камней';
      }
    }
    return null;
  };

  /* Вызывается после успешного хода игрока p: мизер, пропуск хода и дополнительные ходы. */
  M.after = (gameId, s, p, mods) => {
    mods = mods || [];
    if (s.over && s.winner !== null && s.winner !== -1 && mods.some((m) => m.id === 'misere' || (m.id === 'sim_win' && gameId === 'sim'))) s.winner = 1 - s.winner;
    if (s.over) return;
    if (M.inSetup(gameId, s)) return;
    const g = G[gameId];
    const canMove = (q) => !g.legal || g.legal(g.stateLegal ? s : s.board, q).length > 0;
    if (s._skip && s.turn !== p && s._skip[s.turn] && canMove(p)) { s._skip[s.turn] = false; s.turn = p; }
    const ex = s._extra;
    if (ex && ex[p] && s.turn !== p && canMove(p)) { ex[p]--; s.turn = p; }
  };

  /* Штраф за то, что игрок не успел спрятать карты. Возвращает подпись для объявления или ''. */
  M.penalty = (gameId, s, seat, kind) => {
    if (kind === 'cards') {
      const spec = { durak: ['dk_deal', 2, 'из колоды'], domino: ['dom_deal', 2, 'из базара'], bj21: ['bj_deal', 1, 'из колоды'] }[gameId];
      if (!spec) return '';
      const size = () => (gameId === 'durak' || gameId === 'domino' || gameId === 'bj21' ? s.hands[seat].length : 0);
      const before = size();
      M.run(gameId, s, spec[0], { seat, n: spec[1] });
      const got = size() - before;
      return got ? 'берёт ' + got + ' ' + spec[2] : 'колода пуста, штраф не применён';
    }
    if (kind === 'skip') {
      if (s.over || M.inSetup(gameId, s) || gameId === 'durak' || gameId === 'rps' || gameId === 'domino' || gameId === 'bj21') return '';
      if (s.turn === seat) s.turn = 1 - seat;
      else { s._skip = s._skip || [false, false]; s._skip[seat] = true; }
      return 'теряет ход';
    }
    if (kind === 'point' && gameId === 'rps' && !s.over) {
      s.score[1 - seat]++;
      if (s.score[1 - seat] >= s.to) { s.over = true; s.winner = 1 - seat; }
      return 'соперник получает очко';
    }
    return '';
  };

  /* Ход за игрока, у которого вышло время: простая стратегия, не всегда лучшая. */
  const bmLen = (w) => String(w || '').trim().length;
  M.autoMove = (gameId, s, seat) => {
    if (s.over) return null;
    if (gameId === 'boom') return (seat === undefined ? s.turn : seat) === s.turn ? { pass: true } : null;
    const g = G[gameId], p = seat === undefined ? s.turn : seat;
    const pick = (a) => a[Math.floor(Math.random() * a.length)];
    if (gameId === 'pig') {
      if (s.pile >= 20 || (s.pile && s.score[p] + s.pile >= s.goal)) return { hold: true };
      return { roll: true };
    }
    if (gameId === 'liars') {
      if (p !== s.turn) return null;
      const mine = s.dice[p], opp = s.dice[1 - p].length, total = mine.length + opp;
      const own = (f) => mine.filter((x) => x === f).length;
      const exp = (f) => own(f) + opp / 6;
      if (s.bid && s.bid.q > exp(s.bid.f) + 1.2 + Math.random() * 0.8) return { call: true };
      const raises = [];
      for (let q = 1; q <= total; q++) for (let f = 1; f <= 6; f++) if (g.higher(s.bid, q, f)) raises.push([q, f, exp(f) - q + Math.random() * 1.3]);
      if (!raises.length) return s.bid ? { call: true } : null;
      raises.sort((x, y) => y[2] - x[2]);
      const best = raises.filter((x) => x[2] >= -0.6).sort((x, y) => (x[0] - y[0]) || (x[1] - y[1]))[0];
      if (!best) return s.bid ? { call: true } : { q: raises[0][0], f: raises[0][1] };
      return { q: best[0], f: best[1] };
    }
    if (gameId === 'wordle') {
      if (p !== s.turn) return null;
      const hist = s.guesses[p];
      const ok = (w) => hist.every((h) => g.feedback(w, h.w).join('') === h.fb.join('') && w !== h.w);
      const pool = hist.length < 1 ? g.answers : Array.from(G.ladder.wset(5));
      let cand = pool.filter(ok);
      if (!cand.length) cand = Array.from(G.ladder.wset(5)).filter(ok);
      if (!cand.length) cand = g.answers.filter((w) => !hist.some((h) => h.w === w));
      const common = cand.filter((w) => g.answers.includes(w));
      return { word: pick(common.length && Math.random() < 0.8 ? common : cand) };
    }
    if (gameId === 'fox') {
      const mv = g.moves(s, p);
      if (!mv.length) return null;
      if (p === 0) {
        const sc = mv.map((x) => { const t = { fox: x.to, hounds: s.hounds, back: s.back }; return [-x.to[0] * 2 + g.moves(t, 0).length + Math.random(), x]; }).sort((a, b) => b[0] - a[0]);
        return { to: sc[0][1].to };
      }
      const sc = mv.map((x) => {
        const hs = s.hounds.map((h, i) => (i === x.i ? x.to : h));
        const t = { fox: s.fox, hounds: hs, back: s.back };
        return [-g.moves(t, 0).length * 3 + (x.to[0] - Math.min(...s.hounds.map((h) => h[0]))) * 0.5 - Math.abs(x.to[1] - 3.5) * 0.1 + Math.random() * 0.4, x];
      }).sort((a, b) => b[0] - a[0]);
      return { from: sc[0][1].from, to: sc[0][1].to };
    }
    if (gameId === 'hex') {
      const N = g.N, b = s.board, cells = [];
      const nb = (r, c, who) => [[-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0]].filter(([dr, dc]) => b[r + dr] && b[r + dr][c + dc] === who).length;
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (b[r][c] === null) {
        const mid = 8 - Math.abs(r - 4) - Math.abs(c - 4);
        cells.push([mid + nb(r, c, p) * 3 + nb(r, c, 1 - p) * 2 + Math.random() * 5, r, c]);
      }
      if (!cells.length) return null;
      cells.sort((x, y) => y[0] - x[0]);
      return { r: cells[0][1], c: cells[0][2] };
    }
    if (gameId === 'sim') {
      const free = []; s.edges.forEach((x, i) => { if (x === null) free.push(i); });
      if (!free.length) return null;
      const safe = free.filter((i) => { const t = s.edges.slice(); t[i] = p; return !g.tri(t, p); });
      return { e: pick(safe.length ? safe : free) };
    }
    if (gameId === 'utt') {
      const mv = [];
      for (let b = 0; b < 9; b++) {
        if (!g.open(s, b) || (s.next !== -1 && g.open(s, s.next) && s.next !== b)) continue;
        for (let i = 0; i < 9; i++) if (s.cells[b][i] === null) mv.push({ b, i });
      }
      if (!mv.length) return null;
      const score = (x) => {
        const c = s.cells[x.b].slice();
        let sc = Math.random();
        c[x.i] = p; if (g.winOf(c) === p) sc += 10;
        c[x.i] = 1 - p; if (g.winOf(c) === 1 - p) sc += 6;
        if (x.i === 4) sc += 1;
        if (!g.open(s, x.i) || s.cells[x.i].every((y) => y !== null)) sc -= 2;
        return sc;
      };
      mv.sort((x, y) => score(y) - score(x));
      return mv[0];
    }
    if (gameId === 'knight') {
      const mv = g.moves(s);
      if (!mv.length) return null;
      const after = (r, c) => { const t = { pos: [r, c], used: s.used.map((row) => row.slice()) }; t.used[s.pos[0]][s.pos[1]] = p; t.used[r][c] = -1; return g.moves(t).length; };
      const sc = mv.map(([r, c]) => [after(r, c) + Math.random() * 0.5, r, c]).sort((x, y) => x[0] - y[0]);
      return { r: sc[0][1], c: sc[0][2] };
    }
    if (gameId === 'hundred') {
      let n = (s.goal - s.total) % (s.max + 1);
      if (n === 0) n = 1 + Math.floor(Math.random() * Math.min(s.max, s.goal - s.total));
      return { n: Math.min(n, s.goal - s.total) };
    }
    if (gameId === 'ttt') { const e = []; s.board.forEach((x, i) => { if (x === null) e.push({ i }); }); return e.length ? pick(e) : null; }
    if (gameId === 'c4') { const e = []; for (let c = 0; c < 7; c++) if (s.board[0][c] === null) e.push({ c }); return e.length ? pick(e) : null; }
    if (gameId === 'reversi') { const l = g.legal(s.board, p); if (!l.length) return null; const [r, c] = pick(l); return { r, c }; }
    if (gameId === 'chess') {
      const l = g.legal(s, p);
      if (!l.length) return null;
      const val = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 100 };
      const score = (x) => { const t = s.board[x.to[0]][x.to[1]]; return (t ? val[t.toUpperCase()] : 0) + (x.promo === 'Q' ? 8 : 0); };
      const top = Math.max(...l.map(score));
      const best = l.filter((x) => score(x) === top && (!x.promo || x.promo === 'Q'));
      const mv = pick(best.length ? best : l);
      return { from: mv.from, to: mv.to, promo: mv.promo };
    }
    if (gameId === 'checkers') { const l = g.legal(s.board, p); return l.length ? { path: pick(l).path } : null; }
    if (gameId === 'bs') {
      if (s.phase !== 'play') return null;
      const e = [];
      for (let r = 0; r < 10; r++) for (let c = 0; c < 10; c++) if (s.shots[p][r][c] === 0) e.push({ fire: [r, c] });
      return e.length ? pick(e) : null;
    }
    if (gameId === 'gomoku') {
      const near = (r, c) => {
        for (let y = Math.max(0, r - 2); y <= Math.min(14, r + 2); y++) for (let x = Math.max(0, c - 2); x <= Math.min(14, c + 2); x++) if (s.board[y][x] !== null) return true;
        return false;
      };
      const cells = []; let any = false;
      for (let r = 0; r < 15; r++) for (let c = 0; c < 15; c++) {
        if (s.board[r][c] !== null) any = true; else if (near(r, c)) cells.push({ r, c });
      }
      if (!any) return { r: 7, c: 7 };
      return cells.length ? pick(cells) : null;
    }
    if (gameId === 'dots') {
      const sides = (r, c) => [s.h[r][c], s.h[r + 1][c], s.v[r][c], s.v[r][c + 1]].filter((x) => x !== null).length;
      const edges = [];
      for (let r = 0; r <= 5; r++) for (let c = 0; c < 5; c++) if (s.h[r][c] === null) edges.push({ t: 'h', r, c });
      for (let r = 0; r < 5; r++) for (let c = 0; c <= 5; c++) if (s.v[r][c] === null) edges.push({ t: 'v', r, c });
      if (!edges.length) return null;
      const adj = (e) => (e.t === 'h' ? [[e.r - 1, e.c], [e.r, e.c]] : [[e.r, e.c - 1], [e.r, e.c]]).filter(([r, c]) => r >= 0 && r < 5 && c >= 0 && c < 5);
      const gain = edges.filter((e) => adj(e).some(([r, c]) => sides(r, c) === 3));
      if (gain.length) return pick(gain);
      const safe = edges.filter((e) => !adj(e).some(([r, c]) => sides(r, c) === 2));
      return pick(safe.length ? safe : edges);
    }
    if (gameId === 'hang') {
      if (s.phase === 'setup') return p === s.setter ? { random: true } : null;
      if (p === s.setter) return null;
      const mask = g.mask(s), len = mask.length;
      const cand = Array.from(G.ladder.wset(len)).filter((w) => w.split('').every((c, i) => (mask[i] ? mask[i] === c : !s.guessed.includes(c))));
      const cnt = {};
      cand.forEach((w) => new Set(w.split('')).forEach((c) => { if (!s.guessed.includes(c)) cnt[c] = (cnt[c] || 0) + 1; }));
      let best = Object.keys(cnt).sort((x, y) => cnt[y] - cnt[x])[0];
      if (!best) best = g.letters.split('').filter((c) => !s.guessed.includes(c))[0];
      return best ? { letter: best } : null;
    }
    if (gameId === 'kalah') {
      const opts = [0, 1, 2, 3, 4, 5].filter((i) => s.pits[p * 7 + i] > 0);
      if (!opts.length) return null;
      const extra = opts.filter((i) => ((i + s.pits[p * 7 + i]) % 13) === 6);
      return { i: pick(extra.length ? extra : opts) };
    }
    if (gameId === 'nim') {
      const hs = s.heaps.map((x, i) => [x, i]).filter((a) => a[0] > 0);
      if (!hs.length) return null;
      const x = s.heaps.reduce((a, b) => a ^ b, 0);
      if (x) for (const [n, h] of hs) if ((n ^ x) < n) return { h, n: n - (n ^ x) };
      const [n, h] = pick(hs);
      return { h, n: 1 + Math.floor(Math.random() * n) };
    }
    if (gameId === 'memory') {
      const free = []; for (let i = 0; i < s.cards.length; i++) if (s.matched[i] === null && !(s.open.length === 1 && s.open[0] === i)) free.push(i);
      return free.length ? { i: pick(free) } : null;
    }
    if (gameId === 'mills') {
      const mv = g.moves(s, p);
      if (!mv.length) return null;
      const good = mv.filter((x) => { if (x.rem !== undefined) return true; const t = JSON.parse(JSON.stringify(s)); t.turn = p; g.move(t, p, x); return t.rem && !t.over; });
      return pick(good.length ? good : mv);
    }
    if (gameId === 'bus') {
      const run = s.runs[p], st = run.length;
      if (st === 0) return { a: Math.random() < 0.5 ? 'red' : 'black' };
      if (st === 1) return { a: run[0].r < 8 ? 'high' : 'low' };
      if (st === 2) return { a: Math.abs(run[0].r - run[1].r) >= 6 ? 'in' : 'out' };
      return { a: ['S', 'H', 'D', 'C'][Math.floor(Math.random() * 4)] };
    }
    if (gameId === 'ladder') {
      const w = g.hint(s, p);
      if (w) return { word: w };
      return s.chains[p].length > 1 ? { back: true } : null;
    }
    if (gameId === 'rps') return s.picks[p] === null ? { pick: pick(['r', 's', 'p']) } : null;
    if (gameId === 'bulls') {
      if (s.phase === 'setup') return s.secrets[p] === null ? { random: true } : null;
      const all = [];
      for (let n = 0; n < 10000; n++) { const x = String(n).padStart(4, '0'); if (g.valid(x)) all.push(x); }
      const ok = all.filter((x) => s.guesses[p].every((h) => { const r = g.score(x, h.g); return r.b === h.b && r.c === h.c; }));
      return { guess: pick(ok.length ? ok : all) };
    }
    if (gameId === 'domino') {
      const hand = s.hands[p], ends = g.ends(s), idx = g.playable(hand, ends);
      if (idx.length) {
        idx.sort((a, b) => (hand[b][0] + hand[b][1]) - (hand[a][0] + hand[a][1]));
        const i = idx[0], tl = hand[i];
        return { place: { i, side: !ends || tl[0] === ends[1] || tl[1] === ends[1] ? 'R' : 'L' } };
      }
      return s.stock.length ? { draw: true } : { pass: true };
    }
    if (gameId === 'bj21') {
      return g.total(s.hands[p], s.goal) < 17 && s.deck.length ? { hit: true } : { stand: true };
    }
    // дурак
    const def = 1 - s.attacker;
    const order = (a, b) => ((a.s === s.trump) - (b.s === s.trump)) || (a.r - b.r);
    if (s.phase === 'defend' && p === def) {
      const t = s.table.findIndex((x) => !x.d);
      if (t < 0) return null;
      const opts = s.hands[p].filter((c) => g.beats(c, s.table[t].a, s.trump)).sort(order);
      return opts.length ? { beat: { card: opts[0], t } } : { take: true };
    }
    if (p === s.attacker && (s.phase === 'attack' || s.phase === 'throw')) {
      const can = s.hands[p].filter((c) => g.canAdd(s.table, s.hands[def].length, c)).sort(order);
      if (can.length) return { attack: can[0] };
      return s.table.length ? { pass: true } : null;
    }
    return null;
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
    else if (gameId === 'chess') { v.board = nulls(8, 8); v.last = null; v.check = false; v.ep = null; }
    else if (gameId === 'bs') { v.mine = zeros(10); v.incoming = zeros(10); v.myShots = zeros(10); v.last = null; v.oppFleet = null; }
    else if (gameId === 'gomoku') { v.board = nulls(15, 15); v.line = null; v.last = null; }
    else if (gameId === 'dots') { v.h = nulls(6, 5); v.v = nulls(5, 6); v.boxes = nulls(5, 5); v.last = null; }
    else if (gameId === 'rps') { v.history = []; v.mine = null; v.oppPicked = false; v.score = [0, 0]; }
    else if (gameId === 'bulls') { v.mySecret = null; v.myGuesses = []; v.oppGuesses = []; v.hints = []; }
    else if (gameId === 'hang') { v.mask = v.mask && v.mask.map(() => null); v.guessed = []; v.wrong = 0; v.word = null; }
    else if (gameId === 'kalah') { v.pits = Array(14).fill(0); v.last = null; }
    else if (gameId === 'nim') { v.heaps = v.heaps.map(() => 0); v.last = null; }
    else if (gameId === 'memory') { v.cards = v.cards.map(() => null); v.matched = v.matched.map(() => null); v.open = []; v.hint = null; v.all = null; }
    else if (gameId === 'mills') { v.board = Array(24).fill(null); v.last = null; }
    else if (gameId === 'bus') { v.run = []; v.oppRun = []; v.last = null; v.oppLast = null; v.hint = null; }
    else if (gameId === 'ladder') { v.myChain = []; v.oppLen = 0; v.oppChain = null; v.start = '???'; v.target = '???'; v.hint = null; }
    else if (gameId === 'domino') { v.hand = v.hand.map(() => [-1, -1]); v.chain = []; v.oppHand = null; }
    else if (gameId === 'bj21') { v.hand = v.hand.map(() => ({ r: 0, s: '?' })); v.total = null; v.oppHand = null; }
    else if (gameId === 'durak') {
      v.hand = v.hand.map((c, i) => ({ r: 0, s: '?', i }));
      v.table = v.table.map((t) => ({ a: BACK(), d: t.d ? BACK() : null }));
      v.oppHand = null;
    }
    else if (gameId === 'hex') { v.board = nulls(9, 9); v.last = null; v.line = null; }
    else if (gameId === 'sim') { v.edges = Array(15).fill(null); v.last = null; v.tri = null; }
    else if (gameId === 'utt') { v.cells = Array.from({ length: 9 }, () => Array(9).fill(null)); v.big = Array(9).fill(null); v.last = null; }
    else if (gameId === 'knight') { v.used = nulls(8, 8); v.moves = []; }
    else if (gameId === 'hundred') { v.total = 0; v.last = null; }
    else if (gameId === 'pig') { v.score = [0, 0]; v.pile = 0; v.die = null; }
    else if (gameId === 'liars') { v.myDice = v.myDice.map(() => 0); v.bid = null; v.last = null; }
    else if (gameId === 'wordle') { v.mine = []; v.opp = []; v.hints = []; }
    else if (gameId === 'fox') { v.fox = [-9, -9]; v.hounds = []; v.moves = []; v.last = null; }
    v.blind = true;
  }

  /* Подпись активных модификаторов для баннера у игроков. */
  M.note = (gameId, mod) => {
    const def0 = M.def(mod.id);
    if (!def0) return '';
    const def = resolve(def0, gameId);
    const parts = [];
    for (const p of def.params) {
      const val = mod.params[p.key];
      if (p.type === 'seat') parts.push(M.seatName(gameId, val));
      else if (p.type === 'num') parts.push(String(val));
      else if (p.type === 'text') parts.push('«' + val + '»');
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
    if (gameId === 'memory') v.hint = s.hints[p];
    if (god) {
      if (gameId === 'bs') v.oppFleet = fleetGrid(s.fleets[1 - p]);
      if (gameId === 'durak') v.oppHand = s.hands[1 - p].map((c) => ({ r: c.r, s: c.s }));
      if (gameId === 'bj21') v.oppHand = s.hands[1 - p].map((c) => ({ r: c.r, s: c.s }));
      if (gameId === 'domino') v.oppHand = s.hands[1 - p].map((x) => x.slice());
      if (gameId === 'bulls') v.oppSecret = s.secrets[1 - p];
      if (gameId === 'rps') v.oppPick = s.picks[1 - p];
      if (gameId === 'ladder') v.oppChain = s.chains[1 - p].slice();
      if (gameId === 'memory') v.all = s.cards.slice();
      if (gameId === 'hang') v.word = s.word;
    }
    // Игрок сам спрятал карты от учителя: скрываем на стороне хозяина, как и при blind.
    if (opts && opts.hide && opts.hide[p] && !god) { blind(gameId, v); v.selfHidden = true; }
    for (const mod of mods) {
      const seat = mod.params.seat;
      if (mod.id === 'blind' && seat === p && !god) blind(gameId, v);
      else if (mod.id === 'bs_reveal' && gameId === 'bs' && seat === p) v.oppFleet = fleetGrid(s.fleets[1 - p]);
      else if (mod.id === 'dk_peek' && gameId === 'durak' && seat === p) v.oppHand = s.hands[1 - p].map((c) => ({ r: c.r, s: c.s }));
      else if (mod.id === 'dk_hidetrump' && gameId === 'durak' && !god) { v.trump = '?'; v.trumpCard = null; }
      else if (mod.id === 'bj_peek' && gameId === 'bj21' && seat === p) v.oppHand = s.hands[1 - p].map((c) => ({ r: c.r, s: c.s }));
      else if (mod.id === 'dom_peek' && gameId === 'domino' && seat === p) v.oppHand = s.hands[1 - p].map((x) => x.slice());
      else if (mod.id === 'bulls_reveal' && gameId === 'bulls' && seat === p) v.oppSecret = s.secrets[1 - p];
      else if (mod.id === 'bus_peek' && gameId === 'bus' && seat === p) v.next = s.deck.length ? { r: s.deck[s.deck.length - 1].r, s: s.deck[s.deck.length - 1].s } : null;
      else if (mod.id === 'hang_reveal' && gameId === 'hang' && p !== s.setter) v.word = s.word;
      else if (mod.id === 'liar_peek' && gameId === 'liars' && seat === p) v.oppDice = s.dice[1 - p].slice();
      else if (mod.id === 'wd_peek' && gameId === 'wordle' && seat === p) v.word = s.word;
      else if (mod.id === 'mem_peek' && gameId === 'memory' && seat === p) v.all = s.cards.slice();
      else if (mod.id === 'ladder_reveal' && gameId === 'ladder' && seat === p) v.oppChain = s.chains[1 - p].slice();
      else if (mod.id === 'rps_reveal' && gameId === 'rps' && seat === p) v.oppPick = s.picks[1 - p];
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
  function c4Scan(s) {
    s.over = false; s.winner = null; s.line = null; s.last = null;
    const b = s.board;
    for (let r = 0; r < 6; r++) for (let c = 0; c < 7; c++) {
      const p = b[r][c];
      if (p === null) continue;
      for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
        const cells = [[r, c]];
        for (let k = 1; k < 4; k++) {
          const y = r + dr * k, x = c + dc * k;
          if (y >= 0 && y < 6 && x >= 0 && x < 7 && b[y][x] === p) cells.push([y, x]); else break;
        }
        if (cells.length === 4) { s.over = true; s.winner = p; s.line = cells; return; }
      }
    }
    if (b[0].every((x) => x !== null)) { s.over = true; s.winner = -1; }
  }
  function bjBust(s) {
    if (s.over) return;
    for (const p of [s.turn, 1 - s.turn]) {
      if (G.bj21.total(s.hands[p], s.goal) > s.goal) { s.over = true; s.winner = 1 - p; return; }
    }
  }
  function playAs(gameId, s, seat, move) {
    const saved = s.turn, wasOver = s.over, wasWinner = s.winner;
    if (wasOver) { s.over = false; s.winner = null; }
    s.turn = seat;
    const e = G[gameId].move(s, seat, move);
    if (e) { s.turn = saved; if (wasOver) { s.over = wasOver; s.winner = wasWinner; } }
    return e;
  }

  /* Меняет состояние s. Возвращает текст ошибки или null. 'undo' обрабатывает хозяин стола. */
  M.run = (gameId, s, id, a) => {
    switch (id) {
      case 'auto_play': {
        let mv = M.autoMove(gameId, s, a.seat);
        if (gameId === 'boom') { const w = G.boom.words(s.syl, s.used, s.minlen); mv = w.length ? { word: w[Math.floor(Math.random() * w.length)] } : { pass: true }; }
        if (!mv) return 'У этого игрока сейчас нет хода';
        return playAs(gameId, s, a.seat, mv);
      }
      case 'force_win':
        s.over = true; s.winner = a.seat; return null;
      case 'force_draw':
        s.over = true; s.winner = -1; return null;
      case 'setturn':
        s.turn = a.seat; return null;
      case 'extra':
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
      case 'chess_set': {
        const r = a.row - 1, c = a.col - 1, old = s.board[r][c];
        if (old && old.toUpperCase() === 'K') return 'Короля убрать или заменить нельзя';
        if (a.value !== 'x' && a.value.toUpperCase() === 'P' && (r === 0 || r === 7)) return 'Пешка не может стоять на крайнем ряду';
        s.board[r][c] = a.value === 'x' ? null : a.value;
        s.ep = null; s.last = null; s.half = 0; s.reps = {};
        G.chess.settle(s); return null;
      }
      case 'chess_kill': case 'chess_queen': {
        const mine = [];
        for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
          const x = s.board[r][c];
          if (!x || (x === x.toUpperCase() ? 0 : 1) !== a.seat) continue;
          const t = x.toUpperCase();
          if (id === 'chess_kill' ? (t !== 'K' && t !== 'P') : t === 'P') mine.push([r, c]);
        }
        if (!mine.length) return id === 'chess_kill' ? 'У игрока нет фигур, кроме короля и пешек' : 'У игрока нет пешек';
        const [r, c] = mine[Math.floor(Math.random() * mine.length)];
        s.board[r][c] = id === 'chess_kill' ? null : (a.seat === 0 ? 'Q' : 'q');
        s.ep = null; s.last = null; s.half = 0; s.reps = {};
        G.chess.settle(s); return null;
      }
      case 'play_chess': return playAs('chess', s, a.seat, { from: [a.fr - 1, a.fc - 1], to: [a.tr - 1, a.tc - 1], promo: 'Q' });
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
      case 'dk_swaphands': { const t = s.hands[0]; s.hands[0] = s.hands[1]; s.hands[1] = t; return null; }
      case 'dk_shuffle': {
        if (s.deck.length < 3) return 'В колоде слишком мало карт';
        const rest = s.deck.slice(1);
        for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
        s.deck = [s.deck[0]].concat(rest);
        return null;
      }
      case 'ttt_swap':
        s.board = s.board.map((x) => (x === null ? null : 1 - x));
        tttRecheck(s); return null;
      case 'c4_swap':
        s.board = s.board.map((row) => row.map((x) => (x === null ? null : 1 - x)));
        c4Scan(s); return null;
      case 'rev_swap':
        s.board = s.board.map((row) => row.map((x) => (x === null ? null : 1 - x)));
        s.last = null; revRecheck(s); return null;
      case 'chk_kill': case 'chk_king': {
        const mine = [];
        for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
          const x = s.board[r][c];
          if (x && (a.seat === 0 ? x === 'w' || x === 'W' : x === 'b' || x === 'B') && (id === 'chk_kill' || x === x.toLowerCase())) mine.push([r, c]);
        }
        if (!mine.length) return id === 'chk_kill' ? 'У игрока нет шашек' : 'У игрока нет простых шашек';
        const [r, c] = mine[Math.floor(Math.random() * mine.length)];
        s.board[r][c] = id === 'chk_kill' ? null : s.board[r][c].toUpperCase();
        s.last = null;
        if (!G.checkers.legal(s.board, s.turn).length) { s.over = true; s.winner = 1 - s.turn; }
        return null;
      }
      case 'bs_shot': {
        if (s.over || s.phase !== 'play') return 'Стрельба ещё не началась';
        const r = a.row - 1, c = a.col - 1;
        const saved = s.turn;
        s.turn = a.seat;
        const e = G.bs.move(s, a.seat, { fire: [r, c] });
        if (e) { s.turn = saved; return e; }
        if (!s.over) s.turn = saved;
        return null;
      }
      case 'gm_wall':
        if (s.board[a.row - 1][a.col - 1] !== null) return 'Клетка занята';
        s.board[a.row - 1][a.col - 1] = 2; return null;
      case 'gm_set':
        s.board[a.row - 1][a.col - 1] = a.value === 'x' ? null : Number(a.value);
        G.gomoku.scan(s); return null;
      case 'play_gm': return playAs('gomoku', s, a.seat, { r: a.row - 1, c: a.col - 1 });
      case 'gm_swap':
        s.board = s.board.map((row) => row.map((x) => (x === 0 ? 1 : x === 1 ? 0 : x)));
        G.gomoku.scan(s); return null;
      case 'dots_fill':
        s.boxes[a.row - 1][a.col - 1] = a.seat; G.dots.settle(s); return null;
      case 'dots_edge': return playAs('dots', s, a.seat, { t: a.type, r: a.row - 1, c: a.col - 1 });
      case 'rps_pick': return G.rps.move(s, a.seat, { pick: a.pick });
      case 'rps_point':
        s.score[a.seat] += a.n;
        if (s.score[a.seat] >= s.to) { s.over = true; s.winner = a.seat; }
        return null;
      case 'rps_reverse': s._reverse = !s._reverse; return null;
      case 'bulls_hint': {
        if (s.phase !== 'play') return 'Числа ещё не загаданы';
        const used = s.hints[a.seat].map((x) => x.pos);
        const free = [0, 1, 2, 3].filter((i) => !used.includes(i));
        if (!free.length) return 'Все цифры уже открыты';
        const pos = free[Math.floor(Math.random() * free.length)];
        s.hints[a.seat].push({ pos, digit: s.secrets[1 - a.seat][pos] });
        return null;
      }
      case 'hang_letter': {
        if (s.over || s.phase !== 'play') return 'Слово ещё не загадано';
        const left = Array.from(new Set(s.word.split(''))).filter((c) => !s.guessed.includes(c));
        if (left.length <= 1) return 'Осталась одна буква, подсказывать нечего';
        s.guessed.push(left[Math.floor(Math.random() * left.length)]); return null;
      }
      case 'boom_syl': {
        const t = G.boom.norm(a.text);
        if (!/^[а-я]{2,3}$/.test(t)) return 'Нужен слог из 2-3 русских букв';
        if (!G.boom.words(t, [], 3).length) return 'В словаре нет слов с этим слогом';
        s.syl = t; return null;
      }
      case 'boom_new': s.syl = G.boom.newSyl(false); return null;
      case 'boom_life': s.lives[a.seat] = Math.min(5, s.lives[a.seat] + 1); G.boom.settle(s); return null;
      case 'boom_hit': G.boom.explode(s, a.seat); return null;
      case 'play_boom': return playAs('boom', s, a.seat, { word: a.text });
      case 'hex_stone': {
        const r = a.row - 1, c = a.col - 1; s.board[r][c] = a.seat; s.last = [r, c]; G.hex.settle(s); return null;
      }
      case 'hex_clear': { s.board[a.row - 1][a.col - 1] = null; G.hex.settle(s); return null; }
      case 'hex_swap': { s.board = s.board.map((row) => row.map((x) => (x === null ? null : 1 - x))); G.hex.settle(s); return null; }
      case 'play_hex': return playAs('hex', s, a.seat, { r: a.row - 1, c: a.col - 1 });

      case 'sim_paint': {
        if (a.a === a.b) return 'Нужны две разные точки';
        s.edges[G.sim.edge(a.a - 1, a.b - 1)] = a.seat; G.sim.settle(s); return null;
      }
      case 'sim_erase': {
        if (a.a === a.b) return 'Нужны две разные точки';
        s.edges[G.sim.edge(a.a - 1, a.b - 1)] = null; G.sim.settle(s); return null;
      }
      case 'sim_recolor': {
        const used = s.edges.map((x, i) => (x === null ? -1 : i)).filter((i) => i >= 0);
        if (!used.length) return 'Линий ещё нет';
        const i = used[Math.floor(Math.random() * used.length)]; s.edges[i] = 1 - s.edges[i]; G.sim.settle(s); return null;
      }
      case 'play_sim': {
        if (a.a === a.b) return 'Нужны две разные точки';
        return playAs('sim', s, a.seat, { e: G.sim.edge(a.a - 1, a.b - 1) });
      }

      case 'utt_free': s.next = -1; return null;
      case 'utt_force': s.next = a.board - 1; return null;
      case 'utt_claim': { s.big[a.board - 1] = a.seat; G.utt.settle(s); return null; }
      case 'utt_clear': { const b = a.board - 1; s.cells[b] = Array(9).fill(null); s.big[b] = null; G.utt.settle(s); return null; }
      case 'play_utt': return playAs('utt', s, a.seat, { b: a.board - 1, i: a.cell - 1 });

      case 'knight_block': { const r = a.row - 1, c = a.col - 1; if (s.pos[0] === r && s.pos[1] === c) return 'Там стоит конь'; s.used[r][c] = 9; G.knight.settle(s); return null; }
      case 'knight_open': { const r = a.row - 1, c = a.col - 1; if (s.pos[0] === r && s.pos[1] === c) return 'Там стоит конь'; s.used[r][c] = null; G.knight.settle(s); return null; }
      case 'knight_jump': { s.used[s.pos[0]][s.pos[1]] = 9; s.pos = [a.row - 1, a.col - 1]; s.used[s.pos[0]][s.pos[1]] = -1; G.knight.settle(s); return null; }
      case 'knight_reset': { s.used = s.used.map((row) => row.map((x) => (x === -1 ? -1 : null))); G.knight.settle(s); return null; }
      case 'play_knight': return playAs('knight', s, a.seat, { r: a.row - 1, c: a.col - 1 });

      case 'hundred_set': s.total = Math.min(a.n, s.goal); G.hundred.settle(s); return null;
      case 'hundred_goal': s.goal = a.n; G.hundred.settle(s); return null;
      case 'hundred_max': s.max = a.n; return null;
      case 'play_hundred': return playAs('hundred', s, a.seat, { n: a.n });
      case 'pig_score': s.score[a.seat] = a.pts; G.pig.settle(s); return null;
      case 'pig_pile': s.pile = a.pts; return null;
      case 'pig_force': s.forced = a.v; return null;
      case 'pig_goal': s.goal = a.goal; G.pig.settle(s); return null;
      case 'play_pig': return playAs('pig', s, a.seat, a.what === 'roll' ? { roll: true } : { hold: true });

      case 'liar_reroll': s.dice[a.seat] = G.liars.roll(s.dice[a.seat].length); return null;
      case 'liar_add': if (s.dice[a.seat].length >= 8) return 'У игрока уже восемь кубиков'; s.dice[a.seat].push(1 + Math.floor(Math.random() * 6)); G.liars.settle(s); return null;
      case 'liar_remove': s.dice[a.seat].pop(); G.liars.settle(s); return null;
      case 'liar_clear': s.bid = null; return null;
      case 'play_liar': return playAs('liars', s, a.seat, { q: a.q, f: a.f });
      case 'play_liar_call': return playAs('liars', s, a.seat, { call: true });

      case 'wd_hint': {
        const known = new Set(s.hints[a.seat].map((x) => x.pos)), left = [0, 1, 2, 3, 4].filter((i) => !known.has(i));
        if (!left.length) return 'Все буквы уже открыты';
        const pos = left[Math.floor(Math.random() * left.length)]; s.hints[a.seat].push({ pos, letter: s.word[pos] }); return null;
      }
      case 'wd_extra': s.extra[a.seat]++; if (s.over && G.wordle.tries(s, a.seat) > s.guesses[a.seat].length && !s.guesses[a.seat].some((x) => x.w === s.word)) { s.over = false; s.winner = null; s.done0 = false; s.turn = a.seat; } return null;
      case 'wd_new': { const n = G.wordle.init(s); s.word = n.word; s.guesses = [[], []]; s.extra = [0, 0]; s.hints = [[], []]; s.done0 = false; s.over = false; s.winner = null; s.turn = 0; return null; }
      case 'play_wd': return playAs('wordle', s, a.seat, { word: a.text });

      case 'fox_remove': if (s.hounds.length <= 1) return 'Осталась одна гончая'; s.hounds.splice(Math.floor(Math.random() * s.hounds.length), 1); G.fox.settle(s); return null;
      case 'fox_add': {
        if (s.hounds.length >= 6) return 'Гончих уже шесть';
        const cells = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 8; c++) if ((r + c) % 2 === 1 && !s.hounds.some((h) => h[0] === r && h[1] === c) && !(s.fox[0] === r && s.fox[1] === c)) cells.push([r, c]);
        if (!cells.length) return 'Нет свободных клеток'; s.hounds.push(cells[Math.floor(Math.random() * cells.length)]); G.fox.settle(s); return null;
      }
      case 'fox_jump': {
        const r = a.row - 1, c = a.col - 1;
        if ((r + c) % 2 !== 1) return 'Нужна тёмная клетка';
        if (s.hounds.some((h) => h[0] === r && h[1] === c)) return 'Клетка занята гончей';
        s.fox = [r, c]; G.fox.settle(s); return null;
      }
      case 'play_fox': {
        if (a.seat === 0) return playAs('fox', s, 0, { to: [a.row - 1, a.col - 1] });
        const h = s.hounds[a.hound - 1];
        if (!h) return 'Нет гончей с таким номером';
        return playAs('fox', s, 1, { from: h.slice(), to: [a.row - 1, a.col - 1] });
      }
      case 'hang_life': s.wrong = Math.max(0, s.wrong - a.n); return null;
      case 'hang_hit': { s.wrong = Math.min(G.hang.max, s.wrong + a.n); G.hang.settle(s); return null; }
      case 'hang_word': {
        if (s.over || s.phase !== 'play') return 'Слово ещё не загадано';
        s.word = G.hang.randomWord(); s.guessed = []; return null;
      }
      case 'play_hang': return playAs('hang', s, 1 - s.setter, { letter: a.letter });
      case 'kalah_set': { s.pits[a.seat * 7 + a.pit - 1] = a.n; s.last = null; G.kalah.settle(s); return null; }
      case 'kalah_gift': { s.pits[a.seat * 7 + 6] += a.n; G.kalah.settle(s); return null; }
      case 'kalah_swap': {
        for (let i = 0; i < 7; i++) { const t = s.pits[i]; s.pits[i] = s.pits[i + 7]; s.pits[i + 7] = t; }
        s.last = null; G.kalah.settle(s); return null;
      }
      case 'kalah_nocapture': s.noCapture = !s.noCapture; return null;
      case 'play_kalah': return playAs('kalah', s, a.seat, { i: a.pit - 1 });
      case 'nim_add': { if (a.heap > s.heaps.length) return 'Такой кучи нет'; s.heaps[a.heap - 1] += a.n; return null; }
      case 'nim_take': {
        if (a.heap > s.heaps.length) return 'Такой кучи нет';
        s.heaps[a.heap - 1] = Math.max(0, s.heaps[a.heap - 1] - a.n); G.nim.settle(s); return null;
      }
      case 'nim_heap': { if (s.heaps.length >= 8) return 'Уже 8 куч'; s.heaps.push(a.n); return null; }
      case 'nim_reset': s.heaps = [1, 3, 5, 7]; s.last = null; s.over = false; s.winner = null; return null;
      case 'play_nim': return playAs('nim', s, a.seat, { h: a.heap - 1, n: a.n });
      case 'mem_hint': {
        const by = {};
        s.cards.forEach((c, i) => { if (s.matched[i] === null && !s.open.includes(i)) (by[c] = by[c] || []).push(i); });
        const pairs = Object.values(by).filter((x) => x.length === 2);
        if (!pairs.length) return 'Подходящих пар нет';
        s.hints[a.seat] = pairs[Math.floor(Math.random() * pairs.length)]; return null;
      }
      case 'mem_match': {
        const by = {};
        s.cards.forEach((c, i) => { if (s.matched[i] === null) (by[c] = by[c] || []).push(i); });
        const pairs = Object.values(by).filter((x) => x.length === 2);
        if (!pairs.length) return 'Пар не осталось';
        const pr = pairs[Math.floor(Math.random() * pairs.length)];
        s.matched[pr[0]] = s.matched[pr[1]] = a.seat; s.score[a.seat]++; s.open = []; G.memory.settle(s); return null;
      }
      case 'mem_shuffle': {
        const idx = []; s.cards.forEach((c, i) => { if (s.matched[i] === null) idx.push(i); });
        const vals = idx.map((i) => s.cards[i]);
        for (let i = vals.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [vals[i], vals[j]] = [vals[j], vals[i]]; }
        idx.forEach((i, k) => { s.cards[i] = vals[k]; }); s.open = []; s.hints = [null, null]; return null;
      }
      case 'mem_hide': s.open = []; return null;
      case 'play_mem': return playAs('memory', s, a.seat, { i: a.card - 1 });
      case 'mills_remove': {
        const pts = []; for (let i = 0; i < 24; i++) if (s.board[i] === a.seat) pts.push(i);
        if (!pts.length) return 'У игрока нет фигур на поле';
        const free = pts.filter((i) => !G.mills.inMill(s.board, i));
        const list = free.length ? free : pts;
        s.board[list[Math.floor(Math.random() * list.length)]] = null; s.last = null; s.rem = false; G.mills.settle(s); return null;
      }
      case 'mills_gift': {
        if (s.toPlace[a.seat] > 0) { s.toPlace[a.seat]++; return null; }
        const e = []; for (let i = 0; i < 24; i++) if (s.board[i] === null) e.push(i);
        if (!e.length) return 'Свободных точек нет';
        s.board[e[Math.floor(Math.random() * e.length)]] = a.seat; s.last = null; G.mills.settle(s); return null;
      }
      case 'mills_set': { s.board[a.pt - 1] = a.v === 'x' ? null : Number(a.v); s.last = null; s.rem = false; G.mills.settle(s); return null; }
      case 'mills_fly': s.flyAll = !s.flyAll; return null;
      case 'bus_hint': {
        const c = s.deck[s.deck.length - 1];
        if (!c) return 'Колода пуста';
        s.hints[a.seat] = (c.s === 'H' || c.s === 'D') ? 'красная' : 'чёрная'; return null;
      }
      case 'bus_advance': {
        if (s.runs[a.seat].length >= 3) return 'Последний этап засчитать нельзя';
        s.runs[a.seat].push(G.bus.take(s)); s.hints[a.seat] = null; return null;
      }
      case 'bus_reset': s.runs[a.seat] = []; s.hints[a.seat] = null; return null;
      case 'bus_shuffle': s.deck = G.bus.newDeck(); return null;
      case 'ladder_hint': {
        const w = G.ladder.hint(s, a.seat);
        if (!w) return 'Путь к цели не найден: сначала верните игрока назад';
        s.hints[a.seat] = w; return null;
      }
      case 'ladder_give': {
        const w = G.ladder.hint(s, a.seat);
        if (!w) return 'Путь к цели не найден';
        if (w === s.target) return 'Игрок в шаге от цели';
        s.chains[a.seat].push(w); s.hints[a.seat] = null; return null;
      }
      case 'ladder_back': {
        const ch = s.chains[a.seat];
        for (let i = 0; i < a.n && ch.length > 1; i++) ch.pop();
        s.hints[a.seat] = null; return null;
      }
      case 'ladder_new': {
        const t = G.ladder.init();
        s.start = t.start; s.target = t.target; s.best = t.best; s.chains = t.chains; s.hints = [null, null];
        s.done0 = false; s.turn = 0; s.over = false; s.winner = null; return null;
      }
      case 'play_bulls': return playAs('bulls', s, a.seat, { guess: String(a.guess).padStart(4, '0') });
      case 'dom_deal':
        if (!s.stock.length) return 'Базар пуст';
        for (let i = 0; i < a.n && s.stock.length; i++) s.hands[a.seat].push(s.stock.pop());
        return null;
      case 'dom_discard': {
        const hd = s.hands[a.seat];
        if (!hd.length) return 'У игрока нет костей';
        for (let i = 0; i < a.n && hd.length; i++) hd.splice(Math.floor(Math.random() * hd.length), 1);
        if (!hd.length && !s.over) { s.over = true; s.winner = a.seat; }
        return null;
      }
      case 'dom_swaphands': { const x = s.hands[0]; s.hands[0] = s.hands[1]; s.hands[1] = x; return null; }
      case 'bj_deal':
        if (!s.deck.length) return 'Колода пуста';
        for (let i = 0; i < a.n && s.deck.length; i++) s.hands[a.seat].push(s.deck.pop());
        bjBust(s); return null;
      case 'bj_discard':
        if (s.hands[a.seat].length < 2) return 'У игрока одна карта';
        s.hands[a.seat].pop(); return null;
      case 'bj_goal': s.goal = a.n; bjBust(s); return null;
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
