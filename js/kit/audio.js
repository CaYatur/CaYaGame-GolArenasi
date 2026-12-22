/* Bütün sesler WebAudio ile üretilir; ses dosyası yok. Tarif: [dalga, başlangıç Hz, bitiş Hz, süre, düzey, gecikme]. */
(function (root) {
  'use strict';
  const K = root.K;
  const BASE = {
    click: [['triangle', 660, 520, 0.05, 0.25]],
    beep: [['square', 520, 520, 0.09, 0.14]],
    go: [['square', 1040, 1040, 0.28, 0.16]],
    win: [['triangle', 523, 523, 0.14, 0.3], ['triangle', 659, 659, 0.14, 0.3, 0.13], ['triangle', 784, 784, 0.14, 0.3, 0.26], ['triangle', 1046, 1046, 0.45, 0.32, 0.39]],
    lose: [['triangle', 392, 392, 0.2, 0.26], ['triangle', 330, 330, 0.2, 0.26, 0.18], ['triangle', 262, 250, 0.5, 0.26, 0.36]],
    ach: [['sine', 880, 880, 0.1, 0.22], ['sine', 1320, 1320, 0.3, 0.22, 0.1]],
  };
  class Sound {
    constructor(recipes) { this.rec = Object.assign({}, BASE, recipes); this.vol = 0.7; this.ctx = null; this.loops = {}; }
    unlock() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        this.ctx = new AC(); this.master = this.ctx.createGain(); this.master.gain.value = this.vol;
        const c = this.ctx.createDynamicsCompressor(); this.master.connect(c); c.connect(this.ctx.destination);
        const n = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate), d = n.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        this.noise = n;
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
    }
    setVolume(v) { this.vol = v; if (this.master) this.master.gain.value = v; }
    play(name, vol = 1, pan = 0) {
      const c = this.ctx, r = this.rec[name]; if (!c || c.state !== 'running' || !r || vol <= 0.02) return;
      const t0 = c.currentTime + 0.001;
      let out = this.master;
      if (pan && c.createStereoPanner) { out = c.createStereoPanner(); out.pan.value = K.clamp(pan, -0.9, 0.9); out.connect(this.master); }
      for (const [type, f0, f1, dur, lv, at = 0] of r) {
        const g = c.createGain(), t = t0 + at; let src;
        if (type === 'noise') { src = c.createBufferSource(); src.buffer = this.noise; src.loop = true; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.8; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); src.connect(f); f.connect(g); }
        else { src = c.createOscillator(); src.type = type; src.frequency.setValueAtTime(f0, t); src.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); src.connect(g); }
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, lv * vol), t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        g.connect(out); src.start(t); src.stop(t + dur + 0.03);
      }
    }
    /** Sürekli süzülmüş gürültü (tribün, rüzgâr, yuvarlanma). Her karede düzey ve frekans verilir. */
    loop(name, level, freq) {
      const c = this.ctx; if (!c || c.state !== 'running') return;
      let l = this.loops[name];
      if (!l) {
        if (level <= 0) return;
        const src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
        const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.6; const g = c.createGain(); g.gain.value = 0;
        src.connect(f); f.connect(g); g.connect(this.master); src.start(); l = this.loops[name] = { f, g };
      }
      l.g.gain.setTargetAtTime(level, c.currentTime, 0.15); l.f.frequency.setTargetAtTime(freq, c.currentTime, 0.15);
    }
    quiet() { for (const k in this.loops) this.loop(k, 0, 400); }
  }
  K.Sound = Sound;
})(window);
