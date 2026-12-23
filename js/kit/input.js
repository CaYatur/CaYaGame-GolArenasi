/* Klavye, fare, oyun kolu ve dokunmatik. Çıktı: { x, z (ekran yönünde -1..1), b (düğme bitleri) }. */
(function (root) {
  'use strict';
  const K = root.K;
  const MOVES = ['up', 'left', 'down', 'right'], MOVE1 = { up: 'KeyW', left: 'KeyA', down: 'KeyS', right: 'KeyD' }, MOVE2 = { up: 'ArrowUp', left: 'ArrowLeft', down: 'ArrowDown', right: 'ArrowRight' };
  // Tarayıcının ya da oyunun kendi kullandığı tuşlar atanamaz (Ctrl + W sekmeyi kapatır, P ve Esc duraklatır).
  const BLOCKED = /^(Escape|KeyP|Tab|ContextMenu|PrintScreen|Pause|\w*Lock|F\d+|(Control|Alt|Meta|OS)\w*)$/, NAMED = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ShiftLeft: 'Shift', Numpad: 'Num ' };
  const PADS = { xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT'], ps: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2'], nin: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR'] };
  class Input {
    /** buttons: [{ bit, id, key, key2, alt, alt2, mouse:0|2, pad, padAlt, label }], hooks: { key(code), pause(), touchMode(on), unlock(), keys:{ad:code} } */
    constructor(canvas, touchRoot, buttons, hooks) {
      this.locals = 1; this.latch2 = 0;
      this.keys = new Set(); this.mouse = 0; this.buttons = buttons; this.hooks = hooks; this.device = 'kb';
      this.touch = { id: null, x: 0, z: 0, b: 0 }; this.latch = 0; this.padOn = false; this.padDead = false; this.padPrev = 0; this.padSig = ''; this.lastPad = null; this.enabled = false; this.held = 0; this.version = 0; this.layout = null; this.capturing = null;
      this.setBinds(hooks.binds);
      if (navigator.keyboard && navigator.keyboard.getLayoutMap) navigator.keyboard.getLayoutMap().then((m) => { this.layout = m; this.version++; }, () => {});
      const typing = (e) => /^(INPUT|SELECT|TEXTAREA)$/.test((e.target && e.target.tagName) || '');
      window.addEventListener('keydown', (e) => {
        if (this.capturing) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) this.captured('kb', e.code); return; }
        if (typing(e)) return;
        hooks.unlock();
        if (!e.repeat && hooks.key(e.code) === false) { e.preventDefault(); return; }
        if (!this.enabled) return;
        const o = this.codes.get(e.code), bit = o ? o.bit : 0; this.use('kb'); this.keys.add(e.code);
        if (this.locals > 1 && o && o.who === 2) this.latch2 |= bit; else this.latch |= bit;
        if (/^(Arrow|Space|Tab|Slash|Quote|Numpad)/.test(e.code) || (o && !e.ctrlKey && !e.metaKey && !e.altKey)) e.preventDefault();
      });
      window.addEventListener('keyup', (e) => this.keys.delete(e.code));
      canvas.addEventListener('mousedown', (e) => { hooks.unlock(); const x = buttons.find((q) => q.mouse === e.button); if (x && this.enabled) { this.use('kb'); this.mouse |= x.bit; this.latch |= x.bit; } });
      window.addEventListener('mouseup', (e) => { const x = buttons.find((q) => q.mouse === e.button); if (x) this.mouse &= ~x.bit; });
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());
      window.addEventListener('blur', () => this.reset());
      this.buildTouch(canvas, touchRoot);
    }
    buildTouch(canvas, rootEl) {
      const stick = K.el('div', { class: 'stick' }, [K.el('div', { class: 'knob' })]); rootEl.appendChild(stick);
      const knob = stick.firstChild, R = 50; let ox = 0, oy = 0;
      const mode = () => this.use('touch');
      window.addEventListener('touchstart', () => { this.hooks.unlock(); mode(); }, { passive: true });
      canvas.addEventListener('touchstart', (e) => {
        e.preventDefault();
        for (const t of e.changedTouches) if (this.touch.id === null && t.clientX < window.innerWidth * 0.55) {
          this.touch.id = t.identifier; ox = t.clientX; oy = t.clientY;
          stick.style.transform = `translate(${ox - 50}px,${oy - 50}px)`; stick.classList.add('on'); knob.style.transform = '';
        }
      }, { passive: false });
      canvas.addEventListener('touchmove', (e) => {
        e.preventDefault();
        for (const t of e.changedTouches) if (t.identifier === this.touch.id) {
          let dx = (t.clientX - ox) / R, dy = (t.clientY - oy) / R; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
          this.touch.x = dx; this.touch.z = dy; knob.style.transform = `translate(${dx * R}px,${dy * R}px)`;
        }
      }, { passive: false });
      const end = (e) => { for (const t of e.changedTouches) if (t.identifier === this.touch.id) { this.touch.id = null; this.touch.x = this.touch.z = 0; stick.classList.remove('on'); } };
      canvas.addEventListener('touchend', end); canvas.addEventListener('touchcancel', end);
      this.buttons.forEach((q, i) => {
        const b = K.el('button', { type: 'button', class: 'tbtn t' + i, 'data-i18n': q.label });
        const down = (e) => { e.preventDefault(); e.stopPropagation(); mode(); this.touch.b |= q.bit; this.latch |= q.bit; b.classList.add('on'); };
        const up = (e) => { e.preventDefault(); this.touch.b &= ~q.bit; b.classList.remove('on'); };
        b.addEventListener('touchstart', down, { passive: false }); b.addEventListener('touchend', up); b.addEventListener('touchcancel', up);
        rootEl.appendChild(b);
      });
    }
    /** Son kullanılan aygıt: ekrandaki tuş göstergesi ve dokunmatik düğmeler buna göre değişir. */
    use(d) { if (this.device === d) return; const was = this.device; this.device = d; if (d === 'touch' || was === 'touch') this.hooks.touchMode(d === 'touch'); }

    // ---------------------------------------------------------------- tuş atamaları
    defaults() {
      const m = { kb1: Object.assign({}, MOVE1, this.hooks.keys), kb2: Object.assign({}, MOVE2), pad: {} };
      for (const q of this.buttons) { m.kb1[q.id] = q.key; m.kb2[q.id] = q.key2; m.pad[q.id] = q.pad; }
      return m;
    }
    /** Kayıtlı atamaları varsayılanların üstüne koyar; bozuk ya da çakışan kayıt yok sayılır. */
    setBinds(saved) {
      const d = this.defaults(), ok = { kb: (v) => typeof v === 'string' && /^[A-Za-z0-9]{2,24}$/.test(v) && !BLOCKED.test(v), pad: (v) => Number.isInteger(v) && v >= 0 && v <= 11 && v !== 8 && v !== 9 };
      const m = this.defaults(); for (const k in m) for (const a in m[k]) { const v = saved && saved[k] && saved[k][a]; if (ok[k === 'pad' ? 'pad' : 'kb'](v)) m[k][a] = v; }
      const twice = (l) => new Set(l).size !== l.length;
      if (twice(Object.values(m.kb1).concat(Object.values(m.kb2)))) { m.kb1 = d.kb1; m.kb2 = d.kb2; } if (twice(Object.values(m.pad))) m.pad = d.pad;
      this.map = m; this.codes = new Map(); this.padMap = new Map(); this.version++; this.reset();
      const add = (c, who, act) => { const q = this.buttons.find((x) => x.id === act); if (c && !this.codes.has(c)) this.codes.set(c, { who, act, bit: q ? q.bit : 0 }); };
      for (const a in m.kb1) add(m.kb1[a], 1, a); for (const a in m.kb2) add(m.kb2[a], 2, a);
      for (const q of this.buttons) { if (m.kb1[q.id] === q.key) add(q.alt, 1, q.id); if (m.kb2[q.id] === q.key2) add(q.alt2, 2, q.id); this.padMap.set(m.pad[q.id], q.bit); }
      for (const q of this.buttons) if (q.padAlt !== undefined && m.pad[q.id] === q.pad && !this.padMap.has(q.padAlt)) this.padMap.set(q.padAlt, q.bit);
    }
    /** Tuşu eyleme verir. Tuş başka bir eylemdeyse ikisi yer değiştirir. */
    bind(kind, act, v) {
      if (kind !== 'pad' && BLOCKED.test(v)) return false;
      const m = this.map, old = m[kind][act]; for (const k of kind === 'pad' ? ['pad'] : ['kb1', 'kb2']) for (const a in m[k]) if (m[k][a] === v) m[k][a] = old;
      m[kind][act] = v; this.setBinds(m); return true;
    }
    resetBinds(kind) { const d = this.defaults(), m = this.map; if (kind === 'pad') m.pad = d.pad; else { m.kb1 = d.kb1; m.kb2 = d.kb2; } this.setBinds(m); }
    /** Sıradaki tuşu ya da kol düğmesini bekler. alive() yanlış dönerse vazgeçer. done(değer | null). */
    capture(kind, alive, done) {
      this.cancelCapture(); const c = this.capturing = { kind, done }; let ready = false;
      const step = () => {
        if (this.capturing !== c) return; if (!alive()) { this.cancelCapture(); return; }
        if (kind === 'pad') { const on = []; for (const p of this.padList()) p.buttons.forEach((b, i) => { if (b.pressed && i <= 11 && i !== 8 && i !== 9) { on.push(i); this.lastPad = p; } }); if (!on.length) ready = true; else if (ready) { this.captured('pad', on[0]); return; } }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }
    captured(from, v) { const c = this.capturing; if (from === 'kb' && v === 'Escape') { this.cancelCapture(); return; } if (!v && v !== 0) return; if ((c.kind === 'pad') !== (from === 'pad')) return; this.capturing = null; c.done(v); }
    cancelCapture() { const c = this.capturing; this.capturing = null; if (c) c.done(null); }
    keyName(code, t) {
      if (/^(Space|ShiftRight)$/.test(code)) return t('key.' + code); if (NAMED[code]) return NAMED[code];
      if (/^Numpad./.test(code)) return NAMED.Numpad + code.slice(6); if (/^Digit/.test(code)) return code.slice(5);
      const l = this.layout && this.layout.get(code); if (l) return l === 'i' ? (code === 'KeyI' ? 'I' : 'İ') : l === 'ı' ? 'I' : l.toUpperCase();
      return code.replace(/^Key/, '');
    }
    padName(i) { const id = (this.lastPad && this.lastPad.id) || '', b = /054c|sony|dualsense|dualshock|playstation/i.test(id) || /^wireless controller/i.test(id) ? 'ps' : /057e|nintendo|joy-con/i.test(id) ? 'nin' : 'xbox'; return PADS[b][i] || (i === 10 ? 'L3' : i === 11 ? 'R3' : String(i)); }
    /** kind: kb1 | kb2 | pad. Eylemin ekranda yazacak adı. */
    label(kind, act, t) {
      if (act === 'move') { const n = MOVES.map((a) => this.keyName(this.map[kind][a], t)); return n.join(n.every((x) => /^[↑←↓→]$/.test(x)) ? '\u2009' : n.every((x) => x.length === 1) ? '' : ' '); }
      return kind === 'pad' ? this.padName(this.map.pad[act]) : this.keyName(this.map[kind][act], t);
    }
    /** Klavyede basılı duran eylemler. who: 1, 2 ya da 0 (ikisi birden). */
    keyState(who) {
      let b = 0; const s = {}; for (const c of this.keys) { const o = this.codes.get(c); if (o && (!who || o.who === who)) { b |= o.bit; s[o.act] = 1; } }
      let x = (s.right || 0) - (s.left || 0), z = (s.down || 0) - (s.up || 0); if (x && z) { x *= Math.SQRT1_2; z *= Math.SQRT1_2; } return { x, z, b };
    }
    padBits(p) { let b = 0; this.padMap.forEach((bit, i) => { if (p.buttons[i] && p.buttons[i].pressed) b |= bit; }); return b; }
    reset() { this.held = 0; this.keys.clear(); this.mouse = 0; this.touch.b = 0; this.latch = 0; this.latch2 = 0; }
    pad() {
      if (this.padDead || !navigator.getGamepads) return null;
      let list; try { list = navigator.getGamepads(); } catch (e) { this.padDead = true; return null; }
      for (const p of list || []) if (p && p.connected && p.axes.length >= 2) return p;
      return null;
    }
    padList() { if (this.padDead || !navigator.getGamepads) return []; try { return Array.from(navigator.getGamepads() || []).filter((p) => p && p.connected && p.axes.length >= 2); } catch (e) { this.padDead = true; return []; } }
    readPad(p) { this.lastPad = p;
      const on = (i) => p.buttons[i] && p.buttons[i].pressed; let x = p.axes[0], z = p.axes[1], b = 0; if (Math.hypot(x, z) < 0.2) x = z = 0;
      if (on(14)) x = -1; if (on(15)) x = 1; if (on(12)) z = -1; if (on(13)) z = 1; b = this.padBits(p); return { x, z, b };
    }
    /** Aynı cihazdaki n oyuncunun aygıtları: 1. klavye, oyun kolları, 2. klavye. */
    devices(n) { const pads = this.padList(), d = ['kb1'], np = Math.min(pads.length, n - 1); for (let i = 0; i < np; i++) d.push(i); if (d.length < n) d.push('kb2'); while (d.length < n) d.push(null); return d; }
    readLocal(n) {
      const pads = this.padList();
      const st = pads.some((p) => p.buttons[9] && p.buttons[9].pressed) ? 1 : 0; if (st && !this.padPrev) this.hooks.pause(); this.padPrev = st;
      const l1 = this.latch, l2 = this.latch2; this.latch = this.latch2 = 0;
      return this.heldBy = this.devices(n).map((d) => {
        if (d === 'kb1') { const r = this.keyState(1); r.b |= l1 | this.mouse; return r; }
        if (d === 'kb2') { const r = this.keyState(2); r.b |= l2; return r; }
        return d === null ? { x: 0, z: 0, b: 0 } : this.readPad(pads[d]);
      });
    }
    read() {
      let { x, z, b } = this.keyState(0); b |= this.mouse | this.touch.b | this.latch; this.latch = 0;
      if (this.touch.id !== null) { x = this.touch.x; z = this.touch.z; }
      const p = this.pad();
      if (p) {
        let ax = p.axes[0], az = p.axes[1]; const l = Math.hypot(ax, az);
        const on = (i) => p.buttons[i] && p.buttons[i].pressed;
        if (on(14)) { ax = -1; az = 0; } else if (on(15)) { ax = 1; az = 0; } else if (on(12)) { az = -1; ax = 0; } else if (on(13)) { az = 1; ax = 0; } else if (l < 0.2) ax = az = 0;
        if (ax || az) { x = ax; z = az; }
        b |= this.padBits(p); this.lastPad = p;
        const sig = p.buttons.map((q, i) => (q.pressed ? i : '')).join('') + (l > 0.5 ? 's' : ''); if (sig !== this.padSig) { this.padSig = sig; if (sig) this.use('pad'); }
        const st = on(9) ? 1 : 0; if (st && !this.padPrev) this.hooks.pause(); this.padPrev = st;
      }
      this.held = b; return { x, z, b };
    }
  }
  K.Input = Input;
})(window);
