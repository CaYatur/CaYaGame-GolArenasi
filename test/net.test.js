'use strict';
// Gerçek ağ katmanı (js/kit/net.js) gecikmeli sahte bir odada çalışır.
const test = require('node:test');
const assert = require('node:assert/strict');
global.window = global; require('../js/kit/core.js'); require('../js/kit/net.js'); const K = global.K, GOL = require('../js/sim.js');
const game = { normalize: (c) => Object.assign({ mode: 'match', size: 3, mins: 2, diff: 'normal' }, c), createSim: (c, a) => new GOL.Sim(c, a), predictEvents: ['kick', 'pass', 'slide', 'feint'], snapDist: 3.5 };

/** Gecikmeli oda; saat elle ilerler. */
class Room {
  constructor(lag) { this.lag = lag; this.now = 0; this.q = []; this.state = {}; this.peers = []; this.hostId = null; this.bytes = 0; }
  join(id) {
    const room = this, on = {}, G = { on: (e, f) => { (on[e] || (on[e] = [])).push(f); return () => { on[e] = on[e].filter((x) => x !== f); }; } }, peer = { id, name: id, connected: true, fire: (e, d) => (on[e] || []).slice().forEach((f) => f(d)) };
    G.rooms = {
      me: id, code: 'TEST', inRoom: true, info: {}, get isHost() { return room.hostId === id; }, get hostId() { return room.hostId; }, get state() { return room.state; }, get players() { return room.peers; }, setProps: async () => {}, leave: async () => {},
      setState: async (k, v) => { room.state[k] = v; room.peers.forEach((p) => p.fire('state', { key: k, value: v })); }, setMyState: async (k, v) => { room.state[`players.${id}.${k}`] = v; },
      send: async (d, o) => { const s = JSON.stringify(d); room.bytes = Math.max(room.bytes, s.length); room.peers.filter((p) => (o.to === 'host' ? p.id === room.hostId : p.id !== id)).forEach((p) => room.q.push({ t: room.now + room.lag, p, m: { from: id, data: JSON.parse(s) } })); },
    };
    if (!this.hostId) this.hostId = id; this.peers.push(peer); peer.net = new K.Net(G, game, {}); peer.net.enter(); this.peers.forEach((p) => { if (p !== peer) p.fire('player-join', peer); }); return peer;
  }
  leave(peer) { this.peers = this.peers.filter((p) => p !== peer); if (this.hostId === peer.id) { this.hostId = this.peers[0].id; this.peers.forEach((p) => p.fire('host')); } this.peers.forEach((p) => p.fire('player-leave', peer)); }
  run(ms, input = () => ({ x: 0, z: 0, b: 0 }), each) { for (let t = 0; t < ms; t += 16) { this.now += 16; const due = this.q.filter((m) => m.t <= this.now); this.q = this.q.filter((m) => m.t > this.now); due.forEach((m) => m.p.fire('message', m.m)); this.peers.forEach((p) => p.net.update(0.016, input(p.id, this.now))); if (each) each(); } }
}
const at = (net, pid) => net.sim.players.find((p) => p.pid === pid);

test('istemci kendini hemen görür, host ile aynı yere varır, host devri maçı sürdürür', async () => {
  const room = new Room(80), h = room.join('h'), c = room.join('c'); room.state['players.c.ready'] = true; assert.ok(h.net.startMatch()); room.run(4500); assert.equal(c.net.sim.phase, 'play');
  let jump = 0, last = null; room.run(3000, (id, t) => (id === 'c' ? { x: Math.sin(t / 400), z: Math.cos(t / 300), b: 4 } : { x: 0, z: 0, b: 0 }), () => { const p = at(c.net, 'c'); if (last && c.net.sim.phase === 'play') jump = Math.max(jump, Math.hypot(p.rx - last[0], p.rz - last[1])); last = [p.rx, p.rz]; });
  assert.ok(jump < 0.9, 'sıçrama ' + jump.toFixed(2)); room.run(500); const a = at(h.net, 'c'), b = at(c.net, 'c'); assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 0.7, 'uzak kaldı'); assert.ok(room.bytes < 6000, room.bytes + ' bayt');
  h.net.sim.score[0] = 2; room.run(400); assert.equal(c.net.sim.score[0], 2); room.leave(h); const tick = c.net.sim.tick; room.run(2000); assert.ok(c.net.isHost && c.net.sim.authority); assert.ok(c.net.sim.tick > tick + 100); assert.ok(c.net.sim.score[0] >= 2); assert.equal(c.net.sim.players.filter((p) => !p.bot).length, 1);
  const late = room.join('g'); room.run(800); assert.ok(late.net.sim && at(c.net, 'g') && at(late.net, 'g')); assert.equal(late.net.sim.score[0], c.net.sim.score[0]);
});
