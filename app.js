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
  const LOCAL_OK = ['ttt', 'c4', 'reversi', 'checkers'];
  const HOST = 0, GUEST = 1;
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
  function buildLobby() {
    const box = $('games');
    G.order.forEach((id) => {
      const g = G[id];
      const acts = h('div', { class: 'acts' },
        h('button', { class: 'btn primary', type: 'button', onclick: () => startHost(id) }, 'Создать стол'));
      if (LOCAL_OK.includes(id)) acts.append(h('button', { class: 'btn', type: 'button', onclick: () => startLocal(id) }, 'За одним устройством'));
      box.append(h('article', { class: 'game' }, h('div', { class: 'ico' }, R.icon(id)), h('div', null, h('h3', null, g.title), h('p', null, g.blurb)), acts));
    });
  }

  function showLobby(err) {
    $('lobby').hidden = false; $('room').hidden = true;
    const e = $('joinErr');
    e.hidden = !err; e.textContent = err || '';
  }
  function showRoom() { $('lobby').hidden = true; $('room').hidden = false; window.scrollTo(0, 0); }

  function leave() {
    if (S && S.peer) { try { S.peer.destroy(); } catch (e) { /* ignore */ } }
    S = null; R.reset();
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    showLobby();
  }
  function fail(msg) {
    if (S && S.peer) { try { S.peer.destroy(); } catch (e) { /* ignore */ } }
    S = null; R.reset();
    showLobby(msg);
  }

  /* ---------- одно устройство ---------- */
  function startLocal(id) {
    S = { role: 'local', gameId: id, state: G[id].init() };
    R.reset(); showRoom(); refresh();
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
    };
    R.reset();
    peer.on('open', () => { if (S !== s) return; s.ready = true; showRoom(); refresh(); });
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
    M.after(S.gameId, S.state, seat);
    pushHist(snap);
    commit();
    return null;
  }

  function restart() {
    S.state = G[S.gameId].init();
    S.hist = [];
    R.reset();
    commit();
  }

  function commit() { refresh(); sendGuest(); sendAdmins(); }

  function sendGuest() {
    if (!S.guest || !S.guest.open) return;
    S.guest.send({ t: 'state', seat: GUEST, v: M.view(S.gameId, S.state, GUEST, S.mods, { announce: S.announce }) });
  }

  function hostData(conn, d) {
    if (!d || typeof d !== 'object') return;
    switch (d.t) {
      case 'join':
        if (S.guest && S.guest.open && S.guest !== conn) { conn.send({ t: 'full' }); setTimeout(() => conn.close(), 300); return; }
        S.guest = conn;
        conn.send({ t: 'hello', game: S.gameId, seat: GUEST });
        toast('Соперник подключился');
        commit();
        break;
      case 'move': {
        if (conn !== S.guest) return;
        const e = hostMove(GUEST, d.m);
        if (e) conn.send({ t: 'err', e });
        break;
      }
      case 'rematch':
        if (conn === S.guest && S.state.over) restart();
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
      mods: S.mods, announce: S.announce, canUndo: S.hist.length > 0,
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
        const snap = snapshot();
        err = M.run(S.gameId, S.state, d.id, n.params);
        if (err) S.state = JSON.parse(snap); else pushHist(snap);
        break;
      }
      case 'announce': S.announce = !!d.on; break;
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
  }

  /* ---------- отрисовка комнаты ---------- */
  function send(m) {
    if (!S) return;
    if (S.role === 'local') {
      const e = G[S.gameId].move(S.state, S.state.turn, m);
      if (e) toast(e);
      refresh();
    } else if (S.role === 'host') {
      const e = hostMove(HOST, m);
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
    if (S.role === 'host') return { game: g, v: M.view(S.gameId, S.state, HOST, S.mods, { announce: S.announce }), seat: HOST };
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
      seats.append(chip(c0, 'Вы: ' + L[0], true), chip(c1, on ? 'Соперник: ' + L[1] : 'Ждём соперника', on));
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
    if (S.role === 'local') { S.state = G[S.gameId].init(); R.reset(); refresh(); }
    else if (S.role === 'host') restart();
    else if (S.conn && S.conn.open) S.conn.send({ t: 'rematch' });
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
