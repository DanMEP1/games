/* Лобби, комнаты и сеть.
 *
 * Хозяин стола держит состояние партии и проверяет каждый ход. Соперник и админка подключаются к
 * нему напрямую по WebRTC (PeerJS). Соперник получает только то, что ему положено видеть:
 * чужие карты и корабли и скрытое модификаторами вырезаются на стороне хозяина.
 */
(function () {
  'use strict';
  const G = Games, M = Mods, R = Render, h = R.h;
  const CFG = window.CONFIG || {};
  const PREFIX = CFG.PEER_PREFIX || 'igrovoy-stol-';
  const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const LOCAL_OK = ['ttt', 'c4', 'reversi', 'checkers', 'chess', 'kalah', 'nim', 'memory', 'mills', 'gomoku', 'dots', 'boom', 'hex', 'sim', 'utt', 'knight', 'hundred', 'pig', 'fox'];
  const HOST = 0, GUEST = 1;
  const hostSeat = () => (S && S.hostSeat) || HOST;
  const guestSeat = () => 1 - hostSeat();
  const $ = (id) => document.getElementById(id);

  let S = null; // текущий сеанс
  let toastTimer = 0;

  function toast(t) {
    const el = $('toast');
    el.textContent = t; el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 3000);
  }
  const makeCode = () => Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
  const peerOpts = () => CFG.PEER_OPTIONS || {};

  /* ---------- лобби ---------- */
  const CATS = [['all', 'Все'], ['classic', 'Классика'], ['strategy', 'Стратегия'], ['cards', 'Карты'], ['words', 'Слова'], ['guess', 'Угадайка'], ['luck', 'Кости и удача']];
  const META = {
    ttt: ['strategy classic', 'крестики нолики'], c4: ['strategy classic', 'connect four'], reversi: ['strategy classic', 'othello отелло'],
    checkers: ['classic strategy', 'шашки дамки'], bs: ['classic guess', 'морской бой корабли'], durak: ['cards classic', 'карточная колода'],
    gomoku: ['strategy', 'пять в ряд'], dots: ['strategy', 'точки квадраты'], rps: ['luck guess', 'камень ножницы бумага'],
    bulls: ['guess', 'число цифры'], domino: ['luck classic', 'кости'], bj21: ['cards luck', 'очко двадцать одно блэкджек'],
    ladder: ['words', 'слова меняем букву'], chess: ['classic strategy', 'шахматы король ферзь'], bus: ['cards guess', 'угадай карту автобус'],
    kalah: ['classic strategy', 'манкала камни'], nim: ['strategy', 'камни кучи'], memory: ['guess', 'карточки пары память'],
    mills: ['classic strategy', 'мельница'], hang: ['words guess', 'виселица буквы'], boom: ['words', 'бомба слог'],
  };
  const lq = (x) => String(x || '').toLowerCase().replace(/ё/g, 'е');
  const lobbyF = { q: '', cat: 'all', solo: false, local: false };
  try { Object.assign(lobbyF, JSON.parse(sessionStorage.getItem('lobbyF') || '{}')); } catch (e) { /* без сохранения */ }
  const saveF = () => { try { sessionStorage.setItem('lobbyF', JSON.stringify(lobbyF)); } catch (e) { /* ignore */ } };
  const gameMeta = (id) => {
    const m = (G[id].meta || META[id] || ['', '']);
    return { cats: m[0].split(' '), words: m[1] || '', solo: !!G[id].initAlone, local: LOCAL_OK.includes(id) };
  };
  function applyLobbyFilter() {
    const q = lq(lobbyF.q).trim();
    let n = 0;
    document.querySelectorAll('#games .game').forEach((el) => {
      const id = el.dataset.id, m = gameMeta(id);
      const hay = lq(G[id].title + ' ' + G[id].blurb + ' ' + m.words);
      const ok = (!q || q.split(/\s+/).every((w) => hay.includes(w))) && (lobbyF.cat === 'all' || m.cats.includes(lobbyF.cat)) && (!lobbyF.solo || m.solo) && (!lobbyF.local || m.local);
      el.hidden = !ok;
      if (ok) n++;
    });
    $('gCount').textContent = n === G.order.length ? 'Игр: ' + n : 'Найдено: ' + n + ' из ' + G.order.length;
    $('gEmpty').hidden = n > 0;
    document.querySelectorAll('#gFilters [data-cat]').forEach((b) => { const on = b.dataset.cat === lobbyF.cat; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    $('fSolo').classList.toggle('on', lobbyF.solo); $('fSolo').setAttribute('aria-pressed', lobbyF.solo);
    $('fLocal').classList.toggle('on', lobbyF.local); $('fLocal').setAttribute('aria-pressed', lobbyF.local);
    $('gClear').hidden = !(q || lobbyF.cat !== 'all' || lobbyF.solo || lobbyF.local);
    saveF();
  }
  function buildLobby() {
    const box = $('games');
    const bar = h('div', { class: 'gbar' },
      h('input', { id: 'gSearch', type: 'search', class: 'gsearch', placeholder: 'Поиск игры', autocomplete: 'off', 'aria-label': 'Поиск игры', value: lobbyF.q,
        oninput: (e) => { lobbyF.q = e.target.value; applyLobbyFilter(); } }),
      h('div', { class: 'gfilters', id: 'gFilters', role: 'group', 'aria-label': 'Фильтры' },
        CATS.map(([k, t]) => h('button', { type: 'button', class: 'fchip', 'data-cat': k, onclick: () => { lobbyF.cat = k; applyLobbyFilter(); } }, t)),
        h('span', { class: 'fsep' }),
        h('button', { type: 'button', class: 'fchip', id: 'fSolo', onclick: () => { lobbyF.solo = !lobbyF.solo; applyLobbyFilter(); } }, 'Можно одному'),
        h('button', { type: 'button', class: 'fchip', id: 'fLocal', onclick: () => { lobbyF.local = !lobbyF.local; applyLobbyFilter(); } }, 'На одном устройстве')),
      h('div', { class: 'gmeta' }, h('span', { id: 'gCount' }),
        h('button', { type: 'button', class: 'linkbtn', id: 'gClear', onclick: () => { lobbyF.q = ''; lobbyF.cat = 'all'; lobbyF.solo = false; lobbyF.local = false; $('gSearch').value = ''; applyLobbyFilter(); } }, 'Сбросить фильтры')));
    box.before(bar);
    box.after(h('p', { class: 'gempty', id: 'gEmpty', hidden: true }, 'Ничего не найдено. Попробуйте другое слово или сбросьте фильтры.'));
    G.order.forEach((id) => {
      const g = G[id];
      const acts = h('div', { class: 'acts' },
        h('button', { class: 'btn primary', type: 'button', onclick: () => startHost(id) }, 'Создать стол'));
      if (g.initAlone) acts.append(h('button', { class: 'btn', type: 'button', onclick: () => startSolo(id, true) }, 'Играть одному'));
      acts.append(h('button', { class: 'btn', type: 'button', onclick: () => startSolo(id) }, 'Против компьютера'));
      if (LOCAL_OK.includes(id)) acts.append(h('button', { class: 'btn', type: 'button', onclick: () => startLocal(id) }, 'За одним устройством'));
      box.append(h('article', { class: 'game', 'data-id': id }, h('div', { class: 'ico' }, R.icon(id)), h('div', null, h('h3', null, g.title), h('p', null, g.blurb)), acts));
    });
    applyLobbyFilter();
  }

  function showLobby(err) {
    $('lobby').hidden = false; $('room').hidden = true;
    const e = $('joinErr');
    e.hidden = !err; e.textContent = err || '';
  }
  function showRoom() { $('lobby').hidden = true; $('room').hidden = false; window.scrollTo(0, 0); }

  function stopTimers() { if (S) { clearTimeout(S.patrol); clearTimeout(S.tTimeout); } }
  function leave() {
    stopTimers();
    if (S && S.peer) { try { S.peer.destroy(); } catch (e) { /* ignore */ } }
    S = null; R.reset();
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    showLobby();
  }
  function fail(msg) {
    stopTimers();
    if (S && S.peer) { try { S.peer.destroy(); } catch (e) { /* ignore */ } }
    S = null; R.reset();
    showLobby(msg);
  }

  /* ---------- одно устройство ---------- */
  function startLocal(id) {
    S = { role: 'local', gameId: id, state: G[id].init() };
    R.reset(); showRoom(); refresh();
  }

  /* ---------- против компьютера ---------- */
  function startSolo(id, alone) {
    const fake = { open: true, send() {}, close() {} };
    S = {
      role: 'host', solo: true, alone: !!alone, gameId: id, code: '', peer: null, state: alone ? G[id].initAlone() : G[id].init(), guest: fake,
      mods: [], uid: 0, hist: [], announce: true, admins: new Set(), pending: new Map(), fails: new Map(), ready: true,
      teacher: null, tTimeout: 0, patrol: 0, deadline: 0, moves: 0, lastMoves: -1, aiAt: 0,
    };
    R.reset(); showRoom(); commit();
  }

  /* Компьютер ходит с небольшой задержкой, как будто думает. */
  function aiTick() {
    if (!S || !S.solo || S.alone || !S.state || S.state.over) return;
    if (S.mods.some((x) => x.id === 'pause')) return;
    const seat = guestSeat();
    if (!M.aiSeats(S.gameId, S.state).includes(seat)) { S.aiAt = 0; return; }
    const now = Date.now();
    if (!S.aiAt) { S.aiAt = now + 700 + Math.random() * 1100; return; }
    if (now < S.aiAt) return;
    S.aiAt = 0;
    const m = M.aiMove(S.gameId, S.state, seat);
    if (!m) return;
    const e = hostMove(seat, m);
    if (e) S.aiFail = (S.aiFail || 0) + 1;
  }

  /* ---------- хозяин ---------- */
  function startHost(id, tries) {
    tries = tries || 0;
    if (!window.Peer) { showLobby('Не загрузилась сетевая библиотека. Проверьте интернет и обновите страницу.'); return; }
    const code = makeCode();
    const peer = new Peer(PREFIX + code, peerOpts());
    const s = S = {
      role: 'host', gameId: id, code, peer, state: G[id].init(), guest: null,
      mods: [], uid: 0, hist: [], announce: true, admins: new Set(), pending: new Map(), fails: new Map(), ready: false,
      teacher: null, tTimeout: 0, patrol: 0, deadline: 0, moves: 0, lastMoves: -1,
    };
    R.reset();
    peer.on('open', () => { if (S !== s) return; s.ready = true; showRoom(); refresh(); startReporter(s); });
    peer.on('error', (err) => {
      if (S !== s) return;
      if (err.type === 'unavailable-id' && tries < 5) { try { peer.destroy(); } catch (e) { /* ignore */ } startHost(id, tries + 1); return; }
      if (!s.ready) fail('Не удалось создать стол: ' + err.type + '. Проверьте интернет.');
      else toast('Сетевая ошибка: ' + err.type);
    });
    peer.on('disconnected', () => { if (S === s && !peer.destroyed) { try { peer.reconnect(); } catch (e) { /* ignore */ } } });
    peer.on('connection', (conn) => {
      conn.on('data', (d) => { if (S === s) hostData(conn, d); });
      conn.on('close', () => { if (S === s) hostClosed(conn); });
    });
  }


  /* ---------- сообщаем админке, что стол открыт ---------- */
  /* Админка, если она открыта, слушает особый адрес. Хозяин раз в несколько секунд отправляет туда краткую сводку. */
  const REG_ID = PREFIX + 'reg-' + String((window.CONFIG || {}).ADMIN_HASH || '').slice(0, 12);
  function startReporter(s) {
    if (!(window.CONFIG || {}).ADMIN_HASH) return;
    const t0 = Date.now();
    let rp = null, rc = null, opening = false;
    const stop = () => { clearInterval(timer); try { if (rp) rp.destroy(); } catch (e) { /* ignore */ } rp = rc = null; };
    const send = () => {
      if (S !== s || !s.peer || s.peer.destroyed) { stop(); return; }
      if (!s.ready) return;
      if (rc && rc.open) {
        rc.send({ t: 'reg', code: s.code, gameId: s.gameId, guest: !!(s.guest && s.guest.open), over: !!s.state.over, mods: s.mods.length, since: t0 });
        return;
      }
      if (opening) return;
      opening = true;
      try {
        if (!rp || rp.destroyed) {
          rp = new Peer(undefined, peerOpts());
          rp.on('error', () => { opening = false; rc = null; });
        }
        const go = () => {
          const c = rc = rp.connect(REG_ID, { reliable: true });
          c.on('open', () => { opening = false; send(); });
          c.on('close', () => { opening = false; if (rc === c) rc = null; });
        };
        if (rp.open) go(); else rp.on('open', go);
      } catch (e) { opening = false; }
    };
    const timer = setInterval(send, 5000);
    setTimeout(send, 1500);
  }

  const snapshot = () => JSON.stringify(S.state);
  function pushHist(snap) { S.hist.push(snap); if (S.hist.length > 100) S.hist.shift(); }

  function hostMove(seat, m) {
    const g = G[S.gameId];
    const online = !!(S.guest && S.guest.open);
    if (!online && !(g.free && g.free(m))) return 'Ждём соперника';
    const bad = M.guard(S.gameId, S.state, seat, m, S.mods);
    if (bad) return bad;
    const snap = snapshot();
    const e = g.move(S.state, seat, m);
    if (e) { S.state = JSON.parse(snap); return e; }
    M.after(S.gameId, S.state, seat, S.mods);
    pushHist(snap);
    S.moves++;
    commit();
    return null;
  }

  function restart() {
    S.state = G[S.gameId].init(S.state);
    S.hist = [];
    S.moves++;
    R.reset();
    commit();
  }

  function commit() { syncTimers(); refresh(); sendGuest(); sendAdmins(); }

  const timerMod = () => S.mods.find((m) => m.id === 'timer') || (G[S.gameId] && G[S.gameId].autoTimer ? { id: 'timer', params: { sec: G[S.gameId].autoTimer } } : undefined);

  /* Что видит игрок: состояние партии + модификаторы + таймер хода + тревога про учителя. */
  function hostView(seat) {
    const hide = [0, 1].map((q) => !!(S.teacher && S.teacher.hidden[q]));
    const v = M.view(S.gameId, S.state, seat, S.mods, { announce: S.announce, hide });
    const now = Date.now();
    if (S.deadline) v.timer = { ms: Math.max(0, S.deadline - now), seat: M.simul(S.gameId) ? -1 : S.state.turn };
    if (S.teacher) v.teacher = { ms: Math.max(0, S.teacher.until - now), hidden: S.teacher.hidden[seat] };
    return v;
  }

  function sendGuest() {
    if (!S.guest || !S.guest.open) return;
    S.guest.send({ t: 'state', seat: guestSeat(), v: hostView(guestSeat()) });
  }
  function noteGuest(text) { if (S.guest && S.guest.open) S.guest.send({ t: 'note', text }); }

  /* ---------- «Учитель идёт!» ---------- */
  function startTeacher(limit, penalty) {
    if (S.teacher) return 'Учитель уже рядом';
    const s = S;
    s.teacher = { until: Date.now() + limit * 1000, limit, penalty, hidden: [false, false] };
    s.tTimeout = setTimeout(() => endTeacher(s), limit * 1000);
    return null;
  }

  function endTeacher(s) {
    if (S !== s || !s.teacher) return;
    const t = s.teacher;
    s.teacher = null; s.tTimeout = 0;
    const online = [true, !!(s.guest && s.guest.open)];
    const lines = [];
    [0, 1].forEach((p) => {
      if (!online[p] || t.hidden[p]) return;
      const r = M.penalty(s.gameId, s.state, p, t.penalty);
      lines.push(M.seatName(s.gameId, p) + ' не успел спрятать карты' + (r ? ': ' + r : ''));
    });
    const text = 'Учитель прошёл. ' + (lines.length ? lines.join('. ') : 'Все успели спрятать карты');
    s.moves++;
    toast(text); noteGuest(text);
    commit();
  }

  function hideCards(seat) {
    if (!S.teacher || S.teacher.hidden[seat]) return;
    S.teacher.hidden[seat] = true;
    commit();
  }

  /* ---------- таймеры: ход на время и патруль учителя ---------- */
  function syncTimers() {
    const tm = timerMod();
    const playing = !!(S.guest && S.guest.open) && !S.state.over && !M.inSetup(S.gameId, S.state) && !S.mods.some((x) => x.id === 'pause');
    if (tm && playing) {
      if (S.lastMoves !== S.moves || !S.deadline) { S.deadline = Date.now() + tm.params.sec * 1000; S.lastMoves = S.moves; }
    } else { S.deadline = 0; S.lastMoves = -1; }

    const pm = S.mods.find((m) => m.id === 'teacher_patrol');
    if (!pm && S.patrol) { clearTimeout(S.patrol); S.patrol = 0; }
    if (pm && !S.teacher && !S.patrol) {
      const s = S;
      s.patrol = setTimeout(() => {
        if (S !== s) return;
        s.patrol = 0;
        const mod = s.mods.find((m) => m.id === 'teacher_patrol');
        const busy = !mod || s.teacher || s.state.over || !(s.guest && s.guest.open);
        if (!busy) { startTeacher(mod.params.limit, mod.params.penalty); commit(); } else syncTimers();
      }, pm.params.every * 1000 * (0.5 + Math.random()));
    }
  }

  function autoplay() {
    const tm = timerMod();
    S.deadline = Date.now() + (tm ? tm.params.sec : 30) * 1000;
    const g = G[S.gameId];
    const acted = [];
    for (const p of M.autoSeats(S.gameId, S.state)) {
      const m = M.autoMove(S.gameId, S.state, p);
      if (!m || M.guard(S.gameId, S.state, p, m, S.mods)) continue;
      const snap = snapshot();
      const e = g.move(S.state, p, m);
      if (e) { S.state = JSON.parse(snap); continue; }
      M.after(S.gameId, S.state, p, S.mods);
      pushHist(snap);
      acted.push(M.seatName(S.gameId, p));
      if (S.state.over) break;
    }
    if (!acted.length) return;
    S.moves++;
    const text = S.gameId === 'boom' ? 'Бомба взорвалась: время вышло' : 'Время вышло: за ' + (acted.length > 1 ? 'обоих игроков' : 'игрока «' + acted[0] + '»') + ' сходил компьютер';
    toast(text); noteGuest(text);
    commit();
  }

  /* Раз в четверть секунды: цифры на экране и просроченный ход. */
  function tick() {
    if (!S || !S.gameId) return;
    const now = Date.now();
    const tl = $('timerLine');
    if (S.timerEnd) {
      tl.hidden = false;
      const left = Math.max(0, Math.ceil((S.timerEnd - now) / 1000));
      const mine = S.role !== 'local' && S.timerSeat === (S.role === 'host' ? hostSeat() : S.seat);
      tl.textContent = (S.timerSeat === -1 ? 'Время на выбор: ' : mine ? 'Ваше время: ' : 'Время соперника: ') + left + ' с';
      tl.className = 'timer' + (left <= 5 ? ' low' : '');
    } else tl.hidden = true;
    if (S.alertEnd) $('alertTime').textContent = Math.max(0, Math.ceil((S.alertEnd - now) / 1000)) + ' с';
    if (S.role === 'host' && S.deadline && now >= S.deadline) autoplay();
  }
  setInterval(tick, 250);
  setInterval(aiTick, 250);

  function hostData(conn, d) {
    if (!d || typeof d !== 'object') return;
    switch (d.t) {
      case 'join':
        if (S.guest && S.guest.open && S.guest !== conn) { conn.send({ t: 'full' }); setTimeout(() => conn.close(), 300); return; }
        S.guest = conn;
        conn.send({ t: 'hello', game: S.gameId, seat: guestSeat() });
        toast('Соперник подключился');
        commit();
        break;
      case 'move': {
        if (conn !== S.guest) return;
        const e = hostMove(guestSeat(), d.m);
        if (e) conn.send({ t: 'err', e });
        break;
      }
      case 'rematch':
        if (conn === S.guest && S.state.over) restart();
        break;
      case 'hide':
        if (conn === S.guest) hideCards(guestSeat());
        break;
      case 'admin-hello': adminHello(conn); break;
      case 'admin-auth': adminAuth(conn, d); break;
      case 'admin-act': if (S.admins.has(conn)) adminAct(conn, d); break;
      default: break;
    }
  }

  function hostClosed(conn) {
    S.admins.delete(conn); S.pending.delete(conn);
    if (conn === S.guest) { S.guest = null; toast('Соперник отключился'); refresh(); sendAdmins(); }
  }

  /* ---------- админ: вход и команды ---------- */
  function adminHello(conn) {
    if (!CFG.ADMIN_HASH) { conn.send({ t: 'admin-fail', e: 'Админка выключена в config.js' }); return; }
    const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16))).map((b) => b.toString(16).padStart(2, '0')).join('');
    S.pending.set(conn, nonce);
    conn.send({ t: 'challenge', nonce });
  }

  async function adminAuth(conn, d) {
    const nonce = S.pending.get(conn);
    if (!nonce) return;
    S.pending.delete(conn);
    const expected = await M.sha256(nonce + ':' + CFG.ADMIN_HASH);
    if (typeof d.resp === 'string' && d.resp === expected) {
      S.admins.add(conn);
      conn.send({ t: 'admin-ok' });
      conn.send(adminPayload());
      toast('К столу подключился администратор');
      return;
    }
    const n = (S.fails.get(conn) || 0) + 1;
    S.fails.set(conn, n);
    if (n >= 3) { conn.send({ t: 'admin-fail', e: 'Неверный пароль. Подключение закрыто.' }); setTimeout(() => conn.close(), 300); return; }
    conn.send({ t: 'admin-fail', e: 'Неверный пароль', retry: true });
  }

  function adminPayload() {
    const g = G[S.gameId];
    return {
      t: 'admin-state', gameId: S.gameId, title: g.title, code: S.code,
      views: [0, 1].map((p) => M.view(S.gameId, S.state, p, S.mods, { god: true })),
      hostSeat: hostSeat(), mods: S.mods, announce: S.announce, canUndo: S.hist.length > 0,
      guest: !!(S.guest && S.guest.open), over: !!S.state.over,
    };
  }
  function sendAdmins() {
    if (!S.admins.size) return;
    const p = adminPayload();
    S.admins.forEach((c) => { if (c.open) c.send(p); });
  }

  function adminAct(conn, d) {
    let err = null;
    switch (d.op) {
      case 'addmod': {
        const def = M.def(d.id);
        if (!def || def.kind !== 'persistent') { err = 'Это не включаемый модификатор'; break; }
        const n = M.normalize(S.gameId, d.id, d.params);
        if (n.error) { err = n.error; break; }
        const same = S.mods.some((x) => x.id === d.id && JSON.stringify(x.params) === JSON.stringify(n.params));
        if (!same) S.mods.push({ uid: ++S.uid, id: d.id, params: n.params });
        break;
      }
      case 'rmmod': S.mods = S.mods.filter((x) => x.uid !== d.uid); break;
      case 'action': {
        const def = M.def(d.id);
        if (!def || def.kind !== 'action') { err = 'Это не действие'; break; }
        if (d.id === 'undo') {
          if (!S.hist.length) { err = 'Нечего отменять'; break; }
          S.state = JSON.parse(S.hist.pop());
          break;
        }
        const n = M.normalize(S.gameId, d.id, d.params);
        if (n.error) { err = n.error; break; }
        if (d.id === 'say') {
          const to = n.params.to;
          if (to === 'all' || to === '0') toast(n.params.text);
          if (to === 'all' || to === '1') noteGuest(n.params.text);
          break;
        }
        if (d.id === 'teacher_now') { err = startTeacher(n.params.limit, n.params.penalty); break; }
        const snap = snapshot();
        err = M.run(S.gameId, S.state, d.id, n.params);
        if (err) S.state = JSON.parse(snap); else { pushHist(snap); S.moves++; }
        break;
      }
      case 'announce': S.announce = !!d.on; break;
      case 'swap': {
        if (!(S.guest && S.guest.open)) { err = 'Соперника нет, меняться не с кем'; break; }
        S.hostSeat = 1 - hostSeat();
        S.guest.send({ t: 'hello', game: S.gameId, seat: guestSeat() });
        S.guest.send({ t: 'note', text: 'Администратор поменял вас сторонами' });
        toast('Администратор поменял вас сторонами');
        R.reset();
        break;
      }
      case 'kick':
        if (!(S.guest && S.guest.open)) { err = 'Соперника нет'; break; }
        noteGuest('Администратор отключил вас от стола');
        { const gc = S.guest; setTimeout(() => { try { gc.close(); } catch (e) { /* ignore */ } }, 300); }
        break;
      case 'restart': restart(); break;
      default: err = 'Неизвестная команда';
    }
    conn.send({ t: 'admin-res', ok: !err, err, id: d.id });
    commit();
  }

  /* ---------- соперник ---------- */
  function join(codeRaw) {
    const code = String(codeRaw || '').toUpperCase().trim();
    if (!/^[A-Z2-9]{5}$/.test(code)) { showLobby('Код состоит из 5 букв и цифр'); return; }
    if (!window.Peer) { showLobby('Не загрузилась сетевая библиотека. Проверьте интернет и обновите страницу.'); return; }
    if (S && S.peer) { try { S.peer.destroy(); } catch (e) { /* ignore */ } }
    const peer = new Peer(undefined, peerOpts());
    const s = S = { role: 'guest', code, peer, conn: null, v: null, seat: GUEST, gameId: null, lost: false };
    R.reset();
    showLobby('Подключаемся к столу ' + code + '…');
    const timer = setTimeout(() => { if (S === s && !s.gameId) fail('Стол ' + code + ' не отвечает. Проверьте код и что хозяин не закрыл страницу.'); }, 15000);
    peer.on('open', () => {
      if (S !== s) return;
      const conn = peer.connect(PREFIX + code, { reliable: true });
      s.conn = conn;
      conn.on('open', () => conn.send({ t: 'join' }));
      conn.on('data', (d) => { if (S === s) guestData(s, d, timer); });
      conn.on('close', () => { if (S === s) { s.lost = true; toast('Связь с хозяином потеряна'); refresh(); } });
    });
    peer.on('error', (err) => {
      if (S !== s) return;
      clearTimeout(timer);
      if (err.type === 'peer-unavailable') fail('Стол ' + code + ' не найден. Проверьте код.');
      else if (!s.gameId) fail('Не удалось подключиться: ' + err.type);
      else toast('Сетевая ошибка: ' + err.type);
    });
  }

  function guestData(s, d, timer) {
    if (!d || typeof d !== 'object') return;
    if (d.t === 'full') { clearTimeout(timer); fail('За этим столом уже сидят двое.'); return; }
    if (d.t === 'hello') {
      clearTimeout(timer);
      s.gameId = d.game; s.seat = d.seat; s.lost = false;
      history.replaceState(null, '', location.pathname + location.search + '#' + s.code);
      showRoom(); refresh();
    } else if (d.t === 'state') {
      s.v = d.v; s.seat = d.seat; refresh();
    } else if (d.t === 'err') toast(d.e);
    else if (d.t === 'note') toast(d.text);
  }

  /* ---------- отрисовка комнаты ---------- */
  function send(m) {
    if (!S) return;
    if (S.role === 'local') {
      const e = G[S.gameId].move(S.state, S.state.turn, m);
      if (e) toast(e);
      refresh();
    } else if (S.role === 'host') {
      const e = hostMove(hostSeat(), m);
      if (e) toast(e);
    } else if (S.conn && S.conn.open) S.conn.send({ t: 'move', m });
    else toast('Нет соединения с хозяином');
  }

  function ctxFor() {
    const g = G[S.gameId];
    if (S.role === 'local') {
      const st = S.state;
      const p = st.over ? (st.winner >= 0 ? st.winner : 0) : st.turn;
      return { game: g, v: g.view(st, p), seat: p, local: true };
    }
    if (S.role === 'host') return { game: g, v: hostView(hostSeat()), seat: hostSeat() };
    return { game: g, v: S.v, seat: S.seat };
  }

  function chip(color, text, on) { return h('span', { class: 'chip' + (on ? ' on' : '') }, h('b', { style: 'background:' + color }), text); }

  function refresh() {
    if (!S || !S.gameId) return;
    const g = G[S.gameId];
    $('roomTitle').textContent = g.title;
    $('rules').textContent = g.rules;
    const L = R.labels(g);
    const seats = $('seats');
    seats.replaceChildren();

    if (S.role === 'guest' && !S.v) { $('board').replaceChildren(h('p', { class: 'hint-text' }, 'Ждём состояние партии…')); return; }

    const ctx = ctxFor();
    ctx.send = send; ctx.toast = toast;
    R.draw($('board'), ctx);
    const now = Date.now();
    S.timerEnd = ctx.v.timer ? now + ctx.v.timer.ms : 0;
    S.timerSeat = ctx.v.timer ? ctx.v.timer.seat : null;
    S.alertEnd = ctx.v.teacher ? now + ctx.v.teacher.ms : 0;
    const al = $('alert'), tv = ctx.v.teacher;
    al.hidden = !tv;
    if (tv) {
      al.className = 'alert' + (tv.hidden ? ' safe' : '');
      $('alertText').textContent = tv.hidden ? 'Карты спрятаны. Ждём, пока учитель пройдёт.' : 'Учитель идёт! Спрячьте карты, пока он не заглянул.';
      $('hideBtn').hidden = tv.hidden;
    }
    const st = R.status(ctx);
    const se = $('status');
    se.textContent = st.text; se.className = 'status ' + st.tone;
    $('sub').textContent = R.sub(ctx);

    const sc = g.seatColors || ['var(--p0)', 'var(--p1)'];
    const c0 = sc[0], c1 = sc[1];
    if (S.role === 'local') {
      seats.append(chip(c0, L[0], ctx.v.turn === 0 && !ctx.v.over), chip(c1, L[1], ctx.v.turn === 1 && !ctx.v.over));
    } else if (S.role === 'host') {
      const on = !!(S.guest && S.guest.open);
      const hs = hostSeat();
      seats.append(chip(hs === 0 ? c0 : c1, 'Вы: ' + L[hs], true), chip(hs === 0 ? c1 : c0, S.alone ? 'Одиночная игра' : S.solo ? 'Компьютер: ' + L[1 - hs] : on ? 'Соперник: ' + L[1 - hs] : 'Ждём соперника', on));
      if (S.admins.size) seats.append(chip('var(--accent)', 'Админ на столе', false));
    } else {
      seats.append(chip(S.seat === 0 ? c0 : c1, 'Вы: ' + L[S.seat], true), chip(S.seat === 0 ? c1 : c0, S.lost ? 'Хозяин не на связи' : 'Хозяин на связи', !S.lost));
    }

    const invite = $('invite');
    invite.hidden = !(S.role === 'host' && !(S.guest && S.guest.open));
    if (S.role === 'host') {
      $('inviteCode').textContent = S.code;
      $('inviteLink').value = location.origin + location.pathname + '#' + S.code;
    }
    $('rematch').hidden = !ctx.v.over;
    $('reconnect').hidden = !(S.role === 'guest' && S.lost);
  }

  /* ---------- события ---------- */
  $('home').addEventListener('click', leave);
  $('leave').addEventListener('click', leave);
  $('rematch').addEventListener('click', () => {
    if (!S) return;
    if (S.role === 'local') { S.state = G[S.gameId].init(S.state); R.reset(); refresh(); }
    else if (S.role === 'host') restart();
    else if (S.conn && S.conn.open) S.conn.send({ t: 'rematch' });
  });
  $('hideBtn').addEventListener('click', () => {
    if (!S) return;
    if (S.role === 'host') hideCards(hostSeat());
    else if (S.conn && S.conn.open) S.conn.send({ t: 'hide' });
  });
  $('reconnect').addEventListener('click', () => { if (S && S.role === 'guest') join(S.code); });
  $('copyLink').addEventListener('click', () => {
    const inp = $('inviteLink');
    const done = () => toast('Ссылка скопирована');
    const manual = () => { inp.focus(); inp.select(); toast('Нажмите Ctrl+C, чтобы скопировать'); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(inp.value).then(done, manual);
    else manual();
  });
  $('joinForm').addEventListener('submit', (e) => { e.preventDefault(); join($('joinCode').value); });
  $('joinCode').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });

  buildLobby();
  const m = location.hash.match(/^#([A-Za-z0-9]{5})$/);
  if (m) { $('joinCode').value = m[1].toUpperCase(); join(m[1]); }
})();
