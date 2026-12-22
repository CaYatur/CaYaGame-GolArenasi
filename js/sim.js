/*
 * Gol Arenası simülasyonu: kafes futbolu. DOM ve three.js bilmez; node testlerinde de çalışır.
 * Saha xz düzleminde, y yukarı. Takım 0 (kırmızı) +x kalesine, takım 1 (mavi) -x kalesine hücum eder.
 * Top ya serbesttir ya da bir oyuncunun ayağındadır (owner). Düğmeler: 1 şut, 2 pas/pas iste, 4 depar, 8 çalım, 16 kayma.
 * Golden sonra aynı düğmeler atan takımın sevincini seçer.
 */
(function (root) {
  'use strict';
  const K = root.K || require('./kit/core.js');
  const { clamp, angDiff, r2, r3, STEP, Rng } = K;

  const PITCH = { 2: { L: 19, W: 11.5, gk: 1.07 }, 3: { L: 21.5, W: 13, gk: 0.95 }, 4: { L: 23.5, W: 14.2, gk: 0.86 } };
  const GOAL = { w: 3.1, h: 2.5, d: 2 }, CORNER = 4, BR = 0.3, PR = 0.45, GRAV = 17;
  const PERFECT = [0.78, 0.94]; // şut gücü bu aralıkta bırakılırsa tam vuruş olur
  const FEINT = { t: 0.34, cd: 1.3, st: 0.2, sp: 9.4 };
  // Takım ateşine katkılar. Dolunca takımın sıradaki sert şutu alev alır.
  const HEAT = { pass: 0.045, steal: 0.09, save: 0.08, feint: 0.1, post: 0.06, volley: 0.08, concede: 0.18 };
  // sp hız, react tepki, aim nişan hatası, gk kaleci, press baskı, shoot şut isteği. mate: tek takımda insan varsa onun bot arkadaşları.
  const DIFF = {
    easy: { sp: 0.8, react: 0.5, aim: 0.24, gk: 0.62, press: 0.3, shoot: 0.7, skill: 0.02 },
    normal: { sp: 0.9, react: 0.26, aim: 0.13, gk: 0.75, press: 0.7, shoot: 1, skill: 0.05 },
    hard: { sp: 0.96, react: 0.13, aim: 0.08, gk: 0.9, press: 0.95, shoot: 1.15, skill: 0.1 },
    legend: { sp: 1.05, react: 0, aim: 0.04, gk: 1.06, press: 1.4, shoot: 1.4, skill: 0.16 },
    mate: { sp: 0.97, react: 0.2, aim: 0.12, gk: 0.84, press: 0.7, shoot: 1, skill: 0.05 },
  };
  const POWERS = ['rocket', 'freeze', 'goal', 'turbo', 'magnet'];
  const PLAYER_KEYS = ['x', 'z', 'vx', 'vz', 'f', 'ch', 'st', 'sl', 'stun', 'cd', 'ix', 'iz', 'b', 'pb', 'buf', 'rocket', 'turbo', 'magnet', 'frz', 'call', 'gkT', 'hold', 'pow', 'err', 'fe', 'fc', 'cel'];

  class Sim {
    constructor(cfg, authority) {
      this.cfg = cfg; this.authority = authority; this.P = PITCH[cfg.size]; this.rng = new Rng(cfg.seed);
      this.players = []; this.nextId = 1; this.score = [0, 0]; this.tick = 0; this.ev = []; this.phase = 'countdown'; this.pt = 3;
      this.time = cfg.mode === 'first3' ? 0 : cfg.mins * 60; this.ot = false; this.picks = []; this.pickT = 6; this.bigGoal = [0, 0]; this.winner = -2; this.kick = 0; this.lastGoal = null; this.heat = [0, 0]; this.shots = [0, 0]; this.poss = [0, 0];
      this.ball = { key: 'ball', x: 0, y: BR, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, own: 0, last: 0, prev: 0, no: 0, noT: 0, fire: 0, sd: 0 };
    }
    compatible(s) { return s.cfg.seed === this.cfg.seed && s.cfg.size === this.cfg.size && s.cfg.mode === this.cfg.mode; }
    bodies() { return this.players.concat(this.ball); }
    emit(e, o) { this.ev.push(Object.assign({ e }, o)); }
    takeEvents() { return this.ev.splice(0); }
    byId(id) { return this.players.find((p) => p.id === id); }

    // ------------------------------------------------------------------ oyuncular
    mk(o) {
      const p = Object.assign({ id: this.nextId++, pid: '', name: '', team: 0, bot: false, gk: false, skin: 0, x: 0, y: 0, z: 0, vx: 0, vz: 0, f: 0, ch: 0, st: 1, sl: 0, stun: 0, cd: 0, ix: 0, iz: 0, b: 0, pb: 0, buf: 0, rocket: 0, turbo: 0, magnet: 0, frz: 0, call: 0, gkT: 0, hold: 0, pow: 0, err: 0, fe: 0, fc: 0, cel: 0, goals: 0, assists: 0, saves: 0, steals: 0, away: false }, o);
      p.key = 'p' + p.id; this.players.push(p); return p;
    }
    team(t, field = true) { return this.players.filter((p) => p.team === t && (!field || !p.gk)); }
    botName() { const used = new Set(this.players.map((p) => p.name)); const free = K.BOT_NAMES.filter((n) => !used.has(n)); return free.length ? this.rng.pick(free) : 'Bot ' + this.nextId; }
    addPlayer(i) {
      const humans = (t) => this.players.filter((p) => p.team === t && !p.bot).length;
      let team = i.kept ? i.kept.team : i.team === 0 || i.team === 1 ? i.team : humans(0) <= humans(1) ? 0 : 1;
      if (humans(team) >= this.cfg.size && humans(1 - team) < humans(team)) team = 1 - team;
      const bot = this.team(team).find((p) => p.bot), base = { pid: i.pid, name: i.name, skin: i.skin | 0, team };
      if (i.kept) Object.assign(base, { goals: i.kept.goals, assists: i.kept.assists, saves: i.kept.saves, steals: i.kept.steals });
      if (bot) { Object.assign(bot, { goals: 0, assists: 0, saves: 0, steals: 0 }, base, { bot: false, away: false, ch: 0, buf: 0, err: 0, ix: 0, iz: 0, b: 0, pb: 0 }); delete bot.brain; return bot; }
      const p = this.mk(base); this.place(p, this.team(team).length - 1); if (this.started) this.balance(); return p;
    }
    removePlayer(pid) {
      const p = this.players.find((q) => q.pid === pid); if (!p) return null;
      const kept = { team: p.team, goals: p.goals, assists: p.assists, saves: p.saves, steals: p.steals };
      Object.assign(p, { bot: true, away: false, pid: 'bot' + p.id, name: this.botName(), skin: this.rng.int(6) }); return kept;
    }
    /** Odada saha boyutundan fazla insan varsa iki takım da aynı sayıya botlarla tamamlanır. */
    balance() {
      const n = Math.max(this.cfg.size, ...[0, 1].map((t) => this.team(t).filter((p) => !p.bot).length));
      for (let t = 0; t < 2; t++) while (this.team(t).length < n) { const id = this.nextId; this.place(this.mk({ bot: true, pid: 'bot' + id, name: this.botName(), team: t, skin: this.rng.int(6) }), 1); }
    }
    get started() { return this.players.some((p) => p.gk) || this.ot; }
    /** Takımın bot seviyesi: yalnız bir takımda insan varsa zorluk rakibe uygulanır. */
    /** Kaleci gücü: küçük maçta bol, büyük maçta az şut olduğu için boya göre ayarlanır. */
    gkOf(p) { return this.level(p.team).gk * (this.P.gk || 1); }
    level(t) { const h = (x) => this.players.some((p) => p.team === x && !p.bot); return DIFF[h(t) && !h(1 - t) ? 'mate' : this.cfg.diff]; }
    begin() {
      this.balance();
      for (let t = 0; t < 2; t++) {
        this.mk({ bot: true, gk: true, pid: 'gk' + t, name: '', team: t, skin: this.rng.int(4) });
      }
      this.kickoff(this.rng.int(2));
    }
    place(p, i) {
      const s = p.team === 0 ? -1 : 1, { L, W } = this.P;
      if (p.gk) { p.x = s * (L - 0.9); p.z = 0; } else { const n = Math.max(2, this.team(p.team).length); p.x = s * (i === 0 ? 3.5 : L * 0.42 + (i % 2) * 2); p.z = i === 0 ? 0 : (n === 2 ? 0.3 : (i - 1) / (n - 2) * 1.1 - 0.55) * W; }
      Object.assign(p, { vx: 0, vz: 0, f: p.team === 0 ? 0 : Math.PI, ch: 0, sl: 0, stun: 0, cd: 0, buf: 0, frz: 0, call: 0, gkT: 0, hold: 0, pow: 0, err: 0, fe: 0, fc: 0, cel: 0, st: 1 });
    }
    kickoff(team) {
      for (let t = 0; t < 2; t++) { const l = this.team(t); l.forEach((p, i) => this.place(p, i)); this.players.filter((p) => p.team === t && p.gk).forEach((p) => this.place(p, 0)); }
      const b = this.ball; Object.assign(b, { x: 0, y: BR, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, own: 0, last: 0, prev: 0, no: 0, noT: 0, fire: 0, sd: 0 });
      const c = this.team(team)[0]; if (c) { c.x = c.team === 0 ? -1 : 1; b.own = c.id; b.last = c.id; } this.kick = team;
    }
    setInput(pid, q) { const p = this.players.find((x) => x.pid === pid); if (p && !p.away) { p.ix = q[0] / 100; p.iz = q[1] / 100; p.b = q[2]; } }

    warm(t, k) { if (this.authority && this.phase === 'play') { if (this.cfg.size === 2) k *= 0.6; const was = this.heat[t]; this.heat[t] = Math.min(1, was + k); if (was < 1 && this.heat[t] >= 1) this.emit('hot', { team: t }); } }

    // ------------------------------------------------------------------ adım
    step() {
      this.tick++; const dt = STEP;
      if (this.phase === 'countdown') { const a = Math.ceil(this.pt); this.pt -= dt; const c = Math.ceil(this.pt); if (c < a && c > 0) this.emit('count', { n: c }); if (this.pt <= 0) { this.phase = 'play'; this.emit('go'); } this.stick(); return; }
      if (this.phase === 'end') { this.moveAll(dt, true); this.moveBall(dt); return; }
      if (this.phase === 'goal') {
        this.pt -= dt; this.celebrate(); this.moveAll(dt, true); this.moveBall(dt);
        if (this.pt <= 0 && this.authority) { if (this.isOver()) this.finish(); else { this.kickoff(this.kick); this.phase = 'countdown'; this.pt = 1.2; this.emit('kickoff'); } }
        return;
      }
      if (this.authority) { this.think(dt); this.tickPowers(dt); }
      this.moveAll(dt, false); this.actions(dt); this.contest(dt); this.moveBall(dt); if (this.phase === 'play') this.take();
      const ow = this.byId(this.ball.own || this.ball.last); if (ow && this.authority) this.poss[ow.team] += dt;
      if (this.cfg.mode !== 'first3') {
        const was = this.time; this.time += this.ot ? dt : -dt;
        if (this.authority) {
          if (!this.ot && this.time <= 0) { if (this.score[0] === this.score[1]) { this.ot = true; this.time = 0; this.emit('ot'); } else this.finish(); }
          else if (!this.ot && was > 10 && this.time <= 10) this.emit('last10');
          else if (this.ot && was < 45 && this.time >= 45) { this.players = this.players.filter((p) => { if (p.gk && this.ball.own === p.id) this.ball.own = 0; return !p.gk; }); this.emit('nogk'); }
          else if (this.ot && this.time > 180 && !this.cfg.cup) this.finish();
        }
      }
    }
    isOver() { return this.cfg.mode === 'first3' ? Math.max(...this.score) >= 3 : this.ot || this.time <= 0; }
    finish() { this.phase = 'end'; this.winner = this.score[0] === this.score[1] ? -1 : this.score[0] > this.score[1] ? 0 : 1; this.emit('end'); }

    moveAll(dt, dead) {
      const { L, W } = this.P, b = this.ball, lv = [this.level(0), this.level(1)];
      for (const p of this.players) {
        for (const k of ['sl', 'stun', 'cd', 'buf', 'rocket', 'turbo', 'magnet', 'frz', 'call', 'gkT', 'fe', 'fc']) if (p[k] > 0) p[k] = Math.max(0, p[k] - dt);
        const has = b.own === p.id; let ix = p.ix, iz = p.iz; const l = Math.hypot(ix, iz); if (l > 1) { ix /= l; iz /= l; }
        if (dead) { if (this.phase === 'end' || p.bot) ix = iz = 0; }
        const sprint = (p.b & 4) && l > 0.3 && (p.st > 0.02 || p.turbo > 0) && !p.gk;
        if (sprint && !p.turbo) p.st = Math.max(0, p.st - dt * 0.34); else p.st = Math.min(1, p.st + dt * (l < 0.2 ? 0.3 : 0.17));
        let max = (sprint ? 9.6 : 7) * (has ? 0.9 : 1) * (p.ch > 0 ? 0.8 : 1) * (p.turbo > 0 ? 1.12 : 1) * (p.frz > 0 ? 0.38 : 1); if (p.bot && !p.gk) max *= lv[p.team].sp;
        if (p.sl > 0) { const k = p.sl > 0.35 ? 0 : 7; p.vx *= Math.exp(-k * dt); p.vz *= Math.exp(-k * dt); }
        else if (p.fe > 0) { /* çalım: yön kilitli, hız korunur */ }
        else {
          if (p.stun > 0 || p.hold > 0) ix = iz = 0;
          const acc = (p.stun > 0 ? 7 : has ? 34 : 42) * dt, tx = ix * max, tz = iz * max, dx = tx - p.vx, dz = tz - p.vz, d = Math.hypot(dx, dz), k = d > acc ? acc / d : 1;
          p.vx += dx * k; p.vz += dz * k;
          if (l > 0.15 && !p.stun) p.f += angDiff(p.f, Math.atan2(iz, ix)) * (1 - Math.exp(-(has ? 11 : 16) * dt));
          else if (!has && !p.stun) p.f += angDiff(p.f, Math.atan2(b.z - p.z, b.x - p.x)) * (1 - Math.exp(-6 * dt));
        }
        p.x += p.vx * dt; p.z += p.vz * dt;
        this.bound(p, PR, 0, L, W);
      }
      const P = this.players;
      for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
        const a = P[i], c = P[j], dx = c.x - a.x, dz = c.z - a.z, d = Math.hypot(dx, dz) || 0.01, o = PR * 2 - d;
        if (o > 0) { const wa = a.gk ? 0.1 : c.gk ? 0.9 : 0.5; a.x -= dx / d * o * wa; a.z -= dz / d * o * wa; c.x += dx / d * o * (1 - wa); c.z += dz / d * o * (1 - wa); }
      }
    }
    /** Yuvarlak köşeli saha sınırı. rest 0 ise durdurur. Çarpma hızını döndürür. */
    bound(o, r, rest, L, W) {
      const X = L - r, Z = W - r, c = CORNER - r, ax = Math.abs(o.x), az = Math.abs(o.z), sx = Math.sign(o.x), sz = Math.sign(o.z);
      let nx = 0, nz = 0, pen = 0;
      if (ax > X - c && az > Z - c) { const dx = ax - (X - c), dz = az - (Z - c), d = Math.hypot(dx, dz); if (d > c) { nx = dx / d * sx; nz = dz / d * sz; pen = d - c; } }
      else if (ax > X) { nx = sx; pen = ax - X; } else if (az > Z) { nz = sz; pen = az - Z; }
      if (!pen) return 0;
      o.x -= nx * pen; o.z -= nz * pen; const v = o.vx * nx + o.vz * nz; if (v > 0) { o.vx -= nx * v * (1 + rest); o.vz -= nz * v * (1 + rest); return v; } return 0;
    }

    // ------------------------------------------------------------------ düğmeler
    actions(dt) {
      const b = this.ball;
      for (const p of this.players) {
        if (p.gk) continue;
        const down = p.b & ~p.pb, up = ~p.b & p.pb, has = b.own === p.id; p.pb = p.b;
        if (p.stun > 0 || p.sl > 0) { p.ch = 0; continue; }
        if (down & 8 && has && p.fe <= 0 && p.fc <= 0 && p.st >= FEINT.st) { this.feint(p); continue; }
        if (down & 16 && !has && p.cd <= 0) { p.ch = p.buf = 0; this.slide(p); continue; }
        const dist = Math.hypot(b.x - p.x, b.z - p.z);
        if (down & 1) p.ch = 0.01; // topsuzken de kurulur: top gelince durdurmadan vurulur
        if (p.ch > 0 && p.b & 1) p.ch = Math.min(1, p.ch + dt / 0.75);
        if (up & 1 && p.ch > 0) { p.buf = 0.28; p.pow = p.ch; p.ch = 0; }
        if (p.buf > 0 && (has || (!b.own && dist < 1.4 && b.y < 2.6 && !(b.no === p.id && b.noT > 0)))) { this.shoot(p, p.pow || 0.3); p.buf = 0; continue; }
        if (down & 2) { if (has) this.pass(p); else { p.call = 0.9; if (this.authority) this.emit('call', { p: p.pid, id: p.id }); } }
      }
    }
    /** Çalım: topla yana kaçış. Bu sırada top alınamaz; o an hamle yapan rakip boşa düşer. */
    feint(p) {
      const l = Math.hypot(p.ix, p.iz), foe = this.players.filter((e) => e.team !== p.team && !e.gk).sort((a, c) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(c.x - p.x, c.z - p.z))[0];
      let a = l > 0.2 ? Math.atan2(p.iz, p.ix) : p.f; const d = foe ? Math.hypot(foe.x - p.x, foe.z - p.z) : 99;
      if (d < 3.2) { const to = Math.atan2(foe.z - p.z, foe.x - p.x), off = angDiff(to, a); if (Math.abs(off) < 0.95) a = to + (off < 0 ? -0.95 : 0.95); } // rakibin üstüne değil yanına
      Object.assign(p, { fe: FEINT.t, fc: FEINT.cd, ch: 0, buf: 0, f: a, vx: Math.cos(a) * FEINT.sp, vz: Math.sin(a) * FEINT.sp }); p.st = Math.max(0, p.st - FEINT.st);
      const beat = d < 2.1 ? foe : null; if (beat && beat.fe <= 0) { beat.stun = Math.max(beat.stun, 0.42); beat.gkT = 0; this.warm(p.team, HEAT.feint); }
      this.emit('feint', { p: p.pid, id: p.id, v: beat ? beat.id : 0, x: r2(p.x), z: r2(p.z) });
    }
    /** Golden sonra atan takımdaki insanlar düğmelerle sevincini seçer. */
    celebrate() {
      for (const p of this.players) { const down = p.b & ~p.pb; p.pb = p.b; if (p.gk || p.bot || !this.lastGoal || p.team !== this.lastGoal.team) continue; for (let i = 0; i < 5; i++) if (down & (1 << i)) p.cel = Math.min(4, i + 1); }
    }
    slide(p) { p.sl = 0.75; p.cd = 1.5; const s = 12.5; const l = Math.hypot(p.ix, p.iz); if (l > 0.2) p.f = Math.atan2(p.iz, p.ix); p.vx = Math.cos(p.f) * s; p.vz = Math.sin(p.f) * s; this.emit('slide', { p: p.pid, id: p.id }); }
    release(p, t) { const b = this.ball; b.own = 0; b.sn = this.tick; b.no = p.id; b.noT = t; if (b.last !== p.id) { b.prev = b.last; b.last = p.id; } b.y = Math.max(b.y, BR); }
    goalW(side) { return GOAL.w * (this.bigGoal[side] > 0 ? 1.55 : 1); }
    /** Şutun gideceği yön. Nişan yardımı: kaleye bakıyorsan yön direklerin arasına çekilir; güç arttıkça yardım azalır. */
    aim(p, c) {
      const s = p.team === 0 ? 1 : -1, gx = s * this.P.L, gw = this.goalW(p.team === 0 ? 1 : 0);
      let a = Math.hypot(p.ix, p.iz) > 0.2 ? Math.atan2(p.iz, p.ix) : p.f; const toGoal = Math.atan2(-p.z, gx - p.x);
      if (Math.abs(angDiff(a, toGoal)) < 1.05) { let z = p.z + Math.tan(a) * (gx - p.x); if (Math.cos(a) * s < 0.1) z = Math.sign(p.iz) * gw; const slack = gw - 0.45 + c * c * 0.75; z = K.lerp(z, clamp(z, -slack, slack), 0.88); a = Math.atan2(z - p.z, gx - p.x); }
      return a;
    }
    shoot(p, c) {
      const b = this.ball, s = p.team === 0 ? 1 : -1, gx = s * this.P.L, dg = Math.hypot(gx - p.x, p.z), pf = c >= PERFECT[0] && c <= PERFECT[1], a = this.aim(p, pf ? 0.35 : c) + (p.err || 0); p.err = 0;
      // Havadaki topa durdurmadan vuruş: sırtı kaleye dönükse rövaşata, değilse vole ya da kafa.
      const air = b.own !== p.id && b.y > 0.75, back = air && b.y > 0.95 && Math.cos(p.f) * s < -0.15, head = b.y > 1.25 && !back, vo = back ? 2 : air && !head ? 1 : 0;
      const human = this.players.some((q) => q.team === p.team && !q.bot), hot = this.heat[p.team] >= 1 && c >= 0.5 && dg < 26 && !(human && p.bot); if (hot) this.heat[p.team] = 0;
      if (this.authority) { this.shots[p.team]++; if (vo) this.warm(p.team, HEAT.volley); }
      b.sd = dg; b.vo = vo; b.hot = hot ? 1 : 0; const rk = p.rocket > 0 || hot, pw = (14 + 17 * c) * (rk ? 1.45 : pf ? 1.1 : 1) * (head ? 0.75 : vo ? 1.1 : 1);
      this.release(p, 0.3); b.x = p.x + Math.cos(a) * 0.75; b.z = p.z + Math.sin(a) * 0.75;
      b.vx = Math.cos(a) * pw + p.vx * 0.15; b.vz = Math.sin(a) * pw + p.vz * 0.15; b.vy = head ? -1 : (1.2 + (pf ? 3.4 : 6.2 * c * c)) * clamp(dg / 16, 0.55, 1.25);
      b.spin = clamp(Math.sin(angDiff(p.f, a)) * 2 + (p.iz * Math.cos(a) - p.ix * Math.sin(a)) * 1.6, -2, 2) * c;
      if (rk) { if (!hot) p.rocket = 0; b.fire = 1.2; } p.f = a;
      this.emit('kick', { p: p.pid, id: p.id, pw: r2(c), rk: rk ? 1 : 0, pf: pf ? 1 : 0, vo, hot: hot ? 1 : 0, x: r2(b.x), z: r2(b.z) });
    }
    passTarget(p) {
      const a = Math.hypot(p.ix, p.iz) > 0.2 ? Math.atan2(p.iz, p.ix) : p.f; let best = null, bs = -9;
      for (const q of this.players) {
        if (q === p || q.team !== p.team || q.gk) continue;
        const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz), off = Math.abs(angDiff(a, Math.atan2(dz, dx))); if (d < 1.5) continue;
        const s = -off * 1.6 - d * 0.03 + (q.call > 0 ? 1.4 : 0) - (this.laneBlocked(p, q) ? 0.7 : 0); if (s > bs) { bs = s; best = q; }
      }
      return best;
    }
    laneBlocked(p, q) {
      const dx = q.x - p.x, dz = q.z - p.z, d2 = dx * dx + dz * dz;
      return this.players.some((e) => { if (e.team === p.team) return false; const k = clamp(((e.x - p.x) * dx + (e.z - p.z) * dz) / d2, 0, 1); return k > 0.08 && k < 0.97 && Math.hypot(p.x + dx * k - e.x, p.z + dz * k - e.z) < 1.1; });
    }
    pass(p, to) {
      const b = this.ball, q = to || this.passTarget(p), s = p.team === 0 ? 1 : -1; let th = 0; this.release(p, 0.35); b.sd = 0; let a = p.f, sp = 14, lob = 0;
      if (q) { const d = Math.hypot(q.x - p.x, q.z - p.z); sp = clamp(9 + d * 0.62, 11, 21); const t = d / (sp * 0.82), lead = !p.gk && p.b & 4 && (q.x - p.x) * s > 1 ? clamp((this.P.L - 3 - q.x * s) * 0.5, 0, 4.5) : 0; let tx = q.x + q.vx * t * 0.85; const tz = q.z + q.vz * t * 0.85;
        // Depar basılıyken pas: top arkadaşın önündeki boşluğa atılır.
        if (lead > 1) { tx = clamp(Math.max(tx * s, q.x * s + lead), -this.P.L, this.P.L - 2) * s; th = 1; sp = clamp(sp + 2.5, 11, 21); }
        a = Math.atan2(tz - p.z, tx - p.x); if (this.laneBlocked(p, q) && d > 6) { lob = clamp(d * 0.42, 3.5, 7.5); sp = clamp(d / (2 * lob / GRAV) * 0.92, 8, 21); } }
      b.x = p.x + Math.cos(a) * 0.7; b.z = p.z + Math.sin(a) * 0.7; b.vx = Math.cos(a) * sp; b.vz = Math.sin(a) * sp; b.vy = lob || 0.6; b.spin = 0; p.f = a;
      this.emit('pass', { p: p.pid, id: p.id, th, x: r2(b.x), z: r2(b.z) });
    }

    // ------------------------------------------------------------------ top kapma
    contest(dt) {
      const b = this.ball, o = this.byId(b.own); if (!o || o.gk || o.fe > 0) return;
      for (const p of this.players) {
        if (p.team === o.team || p.stun > 0 || (b.no === p.id && b.noT > 0)) continue;
        const d = Math.hypot(b.x - p.x, b.z - p.z);
        if (p.sl > 0.3 && Math.min(d, Math.hypot(o.x - p.x, o.z - p.z)) < 1.1) { this.steal(p, o, true); return; }
        if (p.sl > 0 || p.gk) continue;
        if (d < 0.85) { p.gkT = p.gkT + dt * 2; if (p.gkT > 0.3) { p.gkT = 0; this.steal(p, o, false); return; } }
      }
    }
    steal(p, o, hard) {
      const b = this.ball; o.stun = hard ? 0.75 : 0.3; o.ch = 0; if (this.authority) p.steals++; this.warm(p.team, HEAT.steal);
      if (hard) { this.release(o, 0.9); b.vx = p.vx * 0.55; b.vz = p.vz * 0.55; b.vy = 2; b.last = p.id; } else { b.own = p.id; b.no = o.id; b.noT = 0.6; if (b.last !== p.id) { b.prev = 0; b.last = p.id; } }
      this.emit('steal', { p: p.pid, id: p.id, v: o.id, hard: hard ? 1 : 0, x: r2(b.x), z: r2(b.z) });
    }
    take() {
      const b = this.ball; if (b.own) return; let best = null, bd = 9; const sp = Math.hypot(b.vx, b.vz);
      for (const p of this.players) {
        if (p.stun > 0 || p.sl > 0.45 || (b.no === p.id && b.noT > 0)) continue;
        const d = Math.hypot(b.x - p.x, b.z - p.z);
        if (p.gk) { if (this.authority) this.save(p, d, sp); if (b.own) return; continue; }
        const reach = p.magnet > 0 ? 1.9 : 0.95;
        if (d < reach && b.y < 1.5 && d < bd) {
          if (sp > 19 && d < 0.75 && this.byId(b.last) && this.byId(b.last).team !== p.team) { b.vx *= -0.3; b.vz = b.vz * 0.5 + (b.z - p.z) * 6; b.no = p.id; b.noT = 0.25; this.emit('block', { id: p.id, x: r2(b.x), z: r2(b.z) }); return; }
          if (sp > 19) continue; bd = d; best = p;
        }
      }
      if (best) { b.own = best.id; b.spin = 0; b.fire = 0; if (b.last !== best.id) { const l = this.byId(b.last); b.prev = l && l.team === best.team ? b.last : 0; b.last = best.id; if (b.prev && l && !l.gk) this.warm(best.team, HEAT.pass); } this.emit('trap', { id: best.id }); }
    }
    stick() { const b = this.ball, p = this.byId(b.own); if (p) { b.x = p.x + Math.cos(p.f) * 0.72; b.z = p.z + Math.sin(p.f) * 0.72; b.y = BR; } }
    moveBall(dt) {
      const b = this.ball, { L, W } = this.P; b.noT = Math.max(0, b.noT - dt); b.fire = Math.max(0, b.fire - dt);
      const o = this.byId(b.own);
      if (o) {
        const r = o.gk ? 0.45 : 0.72 + Math.sin(this.tick * 0.3) * 0.07 * Math.min(1, Math.hypot(o.vx, o.vz) / 4), k = 1 - Math.exp(-26 * dt), ty = o.gk ? 1.05 : BR;
        const tx = o.x + Math.cos(o.f) * r, tz = o.z + Math.sin(o.f) * r; b.x += (tx - b.x) * k; b.z += (tz - b.z) * k; b.y += (ty - b.y) * k; b.vx = o.vx; b.vz = o.vz; b.vy = 0;
        // Topla kaleye girilebilir.
        const gw = this.goalW(b.x > 0 ? 1 : 0);
        if (!o.gk && Math.abs(b.z) < gw - BR && Math.abs(b.x) > L - BR) { if (Math.abs(b.x) > L + BR * 0.8 && this.phase === 'play' && this.authority) { this.release(o, 0.4); this.goal(b.x > 0 ? 1 : 0); } return; }
        this.bound(b, BR, 0, L, W); return;
      }
      if (b.own) b.own = 0;
      for (const p of this.players) if (p.magnet > 0 && !(b.no === p.id && b.noT > 0)) { const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz); if (d < 5.5 && d > 0.5) { b.vx += dx / d * 42 * dt; b.vz += dz / d * 42 * dt; } }
      const sp = Math.hypot(b.vx, b.vz);
      if (b.spin && sp > 3) { const a = b.spin * dt * 0.42, c = Math.cos(a), s = Math.sin(a), vx = b.vx; b.vx = vx * c - b.vz * s; b.vz = vx * s + b.vz * c; b.spin *= Math.exp(-1.1 * dt); }
      const ground = b.y <= BR + 0.02, dr = Math.exp(-(ground ? 0.62 : 0.16) * dt); b.vx *= dr; b.vz *= dr; if (ground && sp > 0.01) { const f = Math.max(0, sp * dr - 2.2 * dt) / (sp * dr); b.vx *= f; b.vz *= f; }
      b.vy -= GRAV * dt; const n = sp > 22 ? 2 : 1, h = dt / n;
      for (let i = 0; i < n; i++) {
        const ox = Math.abs(b.x); b.x += b.vx * h; b.z += b.vz * h; b.y += b.vy * h;
        if (b.y < BR) { b.y = BR; if (b.vy < -1.6) { this.emit('bounce', { v: r2(-b.vy), x: r2(b.x), z: r2(b.z) }); b.vy *= -0.58; } else b.vy = 0; }
        if (b.y > 7 - BR) { b.y = 7 - BR; b.vy = -Math.abs(b.vy) * 0.5; }
        const s = Math.sign(b.x) || 1, side = s > 0 ? 1 : 0, gw = this.goalW(side), ax = Math.abs(b.x);
        if (ax > L - BR && ox < L + GOAL.d + 1) {
          const inside = Math.abs(b.z) < gw && b.y < GOAL.h;
          if (ax > L + 0.02 || inside) {
            // Direkler ve üst direk
            if (ax < L + BR) { const pz = Math.sign(b.z) * gw, dz = b.z - pz, dx = ax - L, d = Math.hypot(dx, dz); if (d < BR + 0.07 && b.y < GOAL.h) { const nx = dx / (d || 1), nz = dz / (d || 1), v = b.vx * s * nx + b.vz * nz; if (v < 0) { b.vx -= 1.7 * v * nx * s; b.vz -= 1.7 * v * nz; this.emit('post', { x: r2(b.x), z: r2(b.z) }); } } if (GOAL.h - b.y < BR && b.vy > 0) { b.vy *= -0.6; this.emit('post', { x: r2(b.x), z: r2(b.z) }); } }
            if (ax > L + BR * 0.8 && this.phase === 'play' && this.authority) this.goal(side);
            // Ağ
            if (ax > L + GOAL.d - BR) { b.x = s * (L + GOAL.d - BR); b.vx *= -0.12; b.vz *= 0.5; }
            if (ax > L && Math.abs(b.z) > gw - BR) { b.z = Math.sign(b.z) * (gw - BR); b.vz *= -0.15; }
            if (ax > L && b.y > GOAL.h - BR) { b.y = GOAL.h - BR; b.vy = -Math.abs(b.vy) * 0.2; }
            continue;
          }
        }
        if (ax > L) b.x = s * (L - BR);
        const v = this.bound(b, BR, 0.72, L, W); if (v > 2) { b.spin *= -0.4; this.emit('wall', { v: r2(v), x: r2(b.x), y: r2(b.y), z: r2(b.z) }); }
      }
    }
    goal(side) {
      const t = side === 1 ? 0 : 1, b = this.ball; this.score[t]++;
      const l = this.byId(b.last), a = this.byId(b.prev), own = Boolean(l && l.team !== t), as = !own && a && l && a !== l && a.team === t && !a.gk ? a : null;
      if (l && !own) { l.goals++; if (l.bot && !l.gk) l.cel = 1 + this.rng.int(4); } this.players.forEach((q) => { q.ch = 0; }); this.heat[1 - t] = Math.min(1, this.heat[1 - t] + HEAT.concede); if (as) as.assists++;
      this.phase = 'goal'; this.pt = this.isOver() && this.cfg.mode !== 'first3' ? 5.8 : 6; this.kick = 1 - t; this.lastGoal = { team: t, id: l ? l.id : 0 };
      this.emit('goal', { team: t, id: l ? l.id : 0, as: as ? as.id : 0, own: own ? 1 : 0, vo: own ? 0 : b.vo || 0, hot: own ? 0 : b.hot || 0, sp: Math.round(Math.hypot(b.vx, b.vy, b.vz) * 3.6), d: l && !own ? r2(b.sd || Math.hypot(l.x - Math.sign(b.x) * this.P.L, l.z)) : 0, x: r2(b.x), z: r2(b.z) });
    }

    // ------------------------------------------------------------------ kaleci
    save(p, d, sp) {
      const b = this.ball, s = p.team === 0 ? -1 : 1; if (b.vx * s < -1 && sp > 6) return;
      const dive = p.sl > 0, reach = dive ? 1.25 : 0.95; if (d > reach || b.y > 2.5 || (b.no === p.id && b.noT > 0)) return;
      const gk = this.gkOf(p), hold = b.fire > 0 ? 0.05 : clamp(1.35 - sp / 27, 0.1, 1) * gk;
      if (sp > 9) { p.saves++; this.warm(p.team, HEAT.save); const l = this.byId(b.last); this.emit('save', { id: p.id, sh: l ? l.id : 0, x: r2(b.x), z: r2(b.z) }); }
      if (this.rng.next() < hold) { b.own = p.id; b.vx = b.vy = b.vz = 0; b.spin = 0; p.hold = 0.7 + this.rng.next() * 0.4; if (b.last !== p.id) { b.prev = 0; b.last = p.id; } }
      else { b.vx = -s * (3 + this.rng.next() * 5); b.vz = (b.z - p.z >= 0 ? 1 : -1) * (5 + this.rng.next() * 6); b.vy = 2 + this.rng.next() * 3; b.no = p.id; b.noT = 0.45; b.spin = 0; b.prev = 0; }
    }
    keeper(p, dt) {
      const b = this.ball, s = p.team === 0 ? -1 : 1, { L } = this.P, D = { gk: this.gkOf(p) }, gw = this.goalW(p.team === 0 ? 0 : 1); p.b = 0;
      if (b.own === p.id) {
        p.hold -= dt; p.ix = p.iz = 0; p.f += angDiff(p.f, s > 0 ? Math.PI : 0) * 0.15;
        if (p.hold <= 0) { p.hold = 0; let best = null, bs = -99; for (const q of this.team(p.team)) { const foe = Math.min(...this.team(1 - p.team).map((e) => Math.hypot(e.x - q.x, e.z - q.z))); const v = Math.min(foe, 6) + (q.call > 0 ? 3 : 0) - Math.abs(Math.hypot(q.x - p.x, q.z - p.z) - 11) * 0.12; if (v > bs) { bs = v; best = q; } } this.pass(p, best); }
        return;
      }
      p.hold = 0; let tx = s * (L - 0.8), tz = clamp(b.z * 0.42, -gw * 0.75, gw * 0.75); const inb = b.vx * s;
      const near = Math.hypot(b.x - s * L, b.z);
      if (!b.own && inb > 5) {
        // Kaleci de insan: şutu biraz geç ve sert vuruşlarda hatayla okur.
        const k = p.read || (p.read = { n: 0, e: 0, d: 0 }), id = b.sn || 0;
        if (k.n !== id) { k.n = id; k.e = this.rng.range(-1, 1) * (0.35 + inb * 0.045) * (1.5 - D.gk); k.d = 0.06 + this.rng.next() * 0.2 * (1.6 - D.gk); }
        if (b.noT > 0.3 - k.d && b.no === b.last) { p.ix = 0; p.iz = 0; return; }
        const t = (s * (L - 0.6) - b.x) / b.vx, z = b.z + b.vz * t + k.e;
        if (t > 0 && t < 1.3 && Math.abs(z) < gw + 0.9) { tz = clamp(z, -gw, gw); const dz = tz - p.z; if (t < 0.42 * D.gk + 0.06 && Math.abs(dz) > 0.7 && p.sl <= 0 && p.cd <= 0) { p.sl = 0.7; p.cd = 1.1; p.f = Math.sign(dz) * Math.PI / 2; p.vz = Math.sign(dz) * clamp(Math.abs(dz) / Math.max(0.16, t), 5, 10.5 * D.gk); p.vx = 0; this.emit('dive', { id: p.id }); return; } }
      } else if (near < 5.5 && !b.own) { tx = b.x; tz = b.z; } else if (near < 7.5) { tx = s * (L - 1.9); tz = b.z * 0.62; }
      const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz), k = Math.min(1, d / 0.8) * D.gk; if (d > 0.08) { p.ix = dx / d * k; p.iz = dz / d * k; } else p.ix = p.iz = 0;
    }

    // ------------------------------------------------------------------ bot zekâsı (yalnız host)
    think(dt) {
      const b = this.ball, own = this.byId(b.own);
      const eta = (p) => Math.hypot(b.x + b.vx * 0.35 - p.x, b.z + b.vz * 0.35 - p.z);
      const lead = [0, 1].map((t) => this.team(t).slice().sort((a, c) => eta(a) - eta(c))[0]);
      for (const p of this.players) {
        if (p.gk) { this.keeper(p, dt); continue; }
        if (!p.bot && !p.away) continue;
        const m = p.brain || (p.brain = { t: 0, x: 0, z: 0, b: 0, w: 0, jit: this.rng.range(-1, 1) }); m.t -= dt; m.w -= dt; m.had = b.own === p.id ? (m.had || 0) + dt : 0;
        if (m.t <= 0) { m.t = 0.07 + this.rng.next() * 0.07; this.decide(p, m, own, lead[p.team]); }
        p.ix = m.x; p.iz = m.z; p.b = m.b;
      }
    }
    go(p, m, x, z, k = 1) { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d < 0.35) { m.x = m.z = 0; return d; } const s = Math.min(1, d / 1.6) * k; m.x = dx / d * s; m.z = dz / d * s; return d; }
    decide(p, m, own, lead) {
      const b = this.ball, D = this.level(p.team), s = p.team === 0 ? 1 : -1, { L, W } = this.P, foes = this.players.filter((e) => e.team !== p.team && !e.gk), hold = m.b & 1; m.b = 0;
      const press = Math.min(...foes.map((e) => Math.hypot(e.x - p.x, e.z - p.z))), dg = Math.hypot(s * L - p.x, p.z);
      if (own === p) { this.carry(p, m, { D, s, foes, hold, press, dg, L, W }); return; }
      const mine = own && own.team === p.team, gx = -s * L;
      if (!mine && p === lead && !(own && own.gk)) {
        const t = own ? 0.12 : clamp(Math.hypot(b.x - p.x, b.z - p.z) / 9, 0, 0.7), d = this.go(p, m, b.x + b.vx * t + (own ? (gx - b.x) * 0.05 : 0), b.z + b.vz * t, 3);
        if (d > 3 && p.st > 0.2) m.b |= 4;
        if (own && d < 2.3 && p.cd <= 0 && this.rng.next() < 0.1 * D.press) m.b |= 16;
        // Tek vuruş: kale önünde gelen topa durmadan vur.
        if (!own && dg < 10 && d < 1.8 && (b.y > 0.9 || Math.hypot(b.vx, b.vz) > 7) && !(p.pb & 1)) { this.go(p, m, s * L, -Math.sign(p.z || 1) * 1.6); m.b |= 1; p.err = this.rng.range(-1, 1) * D.aim; }
        if (this.rng.next() < D.react * 0.25) m.x = m.z = 0; return;
      }
      const l = this.team(p.team).filter((q) => q !== lead && q !== own).sort((a, c) => a.id - c.id), i = Math.max(0, l.indexOf(p)), side = l.length > 1 ? (i % 2 ? 1 : -1) : -Math.sign(b.z || 1);
      if (mine) {
        // Hücum: biri arka direğe koşar, biri kanadı açar, dörtlüde sonuncu geride emniyet olur.
        const deep = l.length > 2 && i === l.length - 1, last = (s * L - b.x) * s < L * 0.95;
        const tx = deep ? b.x - s * 6 : i === 0 ? (last ? s * (L - 5) : b.x + s * 9) : b.x + s * (last ? 1 : 5), tz = deep ? b.z * 0.3 : i === 0 && last ? -Math.sign(b.z || side) * 2.6 + m.jit : side * W * 0.55 + m.jit * 2;
        this.go(p, m, clamp(tx, -L + 3, L - 3), clamp(tz, -W + 2, W - 2)); if (p.st > 0.5 && !deep) m.b |= 4;
      } else {
        const mark = foes.filter((e) => e !== own).sort((a, c) => (a.x - c.x) * s)[i % Math.max(1, foes.length - 1)] || own || b;
        const k = i === 0 ? 0.35 : 0.6; this.go(p, m, K.lerp(mark.x, gx, k * 0.6), K.lerp(mark.z, 0, k)); if (Math.hypot(mark.x - p.x, mark.z - p.z) > 6 && p.st > 0.5) m.b |= 4;
      }
      const pick = this.picks.find((q) => Math.hypot(q.x - p.x, q.z - p.z) < 7); if (pick) this.go(p, m, pick.x, pick.z);
    }
    /** Ayağında top olan bot: şut, pas ya da topla ilerleme. */
    carry(p, m, o) {
      const { D, s, foes, hold, press, dg, L, W } = o, gx = s * L, ang = Math.abs(Math.atan2(p.z, Math.abs(gx - p.x)));
      if (hold) { const want = clamp(dg / 21, 0.22, 0.85) * (press < 1.3 ? 0.7 : 1); this.go(p, m, gx, clamp(m.aim || 0, -9, 9)); if (p.ch < want) m.b = 1; else p.err = this.rng.range(-1, 1) * D.aim; return; }
      const mates = this.team(p.team).filter((q) => q !== p), called = mates.find((q) => q.call > 0 && !q.bot);
      if (called && m.had > 0.15 && this.rng.next() < 0.7) { this.go(p, m, called.x, called.z); if (!(p.pb & 2)) m.b = 2; return; }
      const clear = !foes.some((e) => (gx - e.x) * s > 0 && (e.x - p.x) * s > 0.3 && (e.x - p.x) * s < 4 && Math.abs(e.z - p.z * (1 - (e.x - p.x) / (gx - p.x))) < 0.8);
      const want = (dg < 7 ? 0.7 : dg < 11 ? 0.34 : dg < 15 ? 0.13 : dg < 19 ? 0.04 : 0) * (clear ? 1 : 0.3) * D.shoot * (this.cfg.size === 4 ? 1.7 : this.cfg.size === 2 ? 0.75 : 1);
      if (ang < 1.15 && this.rng.next() < want) { const gk = this.players.find((e) => e.gk && e.team !== p.team); m.aim = (gk && gk.z > 0 ? -1 : 1) * GOAL.w * 0.8; m.b = 1; this.go(p, m, gx, m.aim); return; }
      const tight = press < 2.2;
      if (m.had > (tight ? 0.35 : 0.9) && m.w <= 0) {
        let best = null, bv = tight ? 0.6 : 3.1;
        for (const q of mates) { const open = Math.min(...foes.map((e) => Math.hypot(e.x - q.x, e.z - q.z))), v = clamp((q.x - p.x) * s, -8, 10) * 0.26 + Math.min(open, 5) * 0.45 - (this.laneBlocked(p, q) ? 1.6 : 0) - (Math.hypot(q.x - p.x, q.z - p.z) < 3 ? 2 : 0) + (Math.hypot(gx - q.x, q.z) < 9 ? 0.8 : 0) + (q.bot ? 0 : 0.8); if (v > bv) { bv = v; best = q; } }
        m.w = 0.4; if (best && this.rng.next() < 0.7 && !(p.pb & 2)) { this.go(p, m, best.x, best.z); m.b = (best.x - p.x) * s > 3 && !tight && this.rng.next() < 0.35 ? 6 : 2; return; }
      }
      if (press < 1.5 && p.fc <= 0 && p.st > 0.35 && !(p.pb & 8) && this.rng.next() < D.skill * (this.cfg.size === 2 ? 0.35 : 1)) m.b |= 8;
      // Topla ilerle, yakındaki rakiplerden kaçın.
      let tx = gx - p.x, tz = m.jit * W * 0.45 * clamp((dg - 8) / 12, 0, 1) - p.z; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
      for (const e of foes) { const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz); if (d < 4.2 && -dx * s > -0.8) { const k = (4.2 - d) / 4.2 * 1.6, side = Math.sign(dz || m.jit); tx += dx / d * k * 0.3; tz += side * k; } }
      if (Math.abs(p.z) > W - 1.6) tz -= Math.sign(p.z) * 0.9;
      const n = Math.hypot(tx, tz) || 1; m.x = tx / n; m.z = tz / n; if (p.st > 0.25 && dg > 7) m.b |= 4;
    }

    // ------------------------------------------------------------------ çılgın kip
    tickPowers(dt) {
      for (let i = 0; i < 2; i++) this.bigGoal[i] = Math.max(0, this.bigGoal[i] - dt);
      if (this.cfg.mode !== 'chaos') return;
      this.pickT -= dt; if (this.pickT <= 0) { this.pickT = 6.5; if (this.picks.length < 3) { const k = this.rng.pick(POWERS); this.picks.push({ id: this.nextId++, k, x: r2(this.rng.range(-0.75, 0.75) * this.P.L), z: r2(this.rng.range(-0.75, 0.75) * this.P.W) }); this.emit('spawn', { k }); } }
      for (const p of this.players) if (!p.gk) { const i = this.picks.findIndex((q) => Math.hypot(q.x - p.x, q.z - p.z) < 1.1); if (i < 0) continue; const q = this.picks.splice(i, 1)[0];
        if (q.k === 'rocket') p.rocket = 15; if (q.k === 'turbo') p.turbo = 7; if (q.k === 'magnet') p.magnet = 7; if (q.k === 'freeze') this.players.forEach((e) => { if (e.team !== p.team && !e.gk) e.frz = 3.2; }); if (q.k === 'goal') this.bigGoal[p.team === 0 ? 1 : 0] = 9;
        this.emit('power', { p2: p.pid, id: p.id, k: q.k, x: q.x, z: q.z }); }
    }

    // ------------------------------------------------------------------ ağ görüntüsü
    snapshot() {
      const b = this.ball;
      return { cfg: this.cfg, t: this.tick, ph: this.phase, pt: r3(this.pt), tm: r2(this.time), ot: this.ot ? 1 : 0, sc: this.score.slice(), pq: r2(this.pickT), lg: this.lastGoal, k: this.kick, w: this.winner, pk: this.picks, bg: this.bigGoal.map(r2), ni: this.nextId, ht: this.heat.map(r3), sh: this.shots, po: this.poss.map(Math.round),
        b: ['x', 'y', 'z', 'vx', 'vy', 'vz', 'spin', 'noT', 'fire', 'sd'].map((k) => r3(b[k])).concat(b.own, b.last, b.prev, b.no, b.vo || 0, b.hot || 0),
        p: this.players.map((p) => [p.id, p.pid, p.name, p.team, (p.bot ? 1 : 0) | (p.gk ? 2 : 0) | (p.away ? 4 : 0), p.skin, p.goals, p.assists, p.saves, p.steals, PLAYER_KEYS.map((k) => r3(p[k]))]) };
    }
    apply(s) {
      this.tick = s.t; this.phase = s.ph; this.pt = s.pt; this.time = s.tm; this.ot = !!s.ot; this.score = s.sc.slice(); this.kick = s.k; this.winner = s.w; this.picks = s.pk.slice(); this.bigGoal = s.bg.slice(); this.nextId = s.ni; this.pickT = s.pq; this.lastGoal = s.lg; this.heat = s.ht.slice(); this.shots = s.sh.slice(); this.poss = s.po.slice();
      const b = this.ball;['x', 'y', 'z', 'vx', 'vy', 'vz', 'spin', 'noT', 'fire', 'sd', 'own', 'last', 'prev', 'no', 'vo', 'hot'].forEach((k, i) => { b[k] = s.b[i]; });
      const old = new Map(this.players.map((p) => [p.id, p]));
      this.players = s.p.map((a) => { const p = old.get(a[0]) || { id: a[0], key: 'p' + a[0], y: 0 };[p.id, p.pid, p.name, p.team] = a; p.bot = !!(a[4] & 1); p.gk = !!(a[4] & 2); p.away = !!(a[4] & 4);[, , , , , p.skin, p.goals, p.assists, p.saves, p.steals] = a; PLAYER_KEYS.forEach((k, i) => { p[k] = a[10][i]; }); return p; });
    }
  }
  Object.assign(root.GOL || (root.GOL = {}), { Sim, PITCH, GOAL, BR, POWERS, DIFF, CORNER, PERFECT, FEINT });
  if (typeof module === 'object' && module.exports) module.exports = root.GOL;
})(typeof window !== 'undefined' ? window : globalThis);
