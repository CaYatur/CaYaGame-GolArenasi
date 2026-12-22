'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const GOL = require('../js/sim.js');
const make = (cfg, seed = 7) => new GOL.Sim(Object.assign({ mode: 'match', size: 3, mins: 2, diff: 'normal', seed }, cfg), true);
const until = (s, f, max = 60 * 900) => { let n = 0; while (!f(s) && n++ < max) s.step(); assert.ok(n <= max, 'zaman aşımı'); };

for (const mode of ['match', 'chaos', 'first3']) for (const size of [2, 3, 4]) test(`${mode} ${size}: maç biter, sayılar sağlam kalır`, () => {
  const s = make({ mode, size }, 31 + size); s.begin(); const goals = [0, 0]; let n = 0;
  while (s.phase !== 'end' && n++ < 60 * 900) {
    s.step(); for (const e of s.takeEvents()) if (e.e === 'goal') goals[e.team]++;
    const b = s.ball; assert.ok([b.x, b.y, b.z, b.vx, b.vy, b.vz].every(Number.isFinite)); assert.ok(Math.abs(b.x) < s.P.L + 3 && Math.abs(b.z) < s.P.W + 1 && b.y > -0.1, 'top sahadan çıktı');
    for (const p of s.players) assert.ok(Number.isFinite(p.x + p.z + p.f + p.st));
  }
  assert.equal(s.phase, 'end'); assert.deepEqual([...s.score], goals); assert.ok(s.winner === 0 || s.winner === 1); if (mode === 'first3') assert.equal(Math.max(...s.score), 3);
});

test('kaleye giden şut gol olur ve atana yazılır', () => {
  const s = make({}); s.addPlayer({ pid: 'me', name: 'A', skin: 0, team: 0 }); s.begin(); until(s, (q) => q.phase === 'play'); s.takeEvents(); s.players = s.players.filter((p) => !p.gk);
  const me = s.players.find((p) => p.pid === 'me'); s.players.forEach((p, i) => { if (p !== me) { p.x = -10; p.z = i; } }); Object.assign(me, { x: 12, z: 0, f: 0, vx: 0, vz: 0 }); s.ball.own = me.id; s.ball.x = 12.7; s.ball.z = 0;
  let g; for (let i = 0; i < 200 && !g; i++) { s.setInput('me', [100, 0, i < 24 ? 1 : 0]); s.step(); g = s.takeEvents().find((e) => e.e === 'goal'); } assert.ok(g); assert.equal(g.id, me.id); assert.equal(me.goals, 1); assert.deepEqual([...s.score], [1, 0]);
});

test('anlık görüntü: karşı taraf aynı yerden aynı sonuca yürür', () => {
  for (const mode of ['match', 'chaos']) {
    const a = make({ mode }, 12); a.addPlayer({ pid: 'me', name: 'A', skin: 0, team: 0 }); a.begin(); until(a, (q) => q.phase === 'play'); for (let i = 0; i < 700; i++) a.step(); until(a, (q) => q.phase === 'play');
    const raw = JSON.stringify(a.snapshot()), snap = JSON.parse(raw), b = new GOL.Sim(snap.cfg, false); b.apply(snap); assert.ok(b.compatible(snap)); assert.ok(raw.length < 6000, raw.length + ' bayt');
    assert.equal(b.phase, a.phase); assert.deepEqual([...b.score], [...a.score]); assert.ok(Math.abs(a.ball.x - b.ball.x) < 0.01); assert.equal(b.players.length, a.players.length);
    for (let i = 0; i < 12; i++) for (const q of [a, b]) { q.setInput('me', [80, 40, 4]); q.step(); } const f = (q) => q.players.find((p) => p.pid === 'me'); assert.ok(Math.hypot(f(a).x - f(b).x, f(a).z - f(b).z) < 0.6, 'öngörü uzaklaştı');
  }
});

test('katılan botun yerini alır, ayrılanın yerine bot geçer, skor kalır', () => {
  const s = make({}); s.addPlayer({ pid: 'a', name: 'A', skin: 0, team: 0 }); s.begin(); until(s, (q) => q.phase === 'play'); s.score[0] = 2; const n = s.players.length;
  s.addPlayer({ pid: 'b', name: 'B', skin: 1, team: 1 }); assert.equal(s.players.length, n); const b = s.players.find((p) => p.pid === 'b'); assert.equal(b.team, 1); b.goals = 1;
  const kept = s.removePlayer('b'); assert.equal(s.players.length, n); assert.ok(!s.players.some((p) => p.pid === 'b')); assert.deepEqual([...s.score], [2, 0]);
  s.addPlayer({ pid: 'b', name: 'B', skin: 1, team: 1, kept }); assert.equal(s.players.find((p) => p.pid === 'b').goals, 1); for (const t of [0, 1]) assert.equal(s.players.filter((p) => p.team === t && !p.gk).length, 3);
});

test('sekiz kişi 4\'e 4 oynayabilir, dört kişi 2\'ye 2 sığar', () => {
  const s = make({ size: 4 }); for (let i = 0; i < 8; i++) s.addPlayer({ pid: 'p' + i, name: 'P' + i, skin: i % 6 }); s.begin(); assert.equal(s.players.filter((p) => !p.bot).length, 8); for (const t of [0, 1]) assert.equal(s.players.filter((p) => p.team === t && !p.gk && !p.bot).length, 4);
  const q = make({ size: 2 }); for (let i = 0; i < 4; i++) q.addPlayer({ pid: 'p' + i, name: 'P' + i, skin: i, team: i % 2 }); q.begin(); assert.equal(q.players.filter((p) => !p.bot).length, 4); assert.equal(q.players.length, 6);
});

