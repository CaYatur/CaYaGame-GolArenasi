'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
// Girişi tarayıcısız çalıştırır: olaylar elle gönderilir, oyun kolu sahtedir.
function make(binds) {
  const on = {}, node = () => ({ style: {}, classList: { add() {}, remove() {} }, addEventListener() {}, appendChild() {}, get firstChild() { return node(); } }), pads = [], modes = [];
  const win = { K: { el: node }, addEventListener: (t, f) => { (on[t] = on[t] || []).push(f); } };
  new Function('window', 'navigator', 'requestAnimationFrame', fs.readFileSync(path.join(__dirname, '../js/kit/input.js'), 'utf8'))(win, { getGamepads: () => pads }, () => {});
  const src = fs.readFileSync(path.join(__dirname, '../js/game.js'), 'utf8'), buttons = new Function('return [' + src.match(/\n    buttons: \[([\s\S]*?)\n    \],/)[1] + ']')();
  const q = new win.K.Input(node(), node(), buttons, { binds, keys: { cam: 'KeyC' }, unlock() {}, key: () => true, pause() {}, touchMode: (v) => modes.push(v) }); q.enabled = true;
  const ev = (t, code, o) => (on[t] || []).forEach((f) => f(Object.assign({ code, target: {}, preventDefault() {}, stopPropagation() {} }, o)));
  return { q, pads, modes, down: (c, o) => ev('keydown', c, o), up: (c) => ev('keyup', c), touch: () => ev('touchstart') };
}
const pad = (id, ...on) => ({ id, connected: true, axes: [0, 0], buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: on.includes(i) })) });
const t = (k) => k;

test('varsayılan tuşlar eskisi gibi çalışır', () => {
  const { q, down, up } = make();
  for (const [c, b] of [['Space', 1], ['KeyJ', 1], ['KeyE', 2], ['KeyK', 2], ['ShiftLeft', 4], ['ShiftRight', 4], ['KeyL', 4], ['KeyQ', 8], ['KeyI', 8], ['KeyF', 16], ['KeyO', 16], ['Numpad1', 1]]) { down(c); assert.equal(q.read().b, b, c); up(c); assert.equal(q.read().b, 0, c); }
  down('KeyW'); down('ArrowRight'); const r = q.read(); assert.ok(r.z < 0 && r.x > 0);
});

test('atanan tuş çalışır, eski tuş boşa çıkar, dolu tuşlar yer değiştirir', () => {
  const { q, down, up } = make(); assert.equal(q.bind('kb1', 'shoot', 'KeyX'), true); down('KeyX'); assert.equal(q.read().b, 1); up('KeyX'); down('Space'); assert.equal(q.read().b, 0); up('Space');
  q.bind('kb1', 'pass', 'KeyF'); assert.equal(q.map.kb1.pass, 'KeyF'); assert.equal(q.map.kb1.slide, 'KeyE');
  q.bind('kb1', 'feint', 'KeyJ'); assert.equal(q.map.kb2.shoot, 'KeyQ'); // iki oyuncunun tuşları da çakışmaz
  for (const c of ['Escape', 'KeyP', 'F5', 'ControlLeft', 'Tab']) assert.equal(q.bind('kb1', 'shoot', c), false, c);
  const again = make(JSON.parse(JSON.stringify(q.map))).q; assert.deepEqual(again.map, q.map); q.resetBinds('kb1'); assert.deepEqual(q.map, make().q.map);
});

test('bozuk kayıt varsayılana döner', () => {
  const d = make().q.map; for (const b of [null, 5, { kb1: 3 }, { kb1: { shoot: 'Escape', pass: 7 }, pad: { shoot: 99 } }, { kb1: { shoot: 'KeyE' } }, { pad: { shoot: 1 } }]) assert.deepEqual(make(b).q.map, d);
});

test('oyun kolu: atama, yedek düğme, marka adları ve aygıt geçişi', () => {
  const { q, pads, modes, down, touch } = make(); pads[0] = pad('Xbox', 3); assert.equal(q.read().b, 2); assert.equal(q.device, 'pad');
  q.bind('pad', 'shoot', 3); pads[0] = pad('Xbox', 3); assert.equal(q.read().b, 1); pads[0] = pad('Xbox', 0); assert.equal(q.read().b, 0);
  q.resetBinds('pad'); assert.equal(q.label('pad', 'shoot', t), 'A'); pads[0] = pad('DualSense (Vendor: 054c)'); q.read(); assert.equal(q.label('pad', 'shoot', t), '✕'); pads[0] = pad('Pro Controller (Vendor: 057e)'); q.read(); assert.equal(q.label('pad', 'shoot', t), 'B');
  down('KeyW'); assert.equal(q.device, 'kb'); touch(); assert.equal(q.device, 'touch'); pads[0] = pad('Xbox', 0); q.read(); assert.equal(q.device, 'pad'); assert.deepEqual(modes, [true, false]);
});

test('aynı klavyede iki oyuncu birbirine karışmaz, beklenen tuş oyuna gitmez', () => {
  const { q, down } = make(); q.locals = 2; down('Space'); down('KeyK'); down('ArrowLeft'); const [a, b] = q.readLocal(2); assert.equal(a.b, 1); assert.equal(b.b, 2); assert.equal(a.x, 0); assert.equal(b.x, -1);
  q.reset(); let got; q.capture('kb1', () => true, (v) => { got = v; }); down('KeyZ'); assert.equal(got, 'KeyZ'); assert.equal(q.keys.size, 0); q.capture('kb1', () => true, (v) => { got = v; }); down('Escape'); assert.equal(got, null);
});
