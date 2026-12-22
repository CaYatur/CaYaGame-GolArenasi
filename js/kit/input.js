/* Klavye, fare, oyun kolu ve dokunmatik. Çıktı: { x, z (ekran yönünde -1..1), b (düğme bitleri) }. */
(function (root) {
  'use strict';
  const K = root.K;
  class Input {
    /** buttons: [{ bit, keys:[code], mouse:0|2, pad:[i], label }], hooks: { key(code), pause(), touchMode(on), unlock() } */
    constructor(canvas, touchRoot, buttons, hooks) {
      this.locals = 1; this.latch2 = 0;
      this.keys = new Set(); this.mouse = 0; this.buttons = buttons; this.hooks = hooks; this.device = 'kb';
      this.touch = { id: null, x: 0, z: 0, b: 0 }; this.latch = 0; this.padOn = false; this.padDead = false; this.padPrev = 0; this.enabled = false;
      const bitOf = (code) => { const x = buttons.find((q) => q.keys.includes(code)); return x ? x.bit : 0; };
      const typing = (e) => /^(INPUT|SELECT|TEXTAREA)$/.test((e.target && e.target.tagName) || '');
      window.addEventListener('keydown', (e) => {
        if (typing(e)) return;
        hooks.unlock();
        if (!e.repeat && hooks.key(e.code) === false) { e.preventDefault(); return; }
        if (!this.enabled) return;
        this.keys.add(e.code); if (this.locals > 1) { const y = buttons.find((q) => (q.keys2 || []).includes(e.code)); if (y) this.latch2 |= y.bit; else this.latch |= bitOf(e.code); } else this.latch |= bitOf(e.code); this.device = 'kb';
        if (/^(Arrow|Space|Tab|Slash|Quote|Numpad)/.test(e.code)) e.preventDefault();
      });
      window.addEventListener('keyup', (e) => this.keys.delete(e.code));
      canvas.addEventListener('mousedown', (e) => { hooks.unlock(); const x = buttons.find((q) => q.mouse === e.button); if (x && this.enabled) { this.mouse |= x.bit; this.latch |= x.bit; } });
      window.addEventListener('mouseup', (e) => { const x = buttons.find((q) => q.mouse === e.button); if (x) this.mouse &= ~x.bit; });
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());
      window.addEventListener('blur', () => this.reset());
      this.buildTouch(canvas, touchRoot);
    }
    buildTouch(canvas, rootEl) {
      const stick = K.el('div', { class: 'stick' }, [K.el('div', { class: 'knob' })]); rootEl.appendChild(stick);
      const knob = stick.firstChild, R = 50; let ox = 0, oy = 0;
      const mode = () => { if (this.device !== 'touch') { this.device = 'touch'; this.hooks.touchMode(true); } };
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
    reset() { this.keys.clear(); this.mouse = 0; this.touch.b = 0; this.latch = 0; this.latch2 = 0; }
    pad() {
      if (this.padDead || !navigator.getGamepads) return null;
      let list; try { list = navigator.getGamepads(); } catch (e) { this.padDead = true; return null; }
      for (const p of list || []) if (p && p.connected && p.axes.length >= 2) return p;
      return null;
    }
    padList() { if (this.padDead || !navigator.getGamepads) return []; try { return Array.from(navigator.getGamepads() || []).filter((p) => p && p.connected && p.axes.length >= 2); } catch (e) { this.padDead = true; return []; } }
    readPad(p) {
      const on = (i) => p.buttons[i] && p.buttons[i].pressed; let x = p.axes[0], z = p.axes[1], b = 0; if (Math.hypot(x, z) < 0.2) x = z = 0;
      if (on(14)) x = -1; if (on(15)) x = 1; if (on(12)) z = -1; if (on(13)) z = 1; for (const q of this.buttons) if (q.pad.some(on)) b |= q.bit; return { x, z, b };
    }
    /** Aynı cihazdaki n oyuncunun aygıtları: 1. klavye (WASD), oyun kolları, 2. klavye (oklar + keys2). */
    devices(n) { const pads = this.padList(), d = ['kb1'], np = Math.min(pads.length, n - 1); for (let i = 0; i < np; i++) d.push(i); if (d.length < n) d.push('kb2'); while (d.length < n) d.push(null); return d; }
    readLocal(n) {
      const pads = this.padList(), K1 = (c) => (this.keys.has(c) ? 1 : 0), nrm = (x, z, b) => { if (x && z) { x *= Math.SQRT1_2; z *= Math.SQRT1_2; } return { x, z, b }; };
      const st = pads.some((p) => p.buttons[9] && p.buttons[9].pressed) ? 1 : 0; if (st && !this.padPrev) this.hooks.pause(); this.padPrev = st;
      const l1 = this.latch, l2 = this.latch2; this.latch = this.latch2 = 0;
      return this.devices(n).map((d) => {
        if (d === 'kb1') { let b = l1; for (const q of this.buttons) if (q.keys.some((c) => this.keys.has(c) && !(q.keys2 || []).includes(c))) b |= q.bit; return nrm(K1('KeyD') - K1('KeyA'), K1('KeyS') - K1('KeyW'), b); }
        if (d === 'kb2') { let b = l2; for (const q of this.buttons) if ((q.keys2 || []).some((c) => this.keys.has(c))) b |= q.bit; return nrm(K1('ArrowRight') - K1('ArrowLeft'), K1('ArrowDown') - K1('ArrowUp'), b); }
        return d === null ? { x: 0, z: 0, b: 0 } : this.readPad(pads[d]);
      });
    }
    read() {
      const k = (a, b) => (this.keys.has(a) || this.keys.has(b) ? 1 : 0);
      let x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), z = k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp');
      if (x && z) { x *= Math.SQRT1_2; z *= Math.SQRT1_2; }
      let b = this.mouse | this.touch.b | this.latch; this.latch = 0;
      for (const q of this.buttons) if (q.keys.some((c) => this.keys.has(c))) b |= q.bit;
      if (this.touch.id !== null) { x = this.touch.x; z = this.touch.z; }
      const p = this.pad();
      if (p) {
        let ax = p.axes[0], az = p.axes[1]; const l = Math.hypot(ax, az);
        const on = (i) => p.buttons[i] && p.buttons[i].pressed;
        if (on(14)) { ax = -1; az = 0; } else if (on(15)) { ax = 1; az = 0; } else if (on(12)) { az = -1; ax = 0; } else if (on(13)) { az = 1; ax = 0; } else if (l < 0.2) ax = az = 0;
        if (ax || az) { x = ax; z = az; }
        let pb = 0; for (const q of this.buttons) if (q.pad.some(on)) pb |= q.bit;
        b |= pb;
        const st = on(9) ? 1 : 0; if (st && !this.padPrev) this.hooks.pause(); this.padPrev = st;
      }
      return { x, z, b };
    }
  }
  K.Input = Input;
})(window);
