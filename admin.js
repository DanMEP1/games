/* Админка: подключается к столу по коду, проверяет пароль и отправляет хозяину команды. */
(function () {
  'use strict';
  const G = Games, M = Mods, R = Render, h = R.h;
  const CFG = window.CONFIG || {};
  const PREFIX = CFG.PEER_PREFIX || 'igrovoy-stol-';
  const $ = (id) => document.getElementById(id);

  let peer = null, conn = null, hash = '', built = false, authed = false, gameId = null;
  let toastTimer = 0;

  function toast(t) {
    const el = $('toast');
    el.textContent = t; el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 3000);
  }
  function loginError(msg) {
    const e = $('aErr');
    e.hidden = !msg; e.textContent = msg || '';
    $('aGo').disabled = false;
  }

  function reset(msg) {
    try { if (peer) peer.destroy(); } catch (e) { /* ignore */ }
    peer = null; conn = null; authed = false; built = false; gameId = null;
    $('login').hidden = false; $('panel').hidden = true; $('disconnect').hidden = true;
    $('aPersistent').replaceChildren(); $('aActions').replaceChildren();
    loginError(msg);
  }

  async function connect(codeRaw, pass) {
    const code = String(codeRaw || '').toUpperCase().trim();
    if (!/^[A-Z2-9]{5}$/.test(code)) { loginError('Код состоит из 5 букв и цифр'); return; }
    if (!pass) { loginError('Введите пароль'); return; }
    if (!window.Peer) { loginError('Не загрузилась сетевая библиотека. Обновите страницу.'); return; }
    if (!(window.crypto && crypto.subtle)) { loginError('Нужен защищённый адрес (https) или localhost.'); return; }
    $('aGo').disabled = true;
    loginError('');

    // Повторная попытка пароля по уже открытому соединению.
    if (conn && conn.open && !authed) { hash = await M.sha256(pass); conn.send({ t: 'admin-hello' }); return; }

    hash = await M.sha256(pass);
    try { if (peer) peer.destroy(); } catch (e) { /* ignore */ }
    const p = peer = new Peer(undefined, CFG.PEER_OPTIONS || {});
    const timer = setTimeout(() => { if (peer === p && !authed) reset('Стол ' + code + ' не отвечает. Проверьте код и что хозяин не закрыл страницу.'); }, 15000);
    p.on('open', () => {
      if (peer !== p) return;
      const c = conn = p.connect(PREFIX + code, { reliable: true });
      c.on('open', () => c.send({ t: 'admin-hello' }));
      c.on('data', (d) => { if (peer === p) onData(d, timer); });
      c.on('close', () => { if (peer === p) { clearTimeout(timer); reset(authed ? 'Стол закрыт или связь потеряна' : ''); } });
    });
    p.on('error', (err) => {
      if (peer !== p) return;
      clearTimeout(timer);
      reset(err.type === 'peer-unavailable' ? 'Стол ' + code + ' не найден. Проверьте код.' : 'Не удалось подключиться: ' + err.type);
    });
  }

  async function onData(d, timer) {
    if (!d || typeof d !== 'object') return;
    if (d.t === 'challenge') {
      const resp = await M.sha256(d.nonce + ':' + hash);
      conn.send({ t: 'admin-auth', resp });
    } else if (d.t === 'admin-fail') {
      clearTimeout(timer);
      if (d.retry) loginError(d.e); else reset(d.e);
    } else if (d.t === 'admin-ok') {
      clearTimeout(timer);
      authed = true;
      $('login').hidden = true; $('panel').hidden = false; $('disconnect').hidden = false;
      loginError('');
    } else if (d.t === 'admin-state') {
      update(d);
    } else if (d.t === 'admin-res') {
      toast(d.ok ? 'Готово' : d.err);
    }
  }

  const act = (msg) => { if (conn && conn.open) conn.send(Object.assign({ t: 'admin-act' }, msg)); else toast('Нет соединения'); };


  /* ---------- список открытых партий ---------- */
  const REG_ID = PREFIX + 'reg-' + String(CFG.ADMIN_HASH || '').slice(0, 12);
  const tables = new Map();
  let regPeer = null, savedPass = '';

  function ago(ms) {
    const s = Math.max(0, Math.round(ms / 1000));
    if (s < 60) return s + ' с';
    const m = Math.floor(s / 60);
    return m < 60 ? m + ' мин' : Math.floor(m / 60) + ' ч ' + (m % 60) + ' мин';
  }
  function renderTables() {
    const now = Date.now();
    tables.forEach((t, k) => { if (now - t.seen > 20000) tables.delete(k); });
    const rows = Array.from(tables.values()).sort((x, y) => y.since - x.since);
    $('tblEmpty').hidden = rows.length > 0;
    $('tblBody').replaceChildren(...rows.map((t) => {
      const go = h('button', { class: 'btn small primary', type: 'button' }, 'Открыть');
      go.addEventListener('click', () => { $('aCode').value = t.code; connect(t.code, savedPass); });
      return h('tr', null,
        h('td', null, t.title), h('td', { class: 'mono' }, t.code),
        h('td', null, t.guest ? '2 из 2' : '1 из 2 (ждёт соперника)'),
        h('td', null, t.over ? 'партия окончена' : 'идёт'),
        h('td', null, String(t.mods)), h('td', null, ago(now - t.since)), h('td', null, go));
    }));
  }
  function startRegistry(pass) {
    if (regPeer) return;
    savedPass = pass;
    const p = regPeer = new Peer(REG_ID, CFG.PEER_OPTIONS || {});
    p.on('connection', (c) => {
      c.on('data', (d) => {
        if (!d || d.t !== 'reg' || !/^[A-Z2-9]{5}$/.test(String(d.code)) || !G[d.gameId]) return;
        tables.set(d.code, { code: d.code, title: G[d.gameId].title, guest: !!d.guest, over: !!d.over, mods: Math.max(0, Math.min(99, Number(d.mods) || 0)), since: Number(d.since) || Date.now(), seen: Date.now() });
        renderTables();
      });
    });
    p.on('error', (err) => {
      if (err.type === 'unavailable-id') { listError('Список уже открыт в другой вкладке или окне. Закройте её и обновите эту страницу.'); try { p.destroy(); } catch (e) { /* ignore */ } regPeer = null; $('tblWrap').hidden = true; }
    });
    $('tblWrap').hidden = false;
    setInterval(renderTables, 2000);
  }
  function listError(msg) { const e = $('lErr'); e.hidden = !msg; e.textContent = msg || ''; }
  $('listForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const pass = $('lPass').value;
    if (!pass) { listError('Введите пароль'); return; }
    if (!window.Peer) { listError('Не загрузилась сетевая библиотека. Обновите страницу.'); return; }
    if (!(window.crypto && crypto.subtle)) { listError('Нужен защищённый адрес (https) или localhost.'); return; }
    if (!CFG.ADMIN_HASH || (await M.sha256(pass)) !== CFG.ADMIN_HASH) { listError('Неверный пароль'); return; }
    listError('');
    startRegistry(pass);
  });

  /* ---------- панель ---------- */
  function fieldFor(p, game) {
    const id = 'f' + Math.random().toString(36).slice(2, 8);
    let ctrl;
    if (p.type === 'seat') {
      ctrl = h('select', { id }, R.labels(game).map((l, i) => h('option', { value: i }, l)));
    } else if (p.type === 'text') {
      ctrl = h('input', { id, type: 'text', maxlength: p.max, placeholder: 'Сообщение', autocomplete: 'off' });
    } else if (p.type === 'num') {
      ctrl = h('input', { id, type: 'number', min: p.min, max: p.max, value: p.min, inputmode: 'numeric' });
    } else {
      ctrl = h('select', { id }, p.options.map(([v, l]) => h('option', { value: v }, l)));
    }
    return { ctrl, el: h('div', { class: 'fld' }, h('label', { for: id }, p.label), ctrl) };
  }

  function card(def, game) {
    const fields = def.params.map((p) => ({ p, f: fieldFor(p, game) }));
    const go = h('button', { class: 'btn primary small', type: 'button' }, def.kind === 'persistent' ? 'Включить' : 'Применить');
    go.addEventListener('click', () => {
      const params = {};
      fields.forEach(({ p, f }) => { params[p.key] = f.ctrl.value; });
      act(def.kind === 'persistent' ? { op: 'addmod', id: def.id, params } : { op: 'action', id: def.id, params });
    });
    return h('div', { class: 'modcard' }, h('h4', null, def.title), h('p', null, def.desc),
      fields.length ? h('div', { class: 'flds' }, fields.map((x) => x.f.el)) : null, go);
  }

  function build(gid) {
    const game = G[gid];
    const cat = M.catalog(gid).filter((d) => d.id !== 'undo');
    cat.filter((d) => d.kind === 'persistent').forEach((d) => $('aPersistent').append(card(d, game)));
    cat.filter((d) => d.kind === 'action').forEach((d) => $('aActions').append(card(d, game)));
    built = true;
  }

  function update(st) {
    if (!built || gameId !== st.gameId) { gameId = st.gameId; $('aPersistent').replaceChildren(); $('aActions').replaceChildren(); build(gameId); }
    const game = G[gameId];
    const L = R.labels(game);
    $('aTitle').textContent = st.title + ' · стол ' + st.code;
    const info = $('aInfo');
    info.replaceChildren(
      h('span', { class: 'chip' + (st.guest ? ' on' : '') }, h('b', { style: 'background:' + (st.guest ? 'var(--good)' : 'var(--muted)') }), st.guest ? 'Соперник на месте' : 'Соперника нет'));
    if (st.over) info.append(h('span', { class: 'chip' }, 'Партия окончена'));
    $('aUndo').disabled = !st.canUndo;
    $('aAnnounce').checked = !!st.announce;

    [0, 1].forEach((p) => {
      $('aH' + p).textContent = 'Глазами игрока: ' + L[p] + (p === (st.hostSeat || 0) ? ' (хозяин)' : ' (гость)');
      const ctx = { game, v: st.views[p], seat: p, readonly: true, local: false, send() {}, toast };
      R.draw($('aV' + p), ctx);
      $('aS' + p).textContent = R.status(ctx).text + (R.sub(ctx) ? '. ' + R.sub(ctx) : '');
    });

    const box = $('aActive');
    box.replaceChildren();
    if (!st.mods.length) box.append(h('p', { class: 'sub', style: 'margin:0' }, 'Ничего не включено. Выберите модификатор ниже.'));
    st.mods.forEach((m) => box.append(h('div', { class: 'activemod' },
      h('span', null, M.note(gameId, m)),
      h('button', { class: 'btn small', type: 'button', onclick: () => act({ op: 'rmmod', uid: m.uid }) }, 'Снять'))));
  }

  /* ---------- события ---------- */
  $('loginForm').addEventListener('submit', (e) => { e.preventDefault(); connect($('aCode').value, $('aPass').value); });
  $('aCode').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
  $('disconnect').addEventListener('click', () => reset(''));
  $('aUndo').addEventListener('click', () => act({ op: 'action', id: 'undo', params: {} }));
  $('aRestart').addEventListener('click', () => act({ op: 'restart' }));
  $('aSwap').addEventListener('click', () => act({ op: 'swap' }));
  $('aKick').addEventListener('click', () => act({ op: 'kick' }));
  $('aAnnounce').addEventListener('change', (e) => act({ op: 'announce', on: e.target.checked }));

  const m = location.hash.match(/^#([A-Za-z0-9]{5})$/);
  if (m) $('aCode').value = m[1].toUpperCase();
})();