/** Bir insan, yanında ayrı duran öbürleri; top insanda, saha boş. */
function solo(cfg) {
  const s = make(Object.assign({}, cfg)); s.addPlayer({ pid: 'me', name: 'A', skin: 0, team: 0 }); s.begin(); until(s, (q) => q.phase === 'play'); s.takeEvents(); s.think = () => {};
  const me = s.players.find((p) => p.pid === 'me'); s.players.forEach((p, i) => { if (p !== me && !p.gk) Object.assign(p, { x: -15, z: i * 1.5 - 6, vx: 0, vz: 0, ix: 0, iz: 0, b: 0 }); }); Object.assign(me, { x: 4, z: 0, f: 0, vx: 0, vz: 0 }); s.ball.own = me.id; s.ball.x = 4.7; s.ball.z = 0; return { s, me };
}
const shot = (hold) => { const { s } = solo(); let k; for (let i = 0; i < 90 && !k; i++) { s.setInput('me', [100, 0, i < hold ? 1 : 0]); s.step(); k = s.takeEvents().find((e) => e.e === 'kick'); } return { k, v: Math.hypot(s.ball.vx, s.ball.vz) }; };

test('yeşilde bırakılan şut tam vuruştur ve aynı güçteki sıradan şuttan hızlıdır', () => { const a = shot(25), p = shot(39), f = shot(60); assert.equal(a.k.pf, 0); assert.equal(p.k.pf, 1); assert.equal(f.k.pf, 0); assert.ok(p.v > a.v); });

test('çalım: top alınamaz, dipteki rakip boşa düşer, bekleme süresi işler', () => {
  const { s, me } = solo(), foe = s.players.find((p) => p.team === 1 && !p.gk); Object.assign(foe, { x: 5.4, z: 0 }); s.setInput('me', [100, 0, 8]); s.step(); const e = s.takeEvents().find((q) => q.e === 'feint');
  assert.ok(e && e.v === foe.id && foe.stun > 0.3); for (let i = 0; i < 19; i++) { foe.x = me.x; foe.z = me.z; foe.stun = 0; s.step(); assert.equal(s.ball.own, me.id); }
  s.setInput('me', [100, 0, 0]); s.step(); s.setInput('me', [100, 0, 8]); s.takeEvents(); s.step(); assert.ok(!s.takeEvents().some((q) => q.e === 'feint'));
});

test('takım ateşi dolunca sert şut alev alır ve ateş biter; botlar insanın ateşini harcamaz', () => {
  const { s, me } = solo(); s.warm(0, 2); assert.ok(s.takeEvents().some((e) => e.e === 'hot')); const bot = s.players.find((p) => p.team === 0 && p.bot && !p.gk); s.ball.own = bot.id; Object.assign(bot, { x: 8, z: 0 }); s.shoot(bot, 0.8); assert.equal(s.heat[0], 1);
  s.ball.own = me.id; s.shoot(me, 0.8); assert.equal(s.heat[0], 0); assert.ok(s.ball.fire > 0); const k = s.takeEvents().filter((e) => e.e === 'kick').pop(); assert.equal(k.hot, 1);
});

test('havadaki topa sırtı dönük vuruş rövaşatadır, boşluğa pas öne gider', () => {
  const { s, me } = solo(); Object.assign(s.ball, { own: 0, x: 4, y: 1.1, z: 0.3 }); me.f = Math.PI; me.ix = me.iz = 0; s.shoot(me, 0.6); assert.equal(s.takeEvents().find((e) => e.e === 'kick').vo, 2); assert.ok(Number.isFinite(s.ball.vx));
  const q = solo(), mate = q.s.players.find((p) => p.team === 0 && p.bot && !p.gk); Object.assign(mate, { x: 9, z: 4 }); q.me.ix = 1; q.me.iz = 0.6; const slope = (b) => { q.me.b = b; q.s.ball.own = q.me.id; q.s.pass(q.me); return Math.atan2(q.s.ball.vz, q.s.ball.vx); }, n = slope(0), th = slope(4); assert.ok(th < n - 0.05);
});

test('golden sonra atan takımdaki insan sevincini seçer', () => { const { s, me } = solo(); s.goal(1); s.setInput('me', [0, 0, 0]); s.step(); s.setInput('me', [0, 0, 4]); s.step(); assert.equal(me.cel, 3); const b = new GOL.Sim(s.cfg, false); b.apply(JSON.parse(JSON.stringify(s.snapshot()))); assert.equal(b.players.find((p) => p.pid === 'me').cel, 3); });

test('kayma ayrı düğmededir: şut düğmesi topsuzken kaydırmaz, kayma düğmesi top sendeyken çalışmaz', () => {
  const { s, me } = solo(), foe = s.players.find((p) => p.team === 1 && !p.gk), slid = () => s.takeEvents().some((e) => e.e === 'slide'); s.setInput('me', [100, 0, 16]); s.step(); assert.ok(!slid());
  Object.assign(foe, { x: 7, z: 0 }); s.ball.own = foe.id; s.setInput('me', [100, 0, 0]); s.step(); s.setInput('me', [100, 0, 1]); s.step(); assert.ok(!slid()); assert.ok(me.ch > 0);
  s.setInput('me', [100, 0, 0]); s.step(); s.setInput('me', [100, 0, 16]); s.step(); assert.ok(slid()); assert.ok(me.sl > 0);
});
