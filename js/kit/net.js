/*
 * Çok oyunculu katman (CaYaGame odaları üzerinde), bütün 3D oyunlarımızda ortak.
 *
 * Odadaki host simülasyonu yetkili çalıştırır (60 Hz) ve saniyede 15 kez anlık görüntü yollar.
 * İstemciler aynı simülasyonu kendi girişleriyle hemen ilerletir. Görüntü gelince durumu ona eşitler,
 * host'un henüz işlemediği kendi girişlerini yeniden oynatır ve aradaki farkı birkaç karede eritir.
 * Girişler adım adım gider (saniyede 20 paket, 3'er adım), host her adımda sıradakini işler; böylece
 * iki taraf aynı girişle aynı sonucu bulur ve düzeltme neredeyse hiç görünmez.
 *
 * Oyunun sim'i şunları sağlar: authority, tick, players[{pid,bot,away}], bodies(), setInput(pid,[x,z,b]),
 * step(), takeEvents(), snapshot(), apply(s), addPlayer(info), removePlayer(pid) -> saklanacak kayıt.
 *
 * Oda durumu: cfg, phase (lobby|playing|ended), players.<kimlik>.ready / .team / .skin
 */
(function (root) {
  'use strict';
  const K = root.K;
  const STEP = K.STEP;
  const SNAP_EVERY = 4;      // adım: 15 Hz
  const SEND_EVERY = 3;      // adım: 20 Hz
  const QUEUE_MAX = 14, QUEUE_KEEP = 4, PENDING_MAX = 90, STALL = 1.5;

  /** Girişi ağ üzerinden gidecek hâliyle yuvarlar; iki taraf da bunu kullanır. */
  const quant = (i) => [Math.round(K.clamp(i.x || 0, -1, 1) * 100), Math.round(K.clamp(i.z || 0, -1, 1) * 100), i.b | 0];

  /** Çizim için: her gövdenin önceki adımı, şimdiki adımı ve eriyen düzeltme payı. */
  const Smooth = {
    save(sim) { for (const b of sim.bodies()) { b.px = b.x; b.py = b.y; b.pz = b.z; } },
    place(sim, alpha) {
      for (const b of sim.bodies()) {
        if (b.px === undefined || Math.abs(b.x - b.px) + Math.abs(b.z - b.pz) + Math.abs(b.y - b.py) > 3) { b.px = b.x; b.py = b.y; b.pz = b.z; }
        b.rx = K.lerp(b.px, b.x, alpha) + (b.ox || 0); b.ry = K.lerp(b.py, b.y, alpha) + (b.oy || 0); b.rz = K.lerp(b.pz, b.z, alpha) + (b.oz || 0);
      }
    },
    decay(sim, dt) { const k = Math.exp(-dt * 12); for (const b of sim.bodies()) if (b.ox || b.oy || b.oz) { b.ox *= k; b.oy *= k; b.oz *= k; } },
  };

  /** Tek oyunculu oturum. */
  class LocalSession {
    constructor(sim, me, mes) { this.kind = 'local'; this.sim = sim; this.me = me; this.mes = mes || (me ? [me] : []); this.acc = 0; Smooth.save(sim); Smooth.place(sim, 1); }
    update(dt, inp) {
      const sim = this.sim, ev = [];
      this.acc = Math.min(this.acc + dt, STEP * 6);
      const qs = (Array.isArray(inp) ? inp : [inp]).map(quant);
      while (this.acc >= STEP) { this.acc -= STEP; Smooth.save(sim); this.mes.forEach((m, i) => { if (qs[i]) sim.setInput(m, qs[i]); }); sim.step(); ev.push(...sim.takeEvents()); }
      Smooth.place(sim, this.acc / STEP);
      return ev;
    }
  }

  class Net {
    /** game: { defaults, normalize(cfg), createSim(cfg, authority), predictEvents, snapDist } */
    constructor(G, game, hooks) {
      this.G = G; this.R = G.rooms; this.game = game; this.hooks = hooks || {};
      this.kind = 'net'; this.sim = null; this.cfg = game.normalize({}); this.phase = 'lobby'; this.isHost = false;
      this.off = {}; this.kept = {}; this.resetFlow();
      this.offs = [];
      const on = (ev, fn) => this.offs.push(G.on(ev, fn));
      on('message', (m) => this.onMessage(m.from, m.data));
      on('state', (s) => this.onState(s.key, s.value));
      on('host', () => this.onHost());
      on('player-join', (p) => this.onJoin(p));
      on('player-update', (p) => this.onConn(p, p && p.connected === false));
      on('player-disconnect', (p) => this.onConn(p, true));
      on('player-reconnect', (p) => this.onConn(p, false));
      on('player-leave', (p) => this.onLeave(p));
      on('start', () => { if (this.isHost && this.phase === 'lobby') this.emit('start'); });
      on('room-sync', () => this.resync());
      on('visibility', (d) => { if (d && !d.hidden) this.resync(); });
      on('net', (d) => { if (!d || d.online !== false || d.rejoined) this.resync(); });
    }
    get me() { return this.R.me; }
    emit(n, a) { if (this.hooks[n]) this.hooks[n](a); }
    dispose() { this.offs.forEach((f) => { if (typeof f === 'function') f(); }); this.offs = []; }
    resetFlow() {
      this.acc = 0; this.seq = 0; this.pending = []; this.batch = []; this.queues = {}; this.acks = {}; this.last = {};
      this.outEv = []; this.inEv = []; this.sinceSnap = 0; this.sinceSync = 0; this.stalled = false;
    }
    quiet(p) { if (p && p.catch) p.catch(() => {}); return p; }

    // ------------------------------------------------------------------ oda
    enter() {
      const st = this.R.state, info = this.R.info;
      this.isHost = this.R.isHost;
      this.cfg = this.game.normalize(st.cfg || (info && info.mode ? { mode: info.mode } : {}));
      this.phase = st.phase || 'lobby';
      if (this.isHost && !st.cfg) this.quiet(this.R.setState('cfg', this.cfg));
      if (this.isHost && !st.phase) this.quiet(this.R.setState('phase', 'lobby'));
      this.emit('lobby');
      if (this.phase !== 'lobby' && !this.isHost) this.askSync();
      // Boşalan odaya host olarak dönen oyuncu: elde simülasyon yok, lobiye al.
      if (this.phase !== 'lobby' && this.isHost && !this.sim) this.toLobby();
    }
    playerState(pid) { const pre = 'players.' + pid + '.', out = {}, st = this.R.state; for (const k in st) if (k.startsWith(pre)) out[k.slice(pre.length)] = st[k]; return out; }
    setMy(key, value) { return this.R.setMyState(key, value).then(() => this.emit('lobby')).catch(() => {}); }
    setCfg(patch) {
      if (!this.isHost) return;
      this.cfg = this.game.normalize(Object.assign({}, this.cfg, patch));
      this.quiet(this.R.setState('cfg', this.cfg)); this.emit('lobby');
    }
    onState(key, value) {
      if (key === 'cfg' && value) { this.cfg = this.game.normalize(value); this.emit('lobby'); }
      else if (key === 'phase') {
        if (this.phase === (value || 'lobby')) return;
        this.phase = value || 'lobby';
        if (this.phase === 'lobby') { this.sim = null; this.resetFlow(); }
        this.emit('phase', this.phase);
      } else if (key.startsWith('players.')) this.emit('lobby');
    }
    /** Oda sahibi dışındaki bağlı oyuncuların hepsi hazır mı? Kimse yoksa true. */
    allReady() { return this.R.players.filter((p) => !p.spectator && p.id !== this.R.hostId && p.connected !== false).every((p) => !!this.playerState(p.id).ready); }

    infoOf(p) { const ps = this.playerState(p.id); return Object.assign({ pid: p.id, name: p.name || '', skin: ps.skin | 0, team: ps.team === 0 || ps.team === 1 ? ps.team : undefined }, this.kept[p.id] ? { kept: this.kept[p.id] } : {}); }
    addHuman(p) { if (p.spectator || this.sim.players.some((x) => x.pid === p.id)) return; this.sim.addPlayer(this.infoOf(p)); delete this.kept[p.id]; }

    startMatch() {
      if (!this.isHost || !this.allReady()) return false;
      this.resetFlow(); this.kept = {};
      this.sim = this.game.createSim(Object.assign({}, this.cfg, { seed: (Date.now() & 0x7fffffff) || 1 }), true);
      this.R.players.forEach((p) => this.addHuman(p));
      this.sim.begin();
      Smooth.save(this.sim); Smooth.place(this.sim, 1);
      this.phase = 'playing';
      this.quiet(this.R.setState('phase', 'playing')); this.quiet(this.R.setProps({ started: true }));
      this.emit('phase', 'playing'); this.broadcast();
      return true;
    }
    toLobby() {
      if (!this.isHost) return;
      this.sim = null; this.resetFlow(); this.phase = 'lobby';
      this.quiet(this.R.setState('phase', 'lobby')); this.quiet(this.R.setProps({ started: false }));
      this.emit('phase', 'lobby');
    }
    leave() { this.dispose(); this.sim = null; return this.quiet(this.R.leave()); }

    // ------------------------------------------------------------------ katılma, ayrılma, host devri
    onJoin(p) {
      if (p && this.off[p.id]) { this.onConn(p, false); return; }
      if (this.isHost && this.sim) { this.addHuman(p); this.broadcast(); }
      this.emit('lobby');
    }
    onConn(p, isOff) {
      if (!p || !p.id) return;
      if (Boolean(this.off[p.id]) !== isOff) {
        if (isOff) this.off[p.id] = true; else delete this.off[p.id];
        if (this.isHost && this.sim) {
          const x = this.sim.players.find((q) => q.pid === p.id);
          if (x) x.away = isOff; else if (!isOff) this.addHuman(p);
          delete this.queues[p.id]; delete this.acks[p.id]; this.broadcast();
        }
        this.emit('conn', { player: p, off: isOff });
      }
      this.emit('lobby');
    }
    onLeave(p) {
      if (!p) return;
      delete this.off[p.id]; delete this.queues[p.id]; delete this.acks[p.id];
      if (this.isHost && this.sim) { const k = this.sim.removePlayer(p.id); if (k) this.kept[p.id] = k; this.broadcast(); }
      this.emit('lobby');
    }
    askSync() { this.sinceSync = 0; this.quiet(this.R.send({ k: 'sync' }, { to: 'host' })); }
    resync() {
      if (!this.R.inRoom) return;
      if (this.R.isHost !== this.isHost) this.onHost();
      if (this.isHost) { this.acc = 0; if (this.sim) { this.R.players.forEach((p) => this.addHuman(p)); this.broadcast(); } }
      else if (this.phase !== 'lobby') this.askSync();
      this.emit('lobby');
    }
    onHost() {
      const was = this.isHost; this.isHost = this.R.isHost;
      if (this.isHost && !was) {
        if (this.sim) {
          // Host bize geçti: elimizdeki simülasyon yetkili olur.
          this.resetFlow(); this.sim.authority = true;
          const ids = new Set(this.R.players.map((p) => p.id));
          this.sim.players.slice().forEach((p) => { if (!p.bot && !ids.has(p.pid)) this.sim.removePlayer(p.pid); });
          this.R.players.forEach((p) => { this.addHuman(p); const x = this.sim.players.find((q) => q.pid === p.id); if (x) x.away = p.connected === false; });
          this.broadcast();
        } else if (this.phase !== 'lobby') this.toLobby();
        this.emit('host', true);
      } else if (!this.isHost && was) { if (this.sim) this.sim.authority = false; this.resetFlow(); this.emit('host', false); }
      this.emit('lobby');
    }

    // ------------------------------------------------------------------ mesajlar
    onMessage(from, d) {
      if (!d || typeof d !== 'object') return;
      if (d.k === 'i' && this.isHost && this.sim) this.receiveInputs(from, d);
      else if (d.k === 'sync' && this.isHost && this.sim) { const p = this.R.players.find((x) => x.id === from); if (p) this.addHuman(p); delete this.queues[from]; delete this.acks[from]; this.broadcast(); }
      else if (d.k === 's' && !this.isHost && from === this.R.hostId) this.receiveSnap(d);
    }
    receiveInputs(from, d) {
      if (!Array.isArray(d.a) || !Number.isInteger(d.s)) return;
      const q = this.queues[from] || (this.queues[from] = []);
      const known = q.length ? q[q.length - 1].s : (this.acks[from] === undefined ? -1 : this.acks[from]);
      const first = d.s - d.a.length + 1;
      d.a.slice(0, 30).forEach((r, i) => {
        const s = first + i;
        if (s <= known || !Array.isArray(r)) return;
        q.push({ s, i: quant({ x: (+r[0] || 0) / 100, z: (+r[1] || 0) / 100, b: (r[2] | 0) & 255 }) });
      });
      if (q.length > QUEUE_MAX) q.splice(0, q.length - QUEUE_KEEP);
    }
    broadcast() {
      if (!this.sim) return;
      this.sinceSnap = 0;
      const e = this.outEv.splice(0).slice(-60);
      this.quiet(this.R.send({ k: 's', s: this.sim.snapshot(), a: this.acks, e }, { to: 'others' }));
    }
    receiveSnap(d) {
      if (!d.s) return;
      let fresh = false;
      if (!this.sim || !this.sim.compatible(d.s)) {
        this.sim = this.game.createSim(d.s.cfg, false); fresh = true;
        this.pending = []; this.batch = [];
      }
      const sim = this.sim, alpha = this.acc / STEP, old = new Map();
      if (!fresh) for (const b of sim.bodies()) if (b.rx !== undefined) old.set(b.key, [b.rx, b.ry, b.rz]);
      sim.apply(d.s);
      const ack = d.a && d.a[this.me];
      if (ack === undefined) { if (this.pending.length > 20) this.pending.splice(0, this.pending.length - 20); } else this.pending = this.pending.filter((p) => p.s > ack);
      Smooth.save(sim);
      for (const p of this.pending) { Smooth.save(sim); sim.setInput(this.me, p.i); sim.step(); }
      sim.takeEvents();
      const lim = this.game.snapDist || 4;
      for (const b of sim.bodies()) {
        const o = old.get(b.key); b.ox = b.oy = b.oz = 0;
        if (!o || b.px === undefined) continue;
        const ex = o[0] - K.lerp(b.px, b.x, alpha), ey = o[1] - K.lerp(b.py, b.y, alpha), ez = o[2] - K.lerp(b.pz, b.z, alpha);
        if (ex * ex + ey * ey + ez * ez < lim * lim) { b.ox = ex; b.oy = ey; b.oz = ez; }
      }
      Smooth.place(sim, alpha);
      this.sinceSync = 0; this.stalled = false;
      const mine = this.game.predictEvents || [];
      for (const e of d.e || []) if (!(e.p === this.me && mine.includes(e.e))) this.inEv.push(e);
      if (fresh) this.emit('sim', sim);
    }

    // ------------------------------------------------------------------ kare
    update(dt, inp) {
      const sim = this.sim; if (!sim) { this.sinceSync += dt; if (this.sinceSync > 1.5 && !this.isHost && this.phase !== 'lobby') this.askSync(); return []; }
      const q = quant(inp), out = this.inEv.splice(0);
      this.acc = Math.min(this.acc + dt, STEP * (this.isHost ? 30 : 8));
      if (!this.isHost) {
        this.sinceSync += dt;
        if (this.sinceSync > STALL) { if (!this.stalled) { this.stalled = true; } if (this.sinceSync > STALL + 2) { this.sinceSync = STALL; this.quiet(this.R.send({ k: 'sync' }, { to: 'host' })); } this.acc = 0; return out; }
      }
      while (this.acc >= STEP) {
        this.acc -= STEP; Smooth.save(sim);
        if (this.isHost) this.hostStep(sim, q, out); else this.clientStep(sim, q, out);
      }
      Smooth.decay(sim, dt); Smooth.place(sim, this.acc / STEP);
      return out;
    }
    hostStep(sim, q, out) {
      for (const p of sim.players) {
        if (p.bot) continue;
        if (p.pid === this.me) { sim.setInput(p.pid, q); continue; }
        const queue = this.queues[p.pid];
        if (queue && queue.length) { const n = queue.shift(); this.last[p.pid] = n.i; this.acks[p.pid] = n.s; sim.setInput(p.pid, n.i); }
        else if (this.off[p.pid]) sim.setInput(p.pid, [0, 0, 0]);
      }
      sim.step();
      const ev = sim.takeEvents(); out.push(...ev); this.outEv.push(...ev);
      if (sim.phase === 'end' && this.phase === 'playing') { this.phase = 'ended'; this.quiet(this.R.setState('phase', 'ended')); this.broadcast(); }
      if (++this.sinceSnap >= SNAP_EVERY) this.broadcast();
    }
    clientStep(sim, q, out) {
      this.seq++; this.pending.push({ s: this.seq, i: q }); if (this.pending.length > PENDING_MAX) this.pending.shift();
      this.batch.push(q);
      sim.setInput(this.me, q); sim.step();
      const mine = this.game.predictEvents || [];
      for (const e of sim.takeEvents()) if (e.p === this.me && mine.includes(e.e)) out.push(e);
      if (this.batch.length >= SEND_EVERY) { this.quiet(this.R.send({ k: 'i', s: this.seq, a: this.batch }, { to: 'host' })); this.batch = []; }
    }
  }

  Object.assign(K, { Net, LocalSession, Smooth, quant });
  if (typeof module === 'object' && module.exports) module.exports = K;
})(typeof window !== 'undefined' ? window : globalThis);
