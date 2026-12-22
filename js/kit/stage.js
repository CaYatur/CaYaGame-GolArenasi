/* Ortak 3D sahne: çizici, ışık, gökyüzü, parçacıklar, ad etiketleri, kalite ve karakter modeli (three.js). */
(function (root) {
  'use strict';
  const K = root.K, T = root.THREE;
  const Q = { high: { dpr: 1.75, shadow: 2048, parts: 700, msaa: 4, ao: true, bloom: true }, medium: { dpr: 1.25, shadow: 1536, parts: 450, msaa: 4, ao: false, bloom: true }, low: { dpr: 0.85, shadow: 1024, parts: 160, msaa: 0, ao: false, bloom: false } };
  const PN = 700;
  const SKY_FS = `uniform vec3 a;uniform vec3 b;uniform vec3 g;uniform vec3 sd;uniform vec3 sc;uniform float disc;uniform float cl;uniform vec3 cc;uniform float tm;uniform float st;varying vec3 vd;
float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1.,0.)),f.x),mix(h1(i+vec2(0.,1.)),h1(i+1.),f.x),f.y);}
float fb(vec2 p){float v=0.,k=.5;for(int i=0;i<5;i++){v+=k*ns(p);p=p*2.03+vec2(1.7,9.2);k*=.5;}return v;}
void main(){vec3 d=normalize(vd);float h=d.y;vec3 c=mix(b,a,pow(smoothstep(-.02,.75,h),.62));c=mix(c,g,smoothstep(.02,-.35,h));float s=max(dot(d,sd),0.);
c+=sc*(pow(s,6.)*.10+pow(s,48.)*.22);if(st>0.&&h>0.){vec2 q=d.xz/(h+.35)*90.;vec2 i=floor(q);float r=h1(i);c+=vec3(1.,.95,.9)*st*step(.985,r)*smoothstep(.45,.0,length(fract(q)-.5))*r*smoothstep(0.,.25,h);}
if(cl>0.&&h>.015){vec2 p=d.xz/(h+.12)*1.15+tm*.006;float n=fb(p*1.3);float n2=fb(p*1.3+sd.xz*.22);float m=smoothstep(1.-cl,1.-cl+.32,n)*smoothstep(.015,.22,h);vec3 k=cc*mix(1.08,.62,clamp((n2-n)*3.+n*.55-.1,0.,1.))+sc*pow(s,10.)*.25;c=mix(c,k,m*.9);}
c+=sc*disc*(smoothstep(.99955,.9998,s)*18.);gl_FragColor=vec4(c,1.);}`;

  class Stage {
    constructor(canvas, labelRoot, opts) {
      this.canvas = canvas; this.labelRoot = labelRoot; this.opts = opts; // { quality, shake, reduced, names }
      this.r = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
      this.r.toneMapping = T.NoToneMapping; this.r.outputColorSpace = T.LinearSRGBColorSpace;
      this.r.shadowMap.type = T.PCFShadowMap; this.pmrem = new T.PMREMGenerator(this.r); this.post = new K.Post(this.r);
      this.camera = new T.PerspectiveCamera(50, 1, 0.3, 900);
      this.cams = [this.camera]; this.focus = []; this.views = 1; this.shakeT = 0; this.labels = new Map(); this.slow = 0; this.scaleDown = 1; this.t = 0;
      if (!Q[opts.quality]) opts.quality = 'high';
      this.reset(); this.setQuality(opts.quality);
    }
    /**
     * Yeni sahne. o: { top, bottom, ground (ufuk altı), sun [x,y,z], sunColor, sunPower, hemi, hemiSky, hemiGround, env (çevre ışığı),
     * range (gölge alanı), fog [yakın, uzak], fogColor, clouds 0-0.7, cloudColor, stars,
     * grade: { exposure, saturation, contrast, vignette, bloom, ao, aoRadius, lift [r,g,b], gain [r,g,b] } }
     */
    reset(o = {}) {
      if (this.scene) this.scene.traverse((n) => { if (n.geometry) n.geometry.dispose(); const m = n.material; if (m) (Array.isArray(m) ? m : [m]).forEach((x) => { for (const k in x) if (x[k] && x[k].isTexture && k !== 'envMap') x[k].dispose(); x.dispose(); }); if (n.isInstancedMesh) n.dispose(); if ((n.isDirectionalLight || n.isSpotLight) && n.shadow.map) { n.shadow.map.dispose(); n.shadow.map = null; } });
      if (this.env) this.env.dispose();
      for (const l of this.labels.values()) l.remove(); this.labels.clear();
      const s = this.scene = new T.Scene();
      const col = (v, d) => new T.Color(v || d), bot = col(o.bottom, '#bcd9f5');
      this.sunDir = new T.Vector3(...(o.sun || [0.5, 0.8, 0.35])).normalize();
      const sunC = col(o.sunColor, '#fff0d6');
      const u = { a: { value: col(o.top, '#2f6fc4') }, b: { value: bot }, g: { value: col(o.ground, o.bottom || '#9db7cc') }, sd: { value: this.sunDir }, sc: { value: sunC }, disc: { value: 1 }, cl: { value: o.clouds === undefined ? 0.45 : o.clouds }, cc: { value: col(o.cloudColor, '#ffffff') }, tm: { value: 0 }, st: { value: o.stars || 0 } };
      this.sky = new T.Mesh(new T.SphereGeometry(600, 32, 16), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: u, vertexShader: 'varying vec3 vd;void main(){vd=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: SKY_FS }));
      this.sky.renderOrder = -10; this.sky.frustumCulled = false;
      const es = new T.Scene(); u.disc.value = 0; es.add(this.sky); this.env = this.pmrem.fromScene(es, 0.02, 0.1, 1000); u.disc.value = 1;
      s.environment = this.env.texture; s.environmentIntensity = o.env === undefined ? 0.85 : o.env;
      s.add(this.sky); if (o.fog) s.fog = new T.Fog(o.fogColor || o.bottom || '#bcd9f5', o.fog[0], o.fog[1]);
      s.add(new T.HemisphereLight(o.hemiSky || '#dcebff', o.hemiGround || '#6b6a58', o.hemi === undefined ? 0.35 : o.hemi));
      this.sun = new T.DirectionalLight(sunC, o.sunPower === undefined ? 3.2 : o.sunPower);
      this.sunRange = o.range || 26; s.add(this.sun, this.sun.target); this.setShadow();
      const G = o.grade || {}, L = this.post.look; L.ex.value = G.exposure || 1; L.sat.value = G.saturation || 1.1; L.con.value = G.contrast === undefined ? 0.24 : G.contrast; L.vig.value = G.vignette === undefined ? 0.26 : G.vignette; L.bk.value = G.bloom === undefined ? 0.28 : G.bloom; L.aoK.value = G.ao === undefined ? 0.9 : G.ao; this.post.mAo.uniforms.rad.value = G.aoRadius || 0.8; L.lift.value.set(...(G.lift || [0.008, 0.012, 0.03])); L.gain.value.set(...(G.gain || [1.02, 1, 0.98])); L.fade.value = 1;
      // Parçacıklar: tek InstancedMesh
      const g = new T.IcosahedronGeometry(0.62, 0), m = new T.MeshStandardMaterial({ roughness: 0.6 });
      this.pm = new T.InstancedMesh(g, m, PN); this.pm.frustumCulled = false; this.pm.instanceMatrix.setUsage(T.DynamicDrawUsage);
      const c = new T.Color(), zero = new T.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < PN; i++) { this.pm.setColorAt(i, c); this.pm.setMatrixAt(i, zero); }
      s.add(this.pm); this.parts = []; this.pi = 0;
      // Yumuşak toz / duman / kıvılcım: kameraya dönük
      const pg = new T.PlaneGeometry(1, 1); this.sd = new T.InstancedBufferAttribute(new Float32Array(160 * 4), 4); this.sk = new T.InstancedBufferAttribute(new Float32Array(160 * 4), 4); pg.setAttribute('sp', this.sd); pg.setAttribute('sk', this.sk);
      this.sm = new T.InstancedMesh(pg, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: K.glowTex() } }, vertexShader: 'attribute vec4 sp;attribute vec4 sk;varying vec2 u;varying vec4 c;void main(){u=uv;c=sk;vec4 m=modelViewMatrix*vec4(sp.xyz,1.);m.xy+=position.xy*sp.w;gl_Position=projectionMatrix*m;}', fragmentShader: 'uniform sampler2D t;varying vec2 u;varying vec4 c;void main(){gl_FragColor=vec4(c.rgb,c.a*texture2D(t,u).r);}' }), 160); this.sm.frustumCulled = false; this.sm.renderOrder = 6; s.add(this.sm); this.soft = []; this.si = 0;
      return s;
    }
    setShadow() {
      const size = Q[this.opts.quality].shadow, on = size > 0; this.r.shadowMap.enabled = on;
      const L = this.sun; if (!L) return; L.castShadow = on;
      if (on) { const k = this.sunRange, c = L.shadow.camera; L.shadow.mapSize.set(size, size); c.left = c.bottom = -k; c.right = c.top = k; c.near = 1; c.far = 160; c.updateProjectionMatrix(); L.shadow.bias = -0.0004; L.shadow.normalBias = 0.035; L.shadow.radius = 2.2; L.shadow.intensity = 0.92; if (L.shadow.map) { L.shadow.map.dispose(); L.shadow.map = null; } }
    }
    /** Bölünmüş ekran: n görünüm (1-4). Her görünümün kamerası cams[i], gölge odağı focus[i] = [x, y, z]. */
    split(n) { this.views = n; while (this.cams.length < n) { const c = this.camera.clone(); this.cams.push(c); } this.focus = []; this.resize(); }
    /** i. görünümün ekrandaki yeri (CSS piksel): { x, y, w, h } */
    rect(i = 0) { const w = this.w / this.cx, h = this.h / this.cy; return { x: (i % this.cx) * w, y: Math.floor(i / this.cx) * h, w, h }; }
    setQuality(q) { this.opts.quality = Q[q] ? q : 'high'; this.scaleDown = 1; this.tier = 0; this.slow = 0; this.warm = 0; this.setShadow(); this.resize(); }
    resize() {
      const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight, q = Object.assign({}, Q[this.opts.quality]), tr = this.tier || 0; if (tr > 0) q.ao = false; if (tr > 1) q.msaa = Math.min(q.msaa, 2); if (tr > 3) q.msaa = 0; if (tr > 4) q.bloom = false; this.scaleDown = [1, 1, 0.85, 0.72, 0.65, 0.55][tr];
      this.w = w; this.h = h; const pr = Math.min(window.devicePixelRatio || 1, q.dpr) * this.scaleDown; this.r.setPixelRatio(pr); this.r.setSize(w, h, false);
      const n = this.views, cx = n === 1 ? 1 : 2, cy = n > 2 ? 2 : 1; this.cx = cx; this.cy = cy;
      /* menüde sahne sağa kayar: soldaki metin oyunun üstünü örtmesin */ if (this.shift && n === 1 && w > 860) this.camera.setViewOffset(w, h, -w * this.shift, 0, w, h); else this.camera.clearViewOffset();
      this.post.size(Math.max(2, Math.floor(w * pr / cx)), Math.max(2, Math.floor(h * pr / cy)), q); this.pr = pr;
      for (const c of this.cams) { c.aspect = (w / cx) / (h / cy); c.updateProjectionMatrix(); }
    }
    /** Güneş gölgesi hedefi izler; titremesin diye gölge dokusu adımlarına oturtulur. */
    follow(x, y, z) { const st = this.sunRange * 2 / Q[this.opts.quality].shadow * 4; x = Math.round(x / st) * st; z = Math.round(z / st) * st; this.sun.target.position.set(x, y, z); this.sun.position.set(x, y, z).addScaledVector(this.sunDir, 70); }
    shake(v) { if (!this.opts.reduced) this.shakeT = Math.min(1, this.shakeT + v * this.opts.shake); }
    /** Parçacık patlaması. o: { n, speed, up, size, life, grav, color|colors, spread, glow (1+ ise parlar) } */
    burst(x, y, z, o) {
      const n = Math.round(o.n * (this.opts.reduced ? 0.4 : 1) * Q[this.opts.quality].parts / PN);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.283, e = Math.random(), sp = (o.speed || 4) * (0.4 + 0.6 * Math.random());
        const p = { x: x + (Math.random() - 0.5) * (o.spread || 0), y, z: z + (Math.random() - 0.5) * (o.spread || 0), vx: Math.cos(a) * sp * (1 - e * 0.5), vy: (o.up || 0) + sp * e, vz: Math.sin(a) * sp * (1 - e * 0.5), s: (o.size || 0.15) * (0.6 + Math.random() * 0.8), t: 0, life: (o.life || 0.8) * (0.6 + Math.random() * 0.6), g: o.grav === undefined ? 12 : o.grav, r: Math.random() * 6 };
        this.parts[this.pi] = p; this.pm.setColorAt(this.pi, _c.set(o.colors ? o.colors[(Math.random() * o.colors.length) | 0] : o.color || '#ffffff').multiplyScalar(o.glow || 1)); this.pi = (this.pi + 1) % PN;
      }
      this.pm.instanceColor.needsUpdate = true;
    }
    /** Yumuşak toz ya da duman. o: { n, size, grow, life, speed, up, color, alpha, spread, glow } */
    puff(x, y, z, o = {}) {
      const n = Math.round((o.n || 6) * (this.opts.reduced ? 0.5 : 1)); _c.set(o.color || '#d8cbb0').multiplyScalar(o.glow || 1);
      for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = (o.speed || 1.2) * (0.4 + Math.random()); this.soft[this.si] = { x: x + (Math.random() - 0.5) * (o.spread || 0.3), y: y + Math.random() * 0.1, z: z + (Math.random() - 0.5) * (o.spread || 0.3), vx: Math.cos(a) * s, vy: (o.up || 0.5) * Math.random(), vz: Math.sin(a) * s, s: (o.size || 0.5) * (0.6 + Math.random() * 0.8), gr: o.grow === undefined ? 1.6 : o.grow, t: 0, life: (o.life || 0.7) * (0.7 + Math.random() * 0.6), a: o.alpha || 0.35, c: [_c.r, _c.g, _c.b] }; this.si = (this.si + 1) % 160; }
    }
    stepParts(dt) {
      for (let i = 0; i < this.parts.length; i++) {
        const p = this.parts[i]; if (!p) continue;
        p.t += dt; p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        const s = p.t >= p.life ? 0 : p.s * (1 - p.t / p.life);
        _e.set(p.r + p.t * 5, p.r + p.t * 7, 0); _q.setFromEuler(_e); _m.compose(_v.set(p.x, p.y, p.z), _q, _s.set(s, s * 0.7, s));
        this.pm.setMatrixAt(i, _m); if (!s) this.parts[i] = null;
      }
      this.pm.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < this.soft.length; i++) { const p = this.soft[i]; if (!p) continue; p.t += dt; const k = p.t / p.life; if (k >= 1) { this.sk.setW(i, 0); this.sd.setW(i, 0); this.soft[i] = null; continue; } const d = Math.exp(-2.5 * dt); p.vx *= d; p.vz *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; this.sd.setXYZW(i, p.x, p.y, p.z, p.s * (1 + p.gr * k)); this.sk.setXYZW(i, p.c[0], p.c[1], p.c[2], p.a * (1 - k) * Math.min(1, k * 8)); }
      this.sd.needsUpdate = this.sk.needsUpdate = true;
    }
    /** Ekrana yapışan ad etiketi (DOM; hesap fotoğrafı WebGL'e yüklenemediği için). */
    label(key, text, x, y, z, cls, show = true, view = 0) {
      if (this.views > 1) key += '/' + view; const R = this.rect(view);
      let l = this.labels.get(key);
      if (!l) { l = K.el('div', { class: 'nametag' }); this.labelRoot.appendChild(l); this.labels.set(key, l); }
      _v.set(x, y, z).project(this.cams[view]);
      const vis = show && this.opts.names && _v.z < 1 && Math.abs(_v.x) < (this.views > 1 ? 0.96 : 1.1) && Math.abs(_v.y) < (this.views > 1 ? 0.96 : 1.1);
      if (l._v !== vis) { l.hidden = !vis; l._v = vis; }
      if (!vis) return;
      if (l._t !== text) { l.textContent = text; l._t = text; } if (l._c !== cls) { l.className = 'nametag ' + (cls || ''); l._c = cls; }
      l.style.transform = `translate(${(R.x + (_v.x + 1) / 2 * R.w).toFixed(1)}px,${(R.y + (1 - _v.y) / 2 * R.h).toFixed(1)}px) translate(-50%,-100%)`;
    }
    dropLabel(key) { if (this.views > 1) for (let i = 0; i < this.views; i++) { const q = this.labels.get(key + '/' + i); if (q) { q.remove(); this.labels.delete(key + '/' + i); } } const l = this.labels.get(key); if (l) { l.remove(); this.labels.delete(key); } }
    render(dt) {
      this.t += dt; this.stepParts(dt);
      const c = this.camera;
      if (this.shakeT > 0) { const s = this.shakeT * this.shakeT * 0.5; c.position.x += (Math.random() - 0.5) * s; c.position.y += (Math.random() - 0.5) * s; this.shakeT = Math.max(0, this.shakeT - dt * 2.2); }
      this.sky.position.copy(c.position); this.sky.material.uniforms.tm.value = this.t; c.updateMatrixWorld();
      if (this.views === 1) this.post.render(this.scene, c);
      else for (let i = 0; i < this.views; i++) { const v = this.cams[i], R = this.rect(i); if (this.focus[i]) this.follow(...this.focus[i]); if (this.onView) this.onView(i); v.updateMatrixWorld(); this.sky.position.copy(v.position); this.sky.updateMatrixWorld(); this.post.render(this.scene, v, R, this.h); }
      // Kare hızı uzun süre düşükse görüntü kademe kademe hafifler: önce AO, sonra kenar yumuşatma ve çözünürlük, en son ışıma.
      if (!document.hidden && dt > 0) { this.warm = (this.warm || 0) + dt; const now = performance.now(), real = (now - (this.lastT || now)) / 1000; this.lastT = now; if (this.warm > 2 && real < 0.5) { this.slow = K.clamp(this.slow + (real > 0.0215 ? real : -real * 1.5), 0, 4); if (this.slow > 1.6 && this.tier < 5) { this.tier++; this.slow = 0; this.warm = 1; this.resize(); } } }
    }
  }
  const _c = new T.Color(), _v = new T.Vector3(), _s = new T.Vector3(), _q = new T.Quaternion(), _e = new T.Euler(), _m = new T.Matrix4();

  // ------------------------------------------------------------------ yardımcı kurucular
  const mat = (color, o) => new T.MeshStandardMaterial(Object.assign({ color, roughness: 0.75, metalness: 0 }, o));
  function mesh(geo, m, x = 0, y = 0, z = 0, cast = true, recv = true) { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = recv; return o; }
  function canvasTex(w, h, draw, repeat) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...repeat); } return t;
  }

  const SKINS = ['#e8b796', '#c98d64', '#8f5a3a', '#5a3826'];
  const _hc = new T.Color();
  /** Tek renkli geometri: köşe rengi olarak boyanır ki uzuvlar tek çizimde birleşsin. */
  function paint(g, color, x = 0, y = 0, z = 0) { if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv'); g.translate(x, y, z); _hc.set(color); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = _hc.r; a[i * 3 + 1] = _hc.g; a[i * 3 + 2] = _hc.b; } g.setAttribute('color', new T.BufferAttribute(a, 3)); return g; }
  const lathe = (pts, seg = 28) => new T.LatheGeometry((pts[0][1] > pts[pts.length - 1][1] ? pts.slice().reverse() : pts).map((p) => new T.Vector2(p[0], p[1])), seg);
  const smoothPts = (pts, n) => new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(p[0], p[1], 0)), false, 'centripetal').getPoints(n).map((p) => [Math.max(0.0001, p.x), p.y]);
  const ball = (r, sx = 1, sy = 1, sz = 1, s = 20) => { const g = new T.SphereGeometry(r, s, Math.round(s * 0.7)); g.scale(sx, sy, sz); return g; };
  function jersey(o) {
    return canvasTex(512, 256, (g, w, h) => {
      g.fillStyle = o.shirt; g.fillRect(0, 0, w, h); const dark = 'rgba(0,0,0,.16)', p = o.pattern || 'plain', c2 = o.shirt2 || '#ffffff';
      if (p === 'stripes') { g.fillStyle = c2; for (let i = 0; i < 8; i++) g.fillRect(i * w / 8, 0, w / 16, h); } if (p === 'hoops') { g.fillStyle = c2; for (let i = 0; i < 3; i++) g.fillRect(0, h * (0.2 + i * 0.27), w, h * 0.12); } if (p === 'sash') { g.strokeStyle = c2; g.lineWidth = 34; for (const x of [0, w / 2, w]) { g.beginPath(); g.moveTo(x - 70, 0); g.lineTo(x + 70, h); g.stroke(); } }
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,.08)'); gr.addColorStop(1, 'rgba(0,0,0,.14)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.fillStyle = dark; g.fillRect(0, h - 10, w, 10); g.fillStyle = c2; g.fillRect(0, h - 16, w, 5);
      if (o.number !== undefined) { g.fillStyle = o.numberColor || '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 118px Geist, Arial, sans-serif'; g.fillText(o.number, w * 0.75, h * 0.5); g.font = '800 46px Geist, Arial, sans-serif'; g.fillText(o.number, w * 0.25 - 26, h * 0.36); }
    });
  }
  /**
   * Oyuncu karakteri (boy ~1.75, +x yönüne bakar). o: { shirt, shirt2, pattern plain|stripes|hoops|sash, number, numberColor, shorts, sock, shoe, skin 0-3, hair (renk), hat, style 0-5, gloves (renk), sleeve 'short'|'long' }
   * animate(dt, { speed, air, slide, dive (-1|1), cheer, stun, kick, push, lean, roll })
   */
  class Human {
    constructor(o) {
      const g = this.g = new T.Group(), b = this.body = new T.Group(); g.add(b);
      // Vinil oyuncak dili: tek parça gövde, iri yuvarlak baş, iki nokta göz, topuz eller, küt botlar. Ayrıntı yok, siluet var.
      const sk = SKINS[(o.skin | 0) % 4], st = (o.style | 0) % 6, hair = o.hair || ['#2a211f', '#7a3f22', '#e9b44c', '#241c1c', '#4a2f24', '#2f2a3d'][st], shoe = o.shoe || '#f5f3ee', shorts = o.shorts || '#1b2230', sock = o.sock || sk;
      const vinyl = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.45 }); this.shirt = new T.MeshPhysicalMaterial({ map: jersey(o), roughness: 0.55, clearcoat: 0.2, clearcoatRoughness: 0.5 });
      const add = (par, list, m) => { const x = mesh(list.length > 1 ? T.mergeGeometries(list) : list[0], m); par.add(x); return x; };
      const hip = this.hip = new T.Group(); hip.position.y = 0.62; b.add(hip);
      const torso = lathe(smoothPts([[0.268, 0.02], [0.286, 0.1], [0.28, 0.26], [0.248, 0.4], [0.17, 0.5], [0.0001, 0.535]], 26), 36); torso.scale(0.9, 1, 1.02); torso.rotateY(Math.PI); add(hip, [torso], this.shirt);
      const pel = lathe(smoothPts([[0.0001, -0.155], [0.17, -0.145], [0.262, -0.06], [0.272, 0.03]], 14), 36); pel.scale(0.9, 1, 1.02); add(hip, [paint(pel, shorts)], vinyl);
      // Baş: hafif basık, yumuşak köşeli tek hacim
      const h = this.head = new T.Group(); h.position.y = 0.47; hip.add(h);
      const soft = (r, n, sx, sy, sz, th = Math.PI) => { const g = new T.SphereGeometry(1, 48, 32, 0, 6.2832, 0, th), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = r / Math.pow(Math.pow(Math.abs(x), n) + Math.pow(Math.abs(y), n) + Math.pow(Math.abs(z), n), 1 / n); P.setXYZ(i, x * k * sx, y * k * sy, z * k * sz); } g.computeVertexNormals(); return g; };
      add(h, [paint(soft(0.315, 2.7, 0.94, 0.9, 1.02), sk, 0, 0.3, 0)], vinyl);
      const eyes = []; for (const s of [-1, 1]) eyes.push(paint(ball(0.034, 0.42, 1.25, 0.95, 18), '#16181d', 0.293, 0.3, s * 0.098)); this.eyes = add(h, eyes, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.18 }));
      const H = [], X = [], cap = (th, k = 1.045, tilt = 0.3) => { const g = soft(0.315 * k, 2.7, 0.94, 0.9, 1.02, th); g.rotateZ(tilt); return g; }, acc = o.hat || ['#f43f5e', '#f43f5e', '#f43f5e', '#ef4444', '#f59e0b', '#fbbf24'][st];
      if (st === 0) H.push(paint(cap(1.42), hair, 0, 0.3, 0));
      if (st === 1) { H.push(paint(cap(1.45), hair, 0, 0.3, 0), paint(ball(0.125, 1, 1, 1, 24), hair, -0.12, 0.66, 0)); }
      if (st === 2) { const f = soft(0.15, 2.6, 1.75, 0.95, 0.5); H.push(paint(cap(1.15), hair, 0, 0.3, 0), paint(f, hair, 0.0, 0.585, 0)); }
      if (st === 3) { const af = soft(0.37, 2.1, 0.92, 0.98, 1.04, 1.5); af.rotateZ(0.5); H.push(paint(af, hair, -0.05, 0.36, 0)); const bd = new T.TorusGeometry(0.312, 0.034, 14, 48); bd.rotateX(Math.PI / 2); bd.scale(0.97, 1.1, 1.05); bd.rotateZ(0.12); X.push(paint(bd, acc, 0.006, 0.425, 0)); }
      if (st === 4) { X.push(paint(cap(1.36, 1.065, 0.12), acc, 0, 0.3, 0)); const v = soft(0.2, 2.4, 1, 0.13, 1.08); v.rotateZ(-0.06); X.push(paint(v, acc, 0.25, 0.4, 0)); }
      if (st === 5) { H.push(paint(cap(1.5), hair, 0, 0.3, 0)); const G = [new T.CylinderGeometry(0.17, 0.158, 0.09, 40, 1, true)]; for (let i = 0; i < 5; i++) { const a = i / 5 * 6.2832; G.push(new T.ConeGeometry(0.075, 0.13, 20).translate(Math.cos(a) * 0.12, 0.09, Math.sin(a) * 0.12)); } const cr = mesh(T.mergeGeometries(G.map((x) => x.toNonIndexed())), new T.MeshPhysicalMaterial({ color: acc, metalness: 0.9, roughness: 0.28, side: T.DoubleSide }), 0, 0.62, 0); cr.rotation.z = 0.1; h.add(cr); }
      if (H.length + X.length) add(h, H.concat(X), new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.6, clearcoat: 0.15, side: T.DoubleSide }));
      // Kısa, küt uzuvlar; iki parça olduğu için koşu hâlâ doğal bükülür
      const limb = (r1, r2, l) => lathe(smoothPts([[0.0001, r1 * 0.98], [r1 * 0.75, r1 * 0.66], [r1, 0], [r2, -l], [r2 * 0.75, -l - r2 * 0.66], [0.0001, -l - r2 * 0.98]], 16), 20), shirtC = o.shirt, long = o.sleeve === 'long';
      this.arms = [-1, 1].map((s) => { const u = new T.Group(); u.position.set(0, 0.385, s * 0.262); hip.add(u); add(u, [paint(limb(0.085, 0.074, 0.17), shirtC)], vinyl); const e = new T.Group(); e.position.y = -0.17; u.add(e); add(e, [paint(limb(0.068, 0.058, 0.13), long ? shirtC : sk), paint(ball(o.gloves ? 0.108 : 0.082, 1, 1.04, 0.95, 20), o.gloves || sk, 0.005, -0.18, 0)], vinyl); u.e = e; return u; });
      this.legs = [-1, 1].map((s) => { const u = new T.Group(); u.position.set(0, -0.05, s * 0.135); hip.add(u); add(u, [paint(limb(0.118, 0.108, 0.17), shorts)], vinyl); const e = new T.Group(); e.position.y = -0.2; u.add(e); const boot = soft(0.125, 2.5, 1.32, 0.74, 0.92); add(e, [paint(limb(0.088, 0.08, 0.2), sock), paint(boot, shoe, 0.045, -0.285, 0), paint(soft(0.122, 3, 1.3, 0.2, 0.9), '#2a2f3a', 0.045, -0.358, 0)], vinyl); u.e = e; return u; });
      this.ph = Math.random() * 6; this.k = 0; this.sl = 0; this.dv = 0; this.ar = 0; this.ch = 0; this.run = 0; this.bl = Math.random() * 4;
    }
    animate(dt, s) {
      const D = (a, b, r) => K.damp(a, b, r, dt); this.run = D(this.run, Math.min(1, s.speed / 5.5), 12); const run = this.run, fast = K.clamp((s.speed - 5) / 5, 0, 1); this.ph += dt * (2.2 + s.speed * 1.72);
      this.k = Math.max(0, this.k - dt * 3.2); if (s.kick) this.k = 1; this.sl = D(this.sl, s.slide ? 1 : 0, 15); this.dv = D(this.dv, s.dive || 0, 13); this.ar = D(this.ar, s.air ? 1 : 0, 14); this.ch = D(this.ch, s.cheer ? 1 : 0, 9);
      const [aL, aR] = this.arms, [lL, lR] = this.legs, sl = this.sl, ar = this.ar, ch = this.ch, dv = Math.abs(this.dv), g = (1 - sl) * (1 - ar) * (1 - dv), ph = this.ph;
      const leg = (l, p, i) => { const sw = Math.sin(p), lift = Math.max(0, Math.cos(p)); l.rotation.z = g * run * (sw * (0.72 + fast * 0.28) + 0.16) + ar * (i ? -0.25 : 0.95) + sl * (i ? 0.55 : 1.35) + dv * (i ? 0.2 : 0.7); l.e.rotation.z = -(g * run * (0.18 + lift * (1.25 + fast * 0.5)) + ar * (i ? 0.9 : 1.15) + sl * (i ? 1.25 : 0.08) + dv * 0.7 + (1 - run) * 0.05); l.rotation.x = (i ? -1 : 1) * 0.045; };
      leg(lL, ph, 0); leg(lR, ph + Math.PI, 1);
      if (this.k > 0) { const k = 1 - this.k, w = k < 0.22 ? -k / 0.22 * 0.7 : k < 0.5 ? -0.7 + (k - 0.22) / 0.28 * 2.35 : 1.65 * (1 - (k - 0.5) / 0.5), bl = Math.min(1, this.k * 4); lR.rotation.z = K.lerp(lR.rotation.z, w, bl); lR.e.rotation.z = K.lerp(lR.e.rotation.z, k < 0.3 ? -1.2 : -0.12, bl); }
      const arm = (a, p, d) => { const sw = Math.sin(p) * run * g; a.rotation.z = sw * (0.8 + fast * 0.25) + ar * 0.3 - sl * 0.9 + (s.push ? 1.5 : 0); a.e.rotation.z = 0.22 + run * g * (1.05 + fast * 0.35) + ar * 0.5 + (s.push ? -0.9 : 0); a.rotation.x = -d * (0.13 + ar * 0.95 + sl * 0.75 + ch * (2.55 + Math.sin(ph * 1.7 + d) * 0.18) + dv * 2.6 + (s.stun ? 0.6 : 0)); };
      arm(aL, ph + Math.PI, -1); arm(aR, ph, 1);
      const idle = 1 - run, br = Math.sin(this.t2 = (this.t2 || 0) + dt * 2); const hopC = ch * Math.abs(Math.sin(ph * 1.25)) * 0.28;
      this.body.position.y = Math.abs(Math.cos(ph)) * 0.075 * run * g - 0.025 * run * g + hopC - sl * 0.5 + dv * 0.1;
      this.hip.rotation.y = Math.sin(ph) * 0.16 * run * g; this.hip.scale.y = 1 + br * 0.006 * idle;
      this.body.rotation.z = -(0.09 + fast * 0.13) * run * g + sl * 0.95 + (s.lean || 0) - ar * 0.06; this.body.rotation.x = (s.roll || 0) + this.dv * 1.25;
      this.head.rotation.z = (0.06 + fast * 0.1) * run * g - sl * 0.55 + ch * 0.2; this.head.rotation.y = -this.hip.rotation.y * 0.8 + (idle > 0.6 ? Math.sin(this.t2 * 0.33) * 0.22 * idle : 0); this.head.rotation.x = s.stun ? Math.sin(this.t2 * 6) * 0.35 : 0;
      this.bl -= dt; if (this.bl < 0) this.bl = 2 + Math.random() * 4; this.eyes.scale.y = this.bl < 0.12 ? 0.15 : 1; this.eyes.position.y = this.bl < 0.12 ? 0.255 : 0;
    }
  }
  /** Eğimli geçişli zemin gölgesi yerine: oyuncunun altındaki halka. */
  function ring(color, r0, r1, op = 0.8) { const m = new T.Mesh(new T.RingGeometry(r0, r1, 36), new T.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false })); m.rotation.x = -Math.PI / 2; return m; }
  function webglOk() { try { const c = document.createElement('canvas'); return Boolean(c.getContext('webgl2')); } catch (e) { return false; } }

  Object.assign(K, { Stage, Human, mat, mesh, canvasTex, ring, webglOk });
})(window);
