/* Ortak oyun kabuğu: menü, kurulum, oda, duraklatma, sonuç, ayarlar, başarımlar ve ana döngü. Oyuna özgü her şey window.GAME içindedir. */
(async function () {
  'use strict';
  const K = window.K, GAME = window.GAME, G = window.CaYaGame, { $, el, clear } = K;
  const AVATAR = 'assets/img/avatar.png';
  await G.init({ languages: { default: 'tr', supported: ['tr', 'en'], files: 'locales/{lang}.json' } });
  const t = (k, v) => G.t(k, v);

  const show = (name) => { ['boot', 'nogl', 'menu', 'setup', 'room'].forEach((s) => { $(s).hidden = s !== name; }); $('hud').hidden = name !== 'game'; document.documentElement.dataset.screen = name; input && (input.enabled = name === 'game'); if (stage) { const k = name === 'menu' || name === 'setup' ? 0.17 : 0; if (stage.shift !== k) { stage.shift = k; stage.resize(); } } };
  let input = null;
  if (!K.webglOk()) { G.i18n.apply(); show('nogl'); G.ready(); return; }

  // ------------------------------------------------------------------ kayıt
  const mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const small = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const settings = Object.assign({ vol: 70, shake: 60, reduced: Boolean(mq && mq.matches), names: true, quality: small ? 'medium' : 'high', look: 0, cfg: {} }, G.storage.get('settings', {}) || {});
  const saveSettings = () => { G.storage.set('settings', settings).catch(() => {}); };
  const stats = Object.assign({}, GAME.stats);
  try { const s = await G.save.load('stats'); if (s && s.data) Object.assign(stats, s.data); } catch (e) { /* ilk açılış */ }
  const saveStats = () => { G.save.store('stats', stats).catch(() => {}); };
  const unlocked = {};
  try { const a = await G.achievements.list(); ((a && a.unlocked) || []).forEach((x) => { unlocked[x.id] = true; }); } catch (e) { /* */ }

  // ------------------------------------------------------------------ sahne, ses, giriş
  const canvas = $('game');
  const stage = new K.Stage(canvas, $('labels'), { quality: settings.quality, shake: settings.shake / 100, reduced: settings.reduced, names: settings.names });
  const sound = new K.Sound(GAME.sounds); sound.setVolume(settings.vol / 100);
  const click = () => { sound.unlock(); sound.play('click'); };
  document.addEventListener('pointerdown', () => sound.unlock());
  input = new K.Input(canvas, $('touch'), GAME.buttons, {
    binds: settings.binds, keys: GAME.keys,
    unlock: () => sound.unlock(),
    key: (c) => {
      if (c === 'Escape' || c === 'KeyP') { if (openOverlays().length) closeOverlays(); else if (session) togglePause(); return false; }
      if (session && GAME.key && GAME.key(app, c)) return false;
      return true;
    },
    pause: () => { if (session) togglePause(); },
    touchMode: (on) => { document.documentElement.classList.toggle('touch', on); $('touch').hidden = !on || !session; },
  });
  window.addEventListener('resize', () => stage.resize());

  let session = null, net = null, paused = false, meta = {}, ended = false, view = null, attract = null, waiting = false;

  // ------------------------------------------------------------------ küçük arayüz işleri
  const overlaysAll = ['settings', 'help', 'progress', 'extra'];
  const openOverlays = () => overlaysAll.filter((o) => !$(o).hidden);
  const closeOverlays = () => overlaysAll.forEach((o) => { $(o).hidden = true; });
  document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => { click(); b.closest('.overlay').hidden = true; }));
  document.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => { click(); show('menu'); }));
  let toastT = 0;
  const toast = (m) => { const n = $('toast'); n.textContent = m; n.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { n.hidden = true; }, 2800); };
  let bannerT = 0;
  const banner = (text, sub, ms) => { const b = clear($('hud-banner')); b.append(el('b', { text })); if (sub) b.append(el('small', { text: sub })); b.hidden = false; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); clearTimeout(bannerT); bannerT = setTimeout(() => { b.hidden = true; }, ms || 1600); };
  const feed = (kids) => { const ul = $('hud-feed'), li = el('li', {}, kids); ul.prepend(li); while (ul.children.length > 5) ul.lastChild.remove(); setTimeout(() => { li.classList.add('fade'); setTimeout(() => li.remove(), 600); }, 4500); };
  const nameOf = (p) => (p ? p.name || t(p.bot ? 'bot' : 'guest') : '');
  const segment = (box, items, cur, pick) => { clear(box); items.forEach((i) => box.append(el('button', { type: 'button', class: 'seg-btn' + (i.id === cur ? ' on' : ''), 'aria-pressed': String(i.id === cur), text: i.label, disabled: i.disabled, on: { click: () => { click(); pick(i.id); } } }))); };

  // ------------------------------------------------------------------ dil, oyuncu kartı
  const langSel = $('lang');
  G.i18n.languages.forEach((l) => langSel.append(el('option', { value: l, text: G.i18n.name(l) })));
  langSel.value = G.i18n.lang; langSel.addEventListener('change', () => G.i18n.set(langSel.value));
  G.on('lang', () => { langSel.value = G.i18n.lang; G.i18n.apply(); renderAll(); });
  const myName = () => G.player.name || t('you');
  function renderMe() {
    $('me-name').textContent = myName(); $('me-avatar').src = G.player.avatarOr(AVATAR); $('me-stats').textContent = GAME.statLine(app);
    $('sign-in').hidden = G.player.signedIn || G.env !== 'hub'; $('guest-name').hidden = G.player.signedIn;
    if (!G.player.signedIn && document.activeElement !== $('name-input')) $('name-input').value = G.player.name || '';
    renderLooks($('looks'), $('look-hint'));
  }
  $('sign-in').addEventListener('click', (e) => { e.preventDefault(); G.ui.signIn(); });
  $('name-save').addEventListener('click', () => { G.player.setName($('name-input').value).then(() => { toast(t('toast.nameSaved')); renderMe(); }, () => toast(t('toast.nameBad'))); });
  G.on('player', renderMe);

  const lookOpen = (i) => { const n = GAME.looks[i].need; return !n || (stats[n[0]] || 0) >= n[1]; };
  function renderLooks(box, hint) {
    clear(box); if (!lookOpen(settings.look)) settings.look = 0; if (GAME.onLook) GAME.onLook(settings.look);
    GAME.looks.forEach((l, i) => {
      const open = lookOpen(i), label = t('look.' + i);
      box.append(el('button', { type: 'button', class: 'look' + (i === settings.look ? ' on' : ''), 'aria-label': label, 'aria-pressed': String(i === settings.look), title: open ? label : label + ': ' + t('look.need.' + l.need[0], { n: l.need[1] }), disabled: !open, on: { click: () => { click(); settings.look = i; saveSettings(); if (net) net.setMy('skin', i); renderLooks(box, hint); } } }, [l.img ? el('img', { src: l.img, alt: '', width: 48, height: 48, draggable: 'false' }) : el('i', { style: { background: l.css } })]));
    });
    if (hint) { const next = GAME.looks.findIndex((l, i) => !lookOpen(i)); hint.textContent = next < 0 ? '' : t('look.next', { name: t('look.' + next), need: t('look.need.' + GAME.looks[next].need[0], { n: GAME.looks[next].need[1] }) }); }
  }

  // ------------------------------------------------------------------ maç seçenekleri (kurulum ve oda aynı tanımdan)
  function renderOptions(box, cfg, online, enabled, change) {
    clear(box);
    for (const o of GAME.options) {
      if (o.show && !o.show(cfg, online)) continue;
      const wrap = el('div', { class: 'opt' }, [el('h4', { text: t('opt.' + o.id) })]), lab = (v) => (o.label ? o.label(app, v) : t(`opt.${o.id}.${v}`));
      if (o.type === 'select') {
        const s = el('select', { disabled: !enabled, 'aria-label': t('opt.' + o.id) }, o.values.map((v) => el('option', { value: String(v), text: lab(v) }))); s.value = String(cfg[o.id]);
        s.addEventListener('change', () => change({ [o.id]: o.values.find((v) => String(v) === s.value) })); wrap.append(s);
      } else { const seg = el('div', { class: 'seg' }); segment(seg, o.values.map((v) => ({ id: v, label: lab(v), disabled: !enabled })), cfg[o.id], (v) => change({ [o.id]: v })); wrap.append(seg); }
      if (o.desc) wrap.append(el('p', { class: 'hint', text: t(`opt.${o.id}.${cfg[o.id]}.desc`) }));
      box.append(wrap);
    }
  }
  let soloCfg = GAME.normalize(settings.cfg || {});
  function renderSetup() { $('setup-title').textContent = t('menu.solo'); renderOptions($('setup-body'), soloCfg, false, true, (p) => { soloCfg = GAME.normalize(Object.assign({}, soloCfg, p)); settings.cfg = soloCfg; saveSettings(); renderSetup(); }); }
  $('start-single').addEventListener('click', () => { click(); startLocal(soloCfg, { kind: 'solo' }); });

  // ------------------------------------------------------------------ menü
  const TILES = { solo: () => { renderSetup(); show('setup'); }, online: () => goOnline(), help: () => { renderHelp(); $('help').hidden = false; }, progress: () => { renderProgress(); $('progress').hidden = false; }, settings: () => { renderSettings(); $('settings').hidden = false; } };
  function renderTiles() {
    const box = clear($('tiles'));
    ['solo', 'online'].concat(GAME.tiles.map((x) => x.id), ['help', 'progress', 'settings']).forEach((id, i) => {
      const own = GAME.tiles.find((x) => x.id === id);
      box.append(el('button', { type: 'button', class: 'tile' + (i === 0 ? ' primary' : ''), 'data-go': id, on: { click: () => { click(); if (own) own.run(app); else TILES[id](); } } }, [el('b', { text: t('menu.' + id) }), el('small', { text: t('menu.' + id + 'Hint') })]));
    });
  }
  function renderSettings() {
    $('set-vol').value = settings.vol; $('set-shake').value = settings.shake; $('set-reduced').checked = settings.reduced; $('set-names').checked = settings.names; $('set-quality').value = settings.quality;
    const x = clear($('set-extra')); if (GAME.settingsExtra) GAME.settingsExtra(app, x);
  }
  const bind = (id, key, get) => $(id).addEventListener('input', () => {
    settings[key] = get($(id)); saveSettings(); sound.setVolume(settings.vol / 100);
    Object.assign(stage.opts, { shake: settings.shake / 100, reduced: settings.reduced, names: settings.names }); if (key === 'quality') stage.setQuality(settings.quality);
  });
  bind('set-vol', 'vol', (n) => +n.value); bind('set-shake', 'shake', (n) => +n.value); bind('set-reduced', 'reduced', (n) => n.checked); bind('set-names', 'names', (n) => n.checked); bind('set-quality', 'quality', (n) => n.value);
  function renderHelp() { const b = clear($('help-body')); GAME.help(app).forEach(([h, items]) => b.append(el('h3', { text: h }), el('ul', {}, items.map((x) => el('li', { text: x }))))); }
  let boardSel = GAME.boards[0].id;
  function renderProgress() {
    segment($('board-seg'), GAME.boards.map((b) => ({ id: b.id, label: t('lb.' + b.id) })), boardSel, (b) => { boardSel = b; renderProgress(); });
    const B = GAME.boards.find((b) => b.id === boardSel), fmt = B.fmt || ((n) => G.i18n.number(n)), list = clear($('top-list')), sel = boardSel;
    list.append(el('li', { class: 'muted', text: t('progress.loading') }));
    const empty = (local) => { clear(list).append(el('li', { class: 'muted', text: local && B.mine(stats) ? t('progress.localOnly', { n: fmt(B.mine(stats)) }) : t('progress.empty') })); };
    G.scores.top(sel, { limit: 10 }).then((r) => {
      if (sel !== boardSel) return; const rows = (r && r.top) || []; if (!rows.length) { empty(r && r.local); return; } clear(list);
      rows.forEach((w) => list.append(el('li', {}, [el('span', { class: 'rank', text: String(w.rank) }), el('img', { src: w.avatar || AVATAR, alt: '', width: 24, height: 24 }), el('span', { class: 'nm', text: w.name || t('guest') }), el('b', { text: fmt(w.score) })])));
      if (r.me && r.me.rank > 10) list.append(el('li', { class: 'me' }, [el('span', { class: 'rank', text: String(r.me.rank) }), el('span', { class: 'nm', text: t('you') }), el('b', { text: fmt(r.me.score) })]));
    }).catch(() => empty(false));
    const bl = clear($('badge-list'));
    GAME.achievements.forEach((id) => { const on = Boolean(unlocked[id]); bl.append(el('li', { class: on ? 'on' : '' }, [el('span', { class: 'badge-ico', 'aria-hidden': 'true', text: on ? '★' : '☆' }), el('div', {}, [el('b', { text: t('ach.' + id) }), el('small', { text: t('ach.' + id + '.desc') })])])); });
  }

  // ------------------------------------------------------------------ maç
  function startLocal(cfg, m) {
    meta = Object.assign({ kind: 'solo', cfg }, m);
    const sim = GAME.createSim(Object.assign({}, cfg, { seed: cfg.seed || (Date.now() & 0x7fffffff) || 1 }), true);
    const n = K.clamp((m && m.locals) || (meta.kind === 'solo' && cfg.locals) || 1, 1, GAME.localMax || 1), mes = [];
    for (let i = 0; i < n; i++) { const pid = i ? 'p' + (i + 1) : 'me'; mes.push(pid); sim.addPlayer({ pid, name: i ? t('local.player', { n: i + 1 }) : myName(), skin: i ? (settings.look + i) % (GAME.localLooks || GAME.looks.length) : settings.look, team: GAME.localTeam ? GAME.localTeam(i, cfg) : 0 }); }
    sim.begin(); input.locals = n; session = new K.LocalSession(sim, 'me', mes); beginView();
  }
  function beginView() {
    attract = null; paused = false; ended = false; waiting = false; closeOverlays(); $('pause').hidden = $('results').hidden = $('hud-note').hidden = $('hud-banner').hidden = true;
    clear($('hud-feed')); clear($('hud-top')); clear($('hud-bottom')); input.reset(); show('game');
    $('touch').hidden = !document.documentElement.classList.contains('touch');
    if (session.kind === 'net') input.locals = 1; stage.split(1); view = new GAME.View(stage, app); view.setSim(session.sim, session.me, session.mes || [session.me]); stage.resize(); hudT = 0; if (document.activeElement) document.activeElement.blur();
  }
  function endSession(menu) {
    session = null; paused = false; input.locals = 1; $('pause').hidden = $('results').hidden = true; sound.quiet(); $('touch').hidden = true;
    if (menu) { renderMe(); show('menu'); startAttract(); }
  }
  function togglePause() {
    if (!session || !$('results').hidden) return;
    paused = !paused; $('pause').hidden = !paused; input.reset(); if (paused) sound.quiet();
    $('pause-hint').textContent = session.kind === 'net' ? t('pause.online') : ''; $('pause-restart').hidden = session.kind === 'net';
    const ul = clear($('pause-players')); if (session.kind === 'net') G.rooms.players.forEach((p) => ul.append(playerRow(p)));
  }
  $('pause-btn').addEventListener('click', () => { click(); togglePause(); });
  $('pause-resume').addEventListener('click', () => { click(); togglePause(); });
  $('pause-restart').addEventListener('click', () => { click(); startLocal(meta.cfg, meta); });
  $('pause-settings').addEventListener('click', () => { click(); TILES.settings(); });
  $('pause-help').addEventListener('click', () => { click(); TILES.help(); });
  const quit = () => { if (session && session.kind === 'net') leaveRoom(); else { const x = meta.onQuit; endSession(true); if (x) x(); } };
  $('pause-quit').addEventListener('click', () => { click(); quit(); });
  document.addEventListener('visibilitychange', () => { input.reset(); if (document.hidden) { sound.quiet(); if (session && session.kind === 'local' && !paused && !ended) togglePause(); } last = performance.now(); });

  const fresh = [];
  function unlock(id) { if (unlocked[id] || !GAME.achievements.includes(id)) return; unlocked[id] = true; fresh.push(id); G.achievements.unlock(id).catch(() => {}); }
  const submit = (b, v) => { if (v > 0) G.scores.submit(b, Math.round(v)).catch(() => {}); };
  function onEnd() {
    if (ended || !session) return; ended = true;
    const online = session.kind === 'net', me = session.sim.players.find((p) => p.pid === session.me), s = session;
    fresh.length = 0;
    const res = GAME.onEnd(app, session.sim, me, online); saveStats();
    if (res.won !== undefined) sound.play(res.won ? 'win' : 'lose');
    setTimeout(() => { if (session === s && ended) showResults(res, online); }, res.delay || 1500);
  }
  function showResults(res, online) {
    $('res-title').textContent = res.title; $('res-sub').textContent = [res.sub, online && !net.isHost ? t('results.waitHost') : ''].filter(Boolean).join(' · ');
    const tb = clear($('res-table')); tb.append(el('tr', {}, [''].concat(res.head).map((h) => el('th', { text: h }))));
    res.rows.forEach((r) => tb.append(el('tr', { class: r.me ? 'me' : '' }, [el('td', {}, [el('i', { class: 'dot', style: { background: r.color } })])].concat(r.cells.map((c, i) => el('td', {}, [String(c), i === 0 && online && !r.bot && r.pid !== session.me ? reportBtn(r.pid, r.cells[0]) : null]))))));
    const ul = clear($('res-unlocks')); fresh.forEach((id) => ul.append(el('li', {}, [el('b', { text: '★ ' + t('ach.' + id) }), el('small', { text: t('ach.' + id + '.desc') })]))); if (fresh.length) sound.play('ach');
    const host = online && net.isHost;
    $('res-again').hidden = online && !host; $('res-again').textContent = res.nextLabel && !online ? res.nextLabel : t('results.again'); $('res-again').onclick = () => { click(); if (online) { if (net && net.isHost) startNet(); } else if (res.next) res.next(); else startLocal(meta.cfg, meta); };
    $('res-lobby').hidden = !host; $('res-menu').textContent = online ? t('room.leave') : t('results.menu'); $('results').hidden = false;
  }
  $('res-lobby').addEventListener('click', () => { click(); if (net) net.toLobby(); });
  $('res-menu').addEventListener('click', () => { click(); quit(); });

  // ------------------------------------------------------------------ çevrimiçi
  async function goOnline() {
    if (G.env === 'offline') { toast(t('toast.offline')); return; }
    const typed = ($('name-input').value || '').trim();
    if (!G.player.signedIn && !G.player.name && typed.length >= 2) { try { await G.player.setName(typed); } catch (e) { /* */ } }
    try { if (!G.rooms.inRoom) await G.rooms.openLobby(); if (G.rooms.inRoom && !net) enterRoom(); } catch (e) { if (!e || e.code !== 'CANCELLED') toast(t('toast.roomFail')); }
  }
  const dropNet = (msg) => { if (!net) return; net.dispose(); net = null; endSession(true); if (msg) toast(t(msg)); };
  G.on('room', () => { if (!net) enterRoom(); });
  G.on('room-closed', () => dropNet('toast.roomClosed'));
  G.on('kicked', () => dropNet('toast.kicked'));
  function enterRoom() {
    if (session) endSession(false);
    closeOverlays();
    net = new K.Net(G, GAME, {
      lobby: () => { if (!$('room').hidden) renderRoom(); },
      phase: (ph) => { if (ph === 'lobby') { endSession(false); if (!attract) startAttract(); show('room'); renderRoom(); } else if (ph === 'playing' && !net.sim) waiting = true; },
      sim: () => { meta = { kind: 'net', cfg: net.cfg }; session = net; beginView(); },
      host: () => { renderRoom(); },
      conn: (d) => { if (d.player.id !== G.rooms.me) toast(t(d.off ? 'toast.disconnected' : 'toast.reconnected', { name: d.player.name || t('guest') })); },
      start: () => startNet(),
    });
    show('room'); net.enter();
    net.setMy('skin', settings.look); if (net.playerState(G.rooms.me).ready === undefined) net.setMy('ready', false);
    renderRoom(); if (net.phase !== 'lobby' && !net.isHost) toast(t('toast.joining'));
  }
  function startNet() { if (!net || !net.startMatch()) { renderRoom(); return; } meta = { kind: 'net', cfg: net.cfg }; session = net; beginView(); }
  function leaveRoom() { const n = net; net = null; if (n) n.leave(); endSession(true); }
  $('room-leave').addEventListener('click', () => { click(); leaveRoom(); });
  $('room-start').addEventListener('click', () => { click(); startNet(); });
  $('room-ready').addEventListener('click', () => { if (!net) return; click(); const r = !net.playerState(G.rooms.me).ready; net.setMy('ready', r); if (G.rooms.ready) G.rooms.ready(r).catch(() => {}); });
  $('room-invite').addEventListener('click', () => {
    const link = `https://game.cayadev.com/${G.i18n.lang}/play/${(G.game && G.game.slug) || GAME.slug}?room=${G.rooms.code || ''}`;
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(() => toast(t('toast.copied')), () => toast(link)); else toast(link);
  });
  const reportBtn = (pid, name) => el('button', { type: 'button', class: 'btn-report', 'aria-label': t('room.reportPlayer', { name }), text: t('room.report'), on: { click: () => G.rooms.report(pid).catch((e) => { if (e && e.code !== 'CANCELLED') toast(t('toast.reportFail')); }) } });
  function playerRow(p) {
    const me = p.id === G.rooms.me, ps = net.playerState(p.id), nm = p.name || t('guest'), teams = GAME.teams && GAME.teams(net.cfg);
    return el('li', { class: (me ? 'me ' : '') + (p.connected === false ? 'off' : '') }, [
      el('img', { src: p.avatar || AVATAR, alt: '', width: 32, height: 32 }), el('span', { class: 'nm', text: nm + (me ? ` (${t('you')})` : '') }),
      teams ? el('small', { text: t(ps.team === 0 ? 'team.0' : ps.team === 1 ? 'team.1' : 'team.auto') }) : null,
      p.id === G.rooms.hostId ? el('span', { class: 'pill', text: t('room.host') }) : el('span', { class: 'pill ' + (ps.ready ? 'ok' : ''), text: t(ps.ready ? 'room.isReady' : 'room.notReady') }),
      p.connected === false ? el('span', { class: 'pill off', text: t('room.disconnected') }) : null, me ? null : reportBtn(p.id, nm)]);
  }
  function renderRoom() {
    if (!net || !G.rooms.inRoom) return;
    const host = net.isHost, my = net.playerState(G.rooms.me), teams = GAME.teams && GAME.teams(net.cfg);
    $('room-code').textContent = G.rooms.code || ''; const ul = clear($('room-players')); G.rooms.players.forEach((p) => ul.append(playerRow(p)));
    $('team-pick').hidden = !teams;
    segment($('team-seg'), [{ id: 'auto', label: t('team.auto') }, { id: 0, label: t('team.0') }, { id: 1, label: t('team.1') }], my.team === 0 || my.team === 1 ? my.team : 'auto', (id) => net.setMy('team', id === 'auto' ? null : id));
    renderLooks($('room-looks')); renderOptions($('room-opts'), net.cfg, true, host, (p) => net.setCfg(p));
    const ok = net.allReady();
    $('room-host-hint').textContent = net.phase !== 'lobby' ? t('room.inProgress') : host ? t(ok ? 'room.hostHint' : 'room.allReady') : t('room.guestHint');
    $('room-ready').hidden = host; $('room-ready').textContent = t(my.ready ? 'room.unready' : 'room.ready'); $('room-start').hidden = !host; $('room-start').disabled = !ok;
  }

  // ------------------------------------------------------------------ menü arkasında oynayan botlar
  function startAttract() { const sim = GAME.attract(); attract = new K.LocalSession(sim, null); stage.split(1); view = new GAME.View(stage, app); view.setSim(sim, null, []); }

  // ------------------------------------------------------------------ ana döngü
  let last = performance.now(), hudT = 0;
  function tick(now, draw) {
    const dt = K.clamp((now - last) / 1000, 0, draw ? 0.1 : 0.5); last = now;
    if (session && session.sim) {
      const live = !paused && !openOverlays().length, none = { x: 0, z: 0, b: 0 }, many = session.mes && session.mes.length > 1, raws = many ? (live ? input.readLocal(session.mes.length) : session.mes.map(() => none)) : [live ? input.read() : none];
      const turned = raws.map((r, i) => { if (!r.x && !r.z) return r; const y = view.yaw(i), c = Math.cos(y), s = Math.sin(y); return { x: r.x * c - r.z * s, z: r.x * s + r.z * c, b: r.b }; }), raw = many ? turned : turned[0];
      const ev = paused && session.kind === 'local' ? [] : session.update(dt, raw), sim = session.sim, me = sim.players.find((p) => p.pid === session.me);
      if (view.sim !== sim) view.setSim(sim, session.me, session.mes || [session.me]);
      for (const e of ev) { GAME.onEvent(app, e, me, sim); if (view.event) view.event(e, me); }
      if (sim.phase === 'end' && !ended) onEnd();
      if (!session || !draw) return;
      if ((hudT -= dt) <= 0) { hudT = 0.08; GAME.hud(app, sim, me); if (session.stalled) app.note(t('hud.stalled')); }
      view.render(paused && session.kind === 'local' ? 0 : dt, me);
    } else if (attract && draw) { for (const e of attract.update(dt, {}) || []) if (view.event) view.event(e, null); view.render(dt, null); if (attract.sim.phase === 'end') startAttract(); }
  }
  const frame = (now) => { requestAnimationFrame(frame); tick(now, true); };
  // Sekme gizliyken rAF durur; host ise maç herkes için donmasın diye bir işçi zamanlayıcısı sürdürür.
  const beat = () => { if (document.hidden && net && net.isHost && net.sim) tick(performance.now(), false); };
  try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),50)'], { type: 'text/javascript' }))); w.onmessage = beat; } catch (e) { setInterval(beat, 250); }

  const app = {
    G, t, stage, sound, input, settings, saveSettings, stats, saveStats, unlocked, unlock, submit, banner, feed, nameOf, toast, show, startLocal, endSession, click,
    get session() { return session; }, get net() { return net; }, get meta() { return meta; }, get view() { return view; },
    note(text) { const n = $('hud-note'); if (!text) { n.hidden = true; return; } n.hidden = false; if (n.textContent !== text) n.textContent = text; },
    extra(title, fill) { $('extra-title').textContent = title; fill(clear($('extra-body'))); $('extra').hidden = false; }, closeExtra() { $('extra').hidden = true; },
  };
  function renderAll() { renderMe(); renderTiles(); if (!$('setup').hidden) renderSetup(); if (!$('room').hidden) renderRoom(); if (!$('help').hidden) renderHelp(); if (!$('progress').hidden) renderProgress(); $('extra').hidden = true; }
  window.APP = app;
  G.i18n.apply(); renderAll(); renderSettings(); stage.resize();
  startAttract(); if (G.rooms.inRoom) { if (!net) enterRoom(); } else show('menu');
  G.ready(); requestAnimationFrame(frame);
})().catch((e) => { console.error(e); });
