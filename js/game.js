/* Gol Arenası: seçenekler, gösterge, olaylar, kupa, sonuçlar, istatistik ve başarımlar. */
(function () {
  'use strict';
  const K = window.K, GOL = window.GOL, { $, el, clear, fmtTime } = K;
  const cssOf = (sim, t) => (t === 1 && sim.cfg.cup ? GOL.CLUBS[sim.cfg.cup.club].css : GOL.KITS[t].css);
  const teamName = (app, sim, t) => (t === 1 && sim.cfg.cup ? app.t('club.' + sim.cfg.cup.club) : app.t('team.' + t));
  const versus = (app, sim) => Boolean(app.session && app.session.mes && app.session.mes.length > 1 && sim.cfg.vs === 'against');
  const label = (app, p) => (p && p.gk ? app.t('keeper') : app.nameOf(p));

  // ------------------------------------------------------------------ maç boyunca tutulan küçük notlar
  let run = { sim: null };
  const track = (sim) => { if (run.sim !== sim) run = { sim, behind: 0, powers: new Set(), golden: false, swell: 0, hint: false, feints: 0 }; return run; };

  // ------------------------------------------------------------------ gösterge
  let hud = null;
  function buildHud(app, sim, me) {
    const mine = me ? me.team : 0, order = [mine, 1 - mine], two = app.session && app.session.mes && app.session.mes.length > 1, old = [$('cam-btn'), $('hud-p2'), $('hud-keys')];
    const side = order.map((t) => { const n = el('b', { class: 'ts', text: '0' }), ht = el('i'), hb = el('span', { class: 'gm-heat' }, [ht]), k = el('span', { class: 'gm-team' }, [hb, el('i', { class: 'dot', style: { background: cssOf(sim, t) } }), el('span', { text: teamName(app, sim, t) })]); return { t, n, k, ht, hb }; });
    const clock = el('b', { class: 'gm-clock' }), tag = el('small', { class: 'gm-tag' });
    clear($('hud-top')).append(el('div', { class: 'score-pill gm-score' }, [side[0].k, side[0].n, el('span', { class: 'gm-mid' }, [clock, tag]), side[1].n, side[1].k]));
    const panel = (pid, name) => { const st = el('i'), pw = el('i'), sweet = el('u', { style: { left: GOL.PERFECT[0] * 100 + '%', width: (GOL.PERFECT[1] - GOL.PERFECT[0]) * 100 + '%' } }), stB = el('div', { class: 'meter' }, [st]), pwB = el('div', { class: 'meter gm-pw' }, [sweet, pw]), chips = el('div', { class: 'gm-chips' }); return { pid, st, pw, stB, pwB, chips, key: '', keys: el('div', { class: 'gm-keys' }), kkey: null, caps: {}, box: el('div', { class: 'gm-panel' }, [chips, pwB, el('small', { text: name }), stB]) }; };
    const ps = two ? app.session.mes.map((pid, i) => panel(pid, app.t('local.player', { n: i + 1 }))) : [panel(app.session.me, app.t('hud.stamina'))], map = el('canvas', { class: 'gm-map', width: 260, height: 166 });
    old.forEach((n) => { if (n) n.remove(); }); clear($('hud-bottom')).append(el('div', { class: 'gm-wrap' }, [map, ps[0].box])); if (two) $('hud').append(el('div', { id: 'hud-p2', class: 'gm-p2' }, ps.slice(1).map((p) => p.box)));
    ps[0].keys.id = 'hud-keys'; if (two) ps.forEach((p) => { p.keys.id = ''; p.box.append(p.keys); }); else $('hud').append(ps[0].keys);
    if (!two) $('hud').append(el('button', { type: 'button', id: 'cam-btn', class: 'icon-btn cam-btn', 'aria-label': app.t('hud.camera'), title: app.t('hud.camera'), on: { click: () => toggleCam(app) } }, [el('span', { class: 'cam-ico' })]));
    document.documentElement.classList.toggle('cup-match', Boolean(sim.cfg.cup)); hud = { sim, lang: app.G.i18n.lang, team: mine, side, clock, tag, ps, map, two };
  }
  function drawMap(sim, me) {
    const c = hud.map.getContext('2d'), w = hud.map.width, h = hud.map.height, { L, W } = sim.P, k = Math.min((w - 20) / (2 * L), (h - 16) / (2 * W)), s = me && me.team === 1 ? -1 : 1;
    c.clearRect(0, 0, w, h); c.save(); c.translate(w / 2, h / 2); c.lineWidth = 2; c.strokeStyle = 'rgba(255,255,255,.45)'; c.fillStyle = 'rgba(10,20,16,.55)';
    c.beginPath(); c.roundRect(-L * k, -W * k, 2 * L * k, 2 * W * k, 4 * k); c.fill(); c.stroke(); c.beginPath(); c.moveTo(0, -W * k); c.lineTo(0, W * k); c.arc(0, 0, 3 * k, -Math.PI / 2, Math.PI * 1.5); c.stroke();
    for (const p of sim.players) { c.beginPath(); c.arc(p.x * k * s, p.z * k * s, p === me ? 9 : 6, 0, 7); c.fillStyle = cssOf(sim, p.team); c.fill(); if (p === me) { c.lineWidth = 3; c.strokeStyle = '#fff'; c.stroke(); } }
    const b = sim.ball; c.beginPath(); c.arc(b.x * k * s, b.z * k * s, 5, 0, 7); c.fillStyle = '#fff'; c.fill(); c.restore();
  }
  function toggleCam(app) { app.settings.cam = app.settings.cam === 'chase' ? 'side' : 'chase'; app.saveSettings(); app.click(); if (app.session) app.toast(app.t('cam.' + app.settings.cam)); }

  // ------------------------------------------------------------------ tuşlar: aygıta göre gösterge ve atama
  const ACTS = ['shoot', 'pass', 'sprint', 'feint', 'slide'], BIT = { shoot: 1, pass: 2, sprint: 4, feint: 8, slide: 16 };
  const cap = (app, kind, act) => el('kbd', { class: 'cap' + (kind === 'pad' && app.input.map.pad[act] < 4 ? ' round' : ''), text: app.input.label(kind, act, app.t) });
  const keysOn = (app) => app.settings.keys !== false;
  /** Oyuncunun o an kullandığı aygıt: kb1, kb2, pad ya da gösterge gerekmiyorsa boş. */
  function deviceOf(app, i, n) { const q = app.input; if (n < 2) return q.device === 'touch' ? '' : q.device === 'pad' ? 'pad' : 'kb1'; const d = q.devices(n)[i]; return typeof d === 'number' ? 'pad' : d || ''; }
  function drawKeys(app, sim) {
    const q = app.input, n = hud.ps.length;
    hud.ps.forEach((h, i) => {
      const d = keysOn(app) ? deviceOf(app, i, n) : '', key = d + q.version + (d === 'pad' ? q.padName(0) + q.padName(4) : ''), p = sim.players.find((x) => x.pid === h.pid);
      if (key !== h.kkey) {
        h.kkey = key; clear(h.keys); h.caps = {}; h.keys.hidden = !d; if (!d) return;
        (d === 'pad' ? ACTS : ['move'].concat(ACTS)).forEach((a) => { h.caps[a] = el('span', { class: 'gm-key' }, [cap(app, d, a), el('span', { text: app.t('btn.' + a) })]); h.keys.append(h.caps[a]); });
      }
      if (!d || !p) return; const own = sim.ball.own === p.id, r = n > 1 ? (q.heldBy || [])[i] || { x: 0, z: 0, b: 0 } : { b: q.held, x: 0, z: 0 };
      for (const a of ACTS) { h.caps[a].classList.toggle('on', Boolean(r.b & BIT[a])); h.caps[a].classList.toggle('off', a === 'feint' ? !own : a === 'slide' && own); }
    });
  }
  function helpVars(app) {
    const v = {}, q = app.input, t = app.t; for (const a of ACTS.concat('move')) { v[a] = q.label('kb1', a, t); v[a + '2'] = q.label('kb2', a, t); if (a !== 'move') v[a + 'P'] = q.label('pad', a, t); } v.cam = q.label('kb1', 'cam', t); return v;
  }
  /** Ayarlar içindeki atama bölümü. Tuşa basınca bekler, dolu tuş seçilirse iki eylem yer değiştirir. */
  let bindTab = '';
  function bindBox(app) {
    const q = app.input, t = app.t, box = el('div', { class: 'binds' }), save = () => { app.settings.binds = q.map; app.saveSettings(); };
    if (!bindTab) bindTab = q.device === 'pad' || (q.device === 'touch' && q.padList().length) ? 'pad' : 'kb1';
    const draw = (focus) => {
      q.cancelCapture(); clear(box); const kind = bindTab, list = kind === 'pad' ? ACTS : ACTS.concat(['up', 'left', 'down', 'right'], kind === 'kb1' ? ['cam'] : []);
      const note = el('p', { class: 'hint', role: 'status', text: kind === 'pad' && !q.padList().length ? t('binds.noPad') : t('binds.hint') });
      box.append(el('h3', { text: t('binds.title') }), el('div', { class: 'seg' }, ['kb1', 'kb2', 'pad'].map((k) => el('button', { type: 'button', class: 'seg-btn' + (k === kind ? ' on' : ''), 'aria-pressed': String(k === kind), text: t('binds.' + k), on: { click: () => { app.click(); bindTab = k; draw(); } } }))), note);
      list.forEach((a) => {
        const name = t((ACTS.includes(a) ? 'btn.' : 'binds.') + a), b = el('button', { type: 'button', class: 'bind-btn', 'aria-label': name + ': ' + q.label(kind, a, t) }, [cap(app, kind, a)]);
        b.addEventListener('click', () => {
          if (b.classList.contains('wait')) { q.cancelCapture(); return; }
          app.click(); q.cancelCapture(); clear(b).append(el('span', { text: t(kind === 'pad' ? 'binds.waitPad' : 'binds.wait') })); b.classList.add('wait');
          q.capture(kind, () => b.isConnected && b.offsetParent !== null, (v) => {
            b.classList.remove('wait'); clear(b).append(cap(app, kind, a)); if (v === null) return;
            const good = q.bind(kind, a, v); if (good) { save(); draw(a); } else { note.textContent = t('binds.blocked'); }
          });
        });
        box.append(el('div', { class: 'bind' }, [el('span', { text: name }), b])); if (focus === a) setTimeout(() => b.focus({ preventScroll: true }));
      });
      box.append(el('button', { type: 'button', class: 'btn', text: t('binds.reset'), on: { click: () => { app.click(); q.resetBinds(kind); save(); draw(); } } }));
    };
    draw(); return box;
  }

  function drawHud(app, sim, me) {
    const r = track(sim), t = app.t;
    if (!hud || hud.sim !== sim || !hud.clock.isConnected || hud.lang !== app.G.i18n.lang || (me && hud.team !== me.team)) buildHud(app, sim, me);
    for (const s of hud.side) { const v = String(sim.score[s.t]); if (s.n.textContent !== v) { s.n.textContent = v; } const q = Math.round(sim.heat[s.t] * 100); s.ht.style.width = q + '%'; s.hb.classList.toggle('full', q >= 100); }
    const f3 = sim.cfg.mode === 'first3', tm = f3 ? '3' : (sim.ot ? '+' : '') + (sim.ot ? fmtTime(Math.floor(sim.time)) : fmtTime(sim.time)); hud.clock.textContent = tm;
    hud.clock.classList.toggle('low', !f3 && !sim.ot && sim.time <= 10);
    hud.tag.textContent = sim.ot ? t('hud.golden') : f3 ? t('hud.target') : sim.cfg.cup ? t('cup.' + GOL.CUP[sim.cfg.cup.stage].id) : sim.cfg.mode === 'chaos' ? t('opt.mode.chaos') : '';
    for (const h of hud.ps) {
      const p = sim.players.find((q) => q.pid === h.pid); if (!p) continue; h.st.style.width = Math.round(p.st * 100) + '%'; h.stB.classList.toggle('low', p.st < 0.25); h.pw.style.width = Math.round(p.ch * 100) + '%'; document.getElementById('touch').classList.toggle('has-ball', sim.ball.own === p.id); h.pwB.classList.toggle('on', p.ch > 0); h.pwB.classList.toggle('sweet', p.ch >= GOL.PERFECT[0] && p.ch <= GOL.PERFECT[1]);
      const act = [['rocket', p.rocket], ['turbo', p.turbo], ['magnet', p.magnet], ['freeze', p.frz], ['goal', sim.bigGoal[p.team === 0 ? 1 : 0]]].filter((x) => x[1] > 0), key = act.map((x) => x[0] + Math.ceil(x[1])).join();
      if (key !== h.key) { h.key = key; clear(h.chips); act.forEach(([k, v]) => h.chips.append(el('span', { class: 'chip' }, [el('i', { class: 'dot', style: { background: GOL.POWER_CSS[k] } }), ' ' + t(k === 'freeze' ? 'power.frozen' : 'power.' + k) + ' ' + Math.ceil(v)]))); }
    }
    drawKeys(app, sim);
    const chase = !hud.two && Boolean(app.view && app.view.chase()); hud.map.hidden = !chase; if (chase) drawMap(sim, me);
    const first = sim.phase === 'countdown' && app.stats.matches < 3 && sim.score[0] + sim.score[1] === 0;
    const touch = app.input.device === 'touch', dk = deviceOf(app, 0, hud.ps.length) || 'kb1', lb = (a) => app.input.label(dk, a, t), g = sim.lastGoal, celebrate = me && sim.phase === 'goal' && g && g.team === me.team && !me.cel && !(app.view && app.view.replaying);
    app.note(first ? t(touch ? 'hint.touch' : 'hint.keys', { shoot: lb('shoot') }) : celebrate ? t(touch ? 'hint.celebrateTouch' : 'hint.celebrate', { a: lb('shoot'), b: lb('pass'), c: lb('sprint'), d: lb('feint') }) : '');
    // Tribün uğultusu: top kaleye yaklaştıkça yükselir, golden sonra patlar.
    const b = sim.ball, near = K.clamp(1 - (sim.P.L - Math.abs(b.x)) / 12, 0, 1); r.swell = Math.max(0, r.swell - 0.02);
    const lv = sim.phase === 'play' || sim.phase === 'goal' ? 1 : 0.7;
    app.sound.loop('crowd', (0.035 + near * 0.035 + r.swell * 0.12) * lv, 420 + near * 160 + r.swell * 260); app.sound.loop('crowdHi', (0.006 + near * 0.012 + r.swell * 0.05) * lv, 1300 + r.swell * 500);
  }

  // ------------------------------------------------------------------ olaylar
  function onEvent(app, e, me, sim) {
    const r = track(sim), s = app.sound, t = app.t, flip = me && me.team === 1 ? -1 : 1, pan = e.x === undefined ? 0 : (e.x / sim.P.L) * 0.6 * flip, who = sim.byId(e.id);
    switch (e.e) {
      case 'count': app.banner(String(e.n), '', 800); s.play('beep'); break;
      case 'go': app.banner(t('hud.go'), '', 800); s.play('whistle'); break;
      case 'kickoff': s.play('whistle', 0.6); break;
      case 'kick': s.play(e.rk ? 'rocket' : 'kick', 0.5 + e.pw * 0.6, pan); if (e.pf) s.play('perfect', 0.8, pan); if (e.pw > 0.5) r.swell = Math.max(r.swell, 0.35); if (e.vo && who) app.feed([el('small', { text: t(e.vo === 2 ? 'feed.bicycle' : 'feed.volley') + ' ' }), el('b', { style: { color: cssOf(sim, who.team) }, text: label(app, who) })]); break;
      case 'pass': s.play('pass', 0.8, pan); break;
      case 'feint': s.play('feint', 0.8, pan); if (e.v && who === me && !versus(app, sim) && ++r.feints >= 3) app.unlock('ankles'); break;
      case 'hot': s.play('hot', me && me.team === e.team ? 1 : 0.5); if (me && me.team === e.team) app.banner(t('hud.hot'), t('hud.hotSub'), 1500); else app.feed([el('b', { style: { color: cssOf(sim, e.team) }, text: teamName(app, sim, e.team) }), el('span', { text: ' ' + t('feed.hot') })]); break;
      case 'trap': s.play('trap', 0.5, pan); break;
      case 'bounce': s.play('bounce', Math.min(1, e.v / 9), pan); break;
      case 'wall': s.play('wall', Math.min(1, e.v / 18), pan); break;
      case 'post': s.play('post', 1, pan); s.play('ooh', 0.8); r.swell = Math.max(r.swell, 0.6); break;
      case 'slide': s.play('slide', 0.8); break;
      case 'steal': s.play(e.hard ? 'tackle' : 'trap', 0.9, pan); break;
      case 'block': s.play('block', 0.8, pan); break;
      case 'save': s.play('save', 1, pan); s.play('ooh', 0.7); r.swell = Math.max(r.swell, 0.6); if (who) app.feed([el('small', { text: t('feed.save') + ' ' }), el('b', { style: { color: cssOf(sim, who.team) }, text: teamName(app, sim, who.team) })]); break;
      case 'power': {
        s.play('power', 1, pan); if (!who) break; if (who === me) { r.powers.add(e.k); if (r.powers.size >= 5 && !versus(app, sim)) app.unlock('all-powers'); app.banner(t('power.' + e.k), t('power.' + e.k + '.desc'), 1500); }
        app.feed([el('b', { style: { color: cssOf(sim, who.team) }, text: label(app, who) }), el('span', { text: ' ' + t('power.' + e.k) })]); break;
      }
      case 'goal': {
        const as = sim.byId(e.as), mine = me && who === me && !e.own && !versus(app, sim); if (me) r.behind = Math.max(r.behind, sim.score[1 - me.team] - sim.score[me.team]);
        s.play('net', 1, pan); s.play('whistle', 0.7); s.play(me && e.team !== me.team ? 'groan' : 'cheer'); r.swell = me && e.team !== me.team ? 0.5 : 1;
        app.banner(t(e.own ? 'goal.own' : e.hot ? 'goal.hot' : e.vo === 2 ? 'goal.bicycle' : e.vo ? 'goal.volley' : 'goal.title'), who ? (as ? t('goal.assist', { name: label(app, who), assist: label(app, as) }) : label(app, who)) : teamName(app, sim, e.team), 2000);
        app.feed([el('small', { text: t(e.own ? 'feed.own' : 'feed.goal') + ' ' }), el('b', { style: { color: cssOf(sim, e.team) }, text: who ? label(app, who) : teamName(app, sim, e.team) }), as ? el('small', { text: ' + ' + label(app, as) }) : null, el('small', { text: '  ' + t('feed.speed', { n: e.sp }) })]);
        if (mine) { app.unlock('first-goal'); if (e.sp >= 100) app.unlock('screamer'); if (e.d >= 16) app.unlock('long-range'); if (e.vo) app.unlock('volley'); if (e.hot) app.unlock('on-fire'); if (sim.ot) { r.golden = true; app.unlock('golden-goal'); } if (me.goals >= 3) app.unlock('hat-trick'); }
        break;
      }
      case 'ot': app.banner(t('hud.golden'), t('hud.goldenSub'), 2200); s.play('whistle'); break;
      case 'nogk': app.banner(t('hud.noKeepers'), t('hud.noKeepersSub'), 2200); s.play('whistle'); break;
      case 'last10': app.banner(t('hud.last10'), '', 1200); s.play('beep'); break;
      case 'end': s.play('end'); break;
      default:
    }
  }

  // ------------------------------------------------------------------ kupa
  const cupOf = (app) => app.stats.cup;
  function newCup(app) { const ids = new K.Rng(Date.now() & 0x7fffffff).shuffle(Object.keys(GOL.CLUBS).filter((c) => c !== 'legends')); app.stats.cup = { stage: 0, clubs: ids.slice(0, 3).concat('legends') }; app.saveStats(); }
  function playCup(app) {
    const c = cupOf(app), st = GOL.CUP[c.stage]; app.closeExtra();
    app.startLocal({ mode: 'match', size: 3, mins: 2, diff: st.diff, cup: { stage: c.stage, club: c.clubs[c.stage] } }, { kind: 'cup', onQuit: () => openCup(app) });
  }
  function openCup(app) {
    const t = app.t; if (!cupOf(app)) newCup(app); const c = cupOf(app);
    app.extra(t('menu.cup'), (box) => {
      box.append(el('div', { class: 'cup-head' }, [el('div', {}, [el('p', { text: t('cup.intro') }), el('p', { class: 'hint', text: t('cup.won', { n: app.stats.cups }) })])]));
      const ul = el('ul', { class: 'cup' });
      GOL.CUP.forEach((s, i) => {
        if (i === 3 && c.stage < 3) { ul.append(el('li', { class: 'locked' }, [el('i', { class: 'cup-kit', style: { background: '#1f2937' } }), el('div', { class: 'cup-t' }, [el('b', { text: t('cup.legend') }), el('small', { text: t('cup.legendLocked') })])])); return; }
        const id = c.clubs[i], done = i < c.stage, now = i === c.stage;
        ul.append(el('li', { class: now ? 'now' : done ? 'done' : '' }, [el('i', { class: 'cup-kit', style: { background: `linear-gradient(180deg, ${GOL.CLUBS[id].shirt} 62%, ${GOL.CLUBS[id].shorts} 62%)` } }), el('div', { class: 'cup-t' }, [el('b', { text: t('club.' + id) }), el('small', { text: t('cup.' + s.id) + ' · ' + t('diff.' + s.diff) })]), el('span', { class: 'pill' + (done ? ' ok' : ''), text: t(done ? 'cup.done' : now ? 'cup.next' : 'cup.waiting') })]));
      });
      box.append(ul, el('div', { class: 'panel-foot' }, [
        c.stage === 3 ? el('button', { type: 'button', class: 'btn', text: t('cup.fresh'), on: { click: () => { app.click(); newCup(app); openCup(app); } } }) : null,
        el('button', { type: 'button', class: 'btn primary big', text: t('cup.play', { round: t('cup.' + GOL.CUP[c.stage].id) }), on: { click: () => { app.click(); playCup(app); } } })]));
    });
  }

  // ------------------------------------------------------------------ maç sonu
  function onEnd(app, sim, me, online) {
    const t = app.t, S = app.stats, r = track(sim), w = sim.winner, won = me ? w === me.team : undefined, cup = sim.cfg.cup;
    const out = { won: w === -1 ? undefined : won, delay: 2200, title: t(w === -1 ? 'results.draw' : won ? 'results.win' : 'results.lose'), sub: `${teamName(app, sim, 0)} ${sim.score[0]} : ${sim.score[1]} ${teamName(app, sim, 1)}`, head: ['col.player', 'col.goals', 'col.assists', 'col.steals', 'col.saves'].map((k) => t(k)) };
    const pts = (p) => p.goals * 3 + p.assists * 2 + p.steals * 0.5 + p.saves * 0.5;
    out.rows = sim.players.slice().sort((a, b) => (a.team - b.team) * (me && me.team === 1 ? -1 : 1) || (a.gk ? 1 : 0) - (b.gk ? 1 : 0) || pts(b) - pts(a)).map((p) => ({ me: p === me, pid: p.pid, bot: p.bot, color: cssOf(sim, p.team), cells: [label(app, p), p.goals, p.assists, p.steals, p.gk ? p.saves : '-'] }));
    const best = sim.players.filter((p) => !p.gk).sort((a, b) => pts(b) - pts(a) || (a.team === w ? -1 : 1))[0], tot = sim.poss[0] + sim.poss[1] || 1, a0 = Math.round(sim.poss[0] / tot * 100);
    out.sub += ` · ${t('results.shots', { a: sim.shots[0], b: sim.shots[1] })} · ${t('results.possession', { a: a0, b: 100 - a0 })}`;
    if (best && pts(best) > 0) { const row = out.rows.find((q) => q.pid === best.pid); if (row) row.cells[0] = '★ ' + row.cells[0]; out.sub += ` · ${t('results.best', { name: label(app, best) })}`; }
    if (!me) return out;
    // Aynı cihazda birbirine karşı oynanan maç eğlence içindir: istatistik ve rozet yazılmaz.
    if (versus(app, sim)) { if (w !== -1) { out.title = t('results.teamWon', { team: teamName(app, sim, w) }); out.won = true; } return out; }
    S.matches++; S.goals += me.goals; S.assists += me.assists; S.steals += me.steals;
    if (won) {
      S.wins++; S.streak++; S.bestStreak = Math.max(S.bestStreak, S.streak); app.unlock('first-win'); if (online) app.unlock('online-win');
      if (sim.score[1 - me.team] === 0 && sim.cfg.mode !== 'first3') app.unlock('clean-sheet'); if (r.behind >= 2) app.unlock('comeback'); if (!online && !cup && sim.cfg.diff === 'hard') app.unlock('hard-win');
    } else if (w !== -1) S.streak = 0;
    if (me.assists >= 3) app.unlock('playmaker'); if (me.steals >= 5) app.unlock('ball-winner'); if (S.goals >= 50) app.unlock('goals-50');
    if (cup && S.cup) {
      const next = () => openCup(app); out.nextLabel = t('cup.continue'); out.next = () => { app.endSession(true); next(); };
      if (won && cup.stage === 2) { S.cups++; S.cup.stage = 3; app.unlock('cup'); out.title = t('cup.champion'); if (app.view && app.view.trophy) app.view.trophy(me.team); out.delay = 5200; }
      else if (won && cup.stage === 3) { S.legends++; S.cup = null; app.unlock('legend'); out.title = t('cup.legendWon'); if (app.view && app.view.trophy) app.view.trophy(me.team); out.delay = 5200; }
      else if (won) S.cup.stage++;
      else { S.cup = null; out.title = t('cup.out'); out.nextLabel = t('cup.fresh'); }
    }
    app.submit('goals', S.goals); app.submit('wins', S.wins); app.submit('cups', S.cups); app.submit('streak', S.bestStreak);
    return out;
  }

  const options = [
    { id: 'mode', type: 'seg', values: ['match', 'chaos', 'first3'], desc: true }, { id: 'size', type: 'seg', values: [2, 3, 4] },
    { id: 'mins', type: 'seg', values: [2, 3, 5], show: (c) => c.mode !== 'first3' }, { id: 'diff', type: 'seg', values: ['easy', 'normal', 'hard'], label: (a, v) => a.t('diff.' + v) },
    { id: 'locals', type: 'seg', values: [1, 2, 3, 4], desc: true, show: (c, online) => !online }, { id: 'vs', type: 'seg', values: ['with', 'against'], show: (c, online) => !online && c.locals > 1 },
  ];
  window.GAME = {
    slug: 'gol-arenasi', options, View: GOL.View, onEvent, onEnd, hud: drawHud,
    normalize(c) { const o = { mode: 'match', size: 3, mins: 3, diff: 'normal', locals: 1, vs: 'with' }; for (const x of options) if (c && x.values.includes(c[x.id])) o[x.id] = c[x.id]; return o; },
    createSim: (c, a) => new GOL.Sim(c, a), predictEvents: ['kick', 'pass', 'slide', 'feint'], snapDist: 3.5, teams: () => true, localMax: 4, localTeam: (i, c) => (c.vs === 'against' ? i % 2 : 0),
    tiles: [{ id: 'cup', run: openCup }],
    looks: [null, ['matches', 3], ['goals', 10], ['wins', 5], ['assists', 10], ['cups', 1], null, null].map((need, i) => Object.assign({ img: `assets/img/look-${i}.webp` }, need && { need })),
    localLooks: 6, onLook: (i) => GOL.Star.get(i), // yıldız oyuncular ayrı seçilir; model seçilir seçilmez iner
    buttons: [
      { bit: 1, id: 'shoot', key: 'Space', key2: 'KeyJ', alt2: 'Numpad1', mouse: 0, pad: 0, label: 'btn.shoot' }, { bit: 2, id: 'pass', key: 'KeyE', key2: 'KeyK', alt2: 'Numpad2', mouse: 2, pad: 1, padAlt: 3, label: 'btn.pass' },
      { bit: 4, id: 'sprint', key: 'ShiftLeft', alt: 'ShiftRight', key2: 'KeyL', alt2: 'Numpad3', pad: 7, padAlt: 5, label: 'btn.sprint' },
      { bit: 8, id: 'feint', key: 'KeyQ', key2: 'KeyI', alt2: 'Numpad0', pad: 4, padAlt: 6, label: 'btn.feint' },
      { bit: 16, id: 'slide', key: 'KeyF', key2: 'KeyO', alt2: 'Numpad5', pad: 2, label: 'btn.slide' },
    ],
    keys: { cam: 'KeyC' },
    key(app, c) { if (c === app.input.map.kb1.cam) { toggleCam(app); return true; } if (c === 'Space' && app.view && app.view.replaying) { app.view.skipReplay(); return true; } return false; },
    sounds: {
      kick: [['sine', 190, 60, 0.13, 0.7], ['noise', 1800, 500, 0.05, 0.35]], pass: [['sine', 230, 95, 0.09, 0.4], ['noise', 1500, 700, 0.03, 0.18]], trap: [['sine', 170, 110, 0.06, 0.3]],
      rocket: [['sawtooth', 120, 420, 0.5, 0.2], ['noise', 700, 2400, 0.7, 0.4], ['sine', 160, 45, 0.25, 0.7]], bounce: [['sine', 150, 80, 0.07, 0.3]], wall: [['noise', 420, 180, 0.12, 0.5], ['sine', 120, 70, 0.12, 0.4]],
      post: [['triangle', 1180, 1140, 0.5, 0.28], ['sine', 1770, 1720, 0.35, 0.16], ['sine', 590, 570, 0.6, 0.22]], net: [['noise', 3200, 900, 0.32, 0.3]], slide: [['noise', 1300, 420, 0.35, 0.28]], tackle: [['noise', 700, 250, 0.12, 0.45], ['sine', 140, 60, 0.12, 0.5]],
      block: [['sine', 150, 70, 0.1, 0.5]], save: [['noise', 900, 350, 0.1, 0.5], ['sine', 210, 90, 0.12, 0.5]], power: [['triangle', 520, 1040, 0.16, 0.26], ['triangle', 780, 1560, 0.2, 0.2, 0.09]],
      feint: [['noise', 2400, 700, 0.16, 0.26], ['sine', 260, 420, 0.1, 0.16]], perfect: [['triangle', 880, 900, 0.18, 0.2], ['sine', 1320, 1330, 0.24, 0.14, 0.03]], hot: [['sawtooth', 130, 390, 0.4, 0.12], ['noise', 500, 2200, 0.5, 0.26], ['triangle', 520, 780, 0.3, 0.14, 0.18]],
      whistle: [['square', 2350, 2300, 0.09, 0.07], ['square', 2480, 2420, 0.24, 0.07, 0.1], ['noise', 2600, 2400, 0.32, 0.06]], end: [['square', 2350, 2300, 0.12, 0.07], ['square', 2350, 2300, 0.12, 0.07, 0.2], ['square', 2480, 2380, 0.7, 0.08, 0.4]],
      cheer: [['noise', 520, 900, 0.7, 0.5], ['noise', 900, 640, 2.6, 0.42, 0.25], ['noise', 1700, 1200, 2, 0.16, 0.2]], groan: [['noise', 480, 260, 1.3, 0.35]], ooh: [['noise', 430, 620, 0.35, 0.3], ['noise', 620, 330, 0.7, 0.28, 0.3]],
    },
    stats: { matches: 0, wins: 0, goals: 0, assists: 0, steals: 0, cups: 0, legends: 0, streak: 0, bestStreak: 0, cup: null },
    statLine: (app) => app.t('stat.line', { w: app.stats.wins, g: app.stats.goals, c: app.stats.cups }),
    boards: [{ id: 'goals', mine: (s) => s.goals }, { id: 'wins', mine: (s) => s.wins }, { id: 'cups', mine: (s) => s.cups }, { id: 'streak', mine: (s) => s.bestStreak }],
    achievements: ['first-goal', 'first-win', 'hat-trick', 'playmaker', 'ball-winner', 'screamer', 'long-range', 'golden-goal', 'clean-sheet', 'comeback', 'all-powers', 'hard-win', 'cup', 'legend', 'online-win', 'goals-50', 'volley', 'on-fire', 'ankles'],
    settingsExtra(app, box) {
      const s = el('select', {}, ['side', 'chase'].map((v) => el('option', { value: v, text: app.t('cam.' + v) }))); s.value = app.settings.cam === 'chase' ? 'chase' : 'side';
      s.addEventListener('change', () => { app.settings.cam = s.value; app.saveSettings(); });
      const r = el('input', { type: 'checkbox' }); r.checked = app.settings.replay !== false; r.addEventListener('change', () => { app.settings.replay = r.checked; app.saveSettings(); });
      const kk = el('input', { type: 'checkbox' }); kk.checked = keysOn(app); kk.addEventListener('change', () => { app.settings.keys = kk.checked; app.saveSettings(); });
      box.append(el('label', { class: 'field' }, [el('span', { text: app.t('settings.camera') }), s]), el('label', { class: 'check' }, [r, el('span', { text: app.t('settings.replay') })]), el('label', { class: 'check' }, [kk, el('span', { text: app.t('settings.keys') })]), bindBox(app));
    },
    help: (app) => [['goal', 3], ['skills', 6], ['keys', 7], ['touch', 3], ['pad', 2], ['two', 4], ['tips', 5], ['powers', 5], ['cup', 2]].map(([k, n]) => [app.t('help.' + k), Array.from({ length: n }, (_, i) => app.t(`help.${k}.${i + 1}`, helpVars(app)))]),
    attract() { const s = new GOL.Sim({ mode: 'match', size: 3, mins: 5, diff: 'normal', seed: (Date.now() & 0xffffff) || 1 }, true); s.begin(); return s; },
  };
})();
