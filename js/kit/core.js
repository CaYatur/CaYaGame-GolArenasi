/* Ortak yardımcılar: matematik, tohumlu rastgele, DOM. Tarayıcı ve node (test) içinde çalışır. */
(function (root) {
  'use strict';
  const K = root.K || (root.K = {});

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, k) => a + (b - a) * k;
  const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
  const lerpAng = (a, b, k) => a + angDiff(a, b) * k;
  const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));
  const r2 = (v) => Math.round(v * 100) / 100;
  const r3 = (v) => Math.round(v * 1000) / 1000;
  const fmtTime = (s) => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const fmtMs = (ms) => { const s = ms / 1000; return Math.floor(s / 60) + ':' + (s % 60).toFixed(2).padStart(5, '0'); };

  /** mulberry32; durumu anlık görüntüyle taşınabilir. */
  class Rng {
    constructor(seed) { this.s = (seed >>> 0) || 1; }
    next() { let t = (this.s = (this.s + 0x6d2b79f5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
    range(a, b) { return a + (b - a) * this.next(); }
    int(n) { return Math.floor(this.next() * n); }
    pick(a) { return a[this.int(a.length)]; }
    shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = this.int(i + 1); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  }
  const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

  const $ = (id) => document.getElementById(id);
  function el(tag, attrs, kids) {
    const n = document.createElement(tag);
    for (const k in attrs || {}) {
      const v = attrs[k];
      if (v === undefined || v === null || v === false) continue;
      if (k === 'text') n.textContent = v;
      else if (k === 'class') n.className = v;
      else if (k === 'style') Object.assign(n.style, v);
      else if (k === 'on') for (const e in v) n.addEventListener(e, v[e]);
      else n.setAttribute(k, v === true ? '' : v);
    }
    (kids || []).forEach((c) => { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  const clear = (n) => { while (n.firstChild) n.removeChild(n.firstChild); return n; };

  const STEP = 1 / 60;
  const BOT_NAMES = ['Kaan', 'Defne', 'Mert', 'Zeynep', 'Efe', 'Elif', 'Arda', 'Duru', 'Can', 'Nehir', 'Emir', 'Asya', 'Poyraz', 'Lina', 'Ege', 'Mira', 'Atlas', 'Ada', 'Kerem', 'Derin'];

  Object.assign(K, { STEP, clamp, lerp, angDiff, lerpAng, damp, r2, r3, fmtTime, fmtMs, Rng, hashStr, $, el, clear, BOT_NAMES });
  if (typeof module === 'object' && module.exports) module.exports = K;
})(typeof window !== 'undefined' ? window : globalThis);
