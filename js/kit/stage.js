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
      this.cams[view].updateMatrixWorld(); _v.set(x, y, z).project(this.cams[view]);
      const vis = show && this.opts.names && _v.z < 1 && Math.abs(_v.x) < (this.views > 1 ? 0.96 : 1.1) && Math.abs(_v.y) < (this.views > 1 ? 0.96 : 1.1);
      if (l._v !== vis) { l.hidden = !vis; l._v = vis; }
      if (!vis) return;
      if (l._t !== text) { l.textContent = text; l._t = text; } if (l._c !== cls) { l.className = 'nametag ' + (cls || ''); l._c = cls; }
      l.style.transform = `translate(${(R.x + (_v.x + 1) / 2 * R.w).toFixed(1)}px,${(R.y + (1 - _v.y) / 2 * R.h).toFixed(1)}px) translate(-50%,-100%)`;
    }
    dropLabel(key) { if (this.views > 1) for (let i = 0; i < this.views; i++) { const q = this.labels.get(key + '/' + i); if (q) { q.remove(); this.labels.delete(key + '/' + i); } } const l = this.labels.get(key); if (l) { l.remove(); this.labels.delete(key); } }
    render(dt) {
      // Çizimden önce yapılır: boyut değişince tuval silinir, sonra yapılırsa bir kare siyah kalır.
      // Kare hızı uzun süre düşükse görüntü kademe kademe hafifler: önce AO, sonra kenar yumuşatma ve çözünürlük, en son ışıma.
      if (!document.hidden && dt > 0) { this.warm = (this.warm || 0) + dt; const now = performance.now(), real = (now - (this.lastT || now)) / 1000; this.lastT = now; if (this.warm > 2 && real < 0.5) { this.slow = K.clamp(this.slow + (real > 0.0215 ? real : -real * 1.5), 0, 4); if (this.slow > 1.6 && this.tier < 5) { this.tier++; this.slow = 0; this.warm = 1; this.resize(); } } }
      this.t += dt; this.stepParts(dt);
      const c = this.camera;
      if (this.shakeT > 0) { const s = this.shakeT * this.shakeT * 0.5; c.position.x += (Math.random() - 0.5) * s; c.position.y += (Math.random() - 0.5) * s; this.shakeT = Math.max(0, this.shakeT - dt * 2.2); }
      this.sky.position.copy(c.position); this.sky.material.uniforms.tm.value = this.t; c.updateMatrixWorld();
      if (this.views === 1) this.post.render(this.scene, c);
      else for (let i = 0; i < this.views; i++) { const v = this.cams[i], R = this.rect(i); if (this.focus[i]) this.follow(...this.focus[i]); if (this.onView) this.onView(i); v.updateMatrixWorld(); this.sky.position.copy(v.position); this.sky.updateMatrixWorld(); this.post.render(this.scene, v, R, this.h); }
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
      if (p === 'stripes') { g.fillStyle = c2; for (let i = 0; i < 8; i++) g.fillRect(i * w / 8, 0, w / 16, h); } if (p === 'hoops') { g.fillStyle = c2; for (let i = 0; i < 3; i++) g.fillRect(0, h * (0.2 + i * 0.27), w, h * 0.12); } if (p === 'sash') { g.strokeStyle = c2; g.lineWidth = 34; for (const x of [w * 0.75]) { g.beginPath(); g.moveTo(x - 80, 0); g.lineTo(x + 80, h); g.stroke(); } }
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,.08)'); gr.addColorStop(1, 'rgba(0,0,0,.14)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.fillStyle = dark; g.fillRect(0, h - 10, w, 10); g.fillStyle = c2; g.fillRect(0, h - 16, w, 5);
      if (p === 'plain') { g.fillStyle = 'rgba(0,0,0,.09)'; for (let i = 0; i < 16; i += 2) g.fillRect(i * w / 16, 0, w / 16, h); }
      // Sırt u=0.25, göğüs u=0.75. Desenli formada okunsun diye numara forma rengiyle çerçevelenir.
      const num = (px, x, y) => { g.font = `800 ${px}px Geist, Arial, sans-serif`; g.lineJoin = 'round'; g.lineWidth = px * 0.16; g.strokeStyle = o.shirt; g.strokeText(o.number, x, y); g.fillStyle = o.numberColor || '#ffffff'; g.fillText(o.number, x, y); };
      if (o.number !== undefined) { g.textAlign = 'center'; g.textBaseline = 'middle'; num(116, w * 0.25, h * 0.52); if (p !== 'sash') num(44, w * 0.75 - 26, h * 0.42); g.fillStyle = o.numberColor || '#ffffff'; g.beginPath(); g.moveTo(w * 0.75 + 14, h * 0.34); g.lineTo(w * 0.75 + 42, h * 0.34); g.lineTo(w * 0.75 + 42, h * 0.43); g.quadraticCurveTo(w * 0.75 + 40, h * 0.49, w * 0.75 + 28, h * 0.52); g.quadraticCurveTo(w * 0.75 + 16, h * 0.49, w * 0.75 + 14, h * 0.43); g.closePath(); g.lineWidth = 8; g.strokeStyle = o.shirt; g.stroke(); g.fill(); }
    });
  }
  /**
   * Oyuncu karakteri (boy ~1.75, +x yönüne bakar). o: { shirt, shirt2, pattern plain|stripes|hoops|sash, number, numberColor, shorts, sock, shoe, skin 0-3, hair (renk), hat, style 0-5, gloves (renk), sleeve 'short'|'long' }
   * animate(dt, { speed, air, slide, dive (-1|1), cheer, stun, kick, push, lean, roll })
   */
  class Human {
    constructor(o) {
      const g = this.g = new T.Group(), b = this.body = new T.Group(); g.add(b);
      // Vinil oyuncak dili: iri yuvarlak baş, sade ama ifadeli yüz, dolgun tek parça saç, kısa küt uzuvlar.
      const sk = SKINS[(o.skin | 0) % 4], st = (o.style | 0) % 6, hair = o.hair || ['#14110f', '#7a3f22', '#e9b44c', '#17100e', '#3a231a', '#1d1a2b'][st], shoe = o.shoe || ['#f5f3ee', '#fbbf24', '#22d3ee', '#f5f3ee', '#fb7185', '#fbbf24'][st], shorts = o.shorts || '#1b2230', sock = o.sock || sk, trim = o.shirt2 || '#ffffff';
      const vinyl = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.45 }); this.shirt = new T.MeshPhysicalMaterial({ map: jersey(o), roughness: 0.6, clearcoat: 0.12, clearcoatRoughness: 0.5 });
      const add = (par, list, m) => { const x = mesh(list.length > 1 ? T.mergeGeometries(list) : list[0], m); par.add(x); return x; }, tone = (c, k) => '#' + new T.Color(c).multiplyScalar(k).getHexString(), torus = (r, w, sx, sz, seg = 32) => { const q = new T.TorusGeometry(r, w, 8, seg); q.rotateX(Math.PI / 2); q.scale(sx, 1, sz); return q; };
      const hip = this.hip = new T.Group(); hip.position.y = 0.62; b.add(hip);
      const torso = lathe(smoothPts([[0.245, -0.035], [0.262, 0.0], [0.268, 0.1], [0.27, 0.25], [0.246, 0.385], [0.172, 0.49], [0.0001, 0.53]], 26), 36); torso.scale(0.88, 1, 1.03); torso.rotateY(Math.PI); add(hip, [torso], this.shirt);
      const pel = lathe(smoothPts([[0.0001, -0.15], [0.15, -0.14], [0.235, -0.075], [0.24, 0.0]], 12), 32); pel.scale(0.9, 1, 1.02);
      add(hip, [paint(pel, shorts), paint(torus(0.128, 0.026, 1, 1.02), trim, 0, 0.492, 0)], vinyl);
      // Baş: hafif basık, yumuşak köşeli hacim. HA, HB, HC yarı eksenler; saç ve yüz parçaları bu yüzeye oturur.
      const h = this.head = new T.Group(); h.position.y = 0.47; hip.add(h); const HA = 0.296, HB = 0.2835, HC = 0.321, HN = 2.7, HY = 0.3;
      const soft = (r, n, sx, sy, sz, th = Math.PI) => { const g = new T.SphereGeometry(1, r < 0.2 ? 24 : 40, r < 0.2 ? 16 : 26, 0, 6.2832, 0, th), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = r / Math.pow(Math.pow(Math.abs(x), n) + Math.pow(Math.abs(y), n) + Math.pow(Math.abs(z), n), 1 / n); P.setXYZ(i, x * k * sx, y * k * sy, z * k * sz); } g.computeVertexNormals(); return g; };
      const headR = (x, y, z) => 1 / Math.pow(Math.pow(Math.abs(x) / HA, HN) + Math.pow(Math.abs(y) / HB, HN) + Math.pow(Math.abs(z) / HC, HN), 1 / HN), face = (y, z) => HA * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(y) / HB, HN) - Math.pow(Math.abs(z) / HC, HN)), 1 / HN);
      const HD = [paint(soft(0.315, HN, 0.94, 0.9, 1.02), sk, 0, HY, 0), paint(ball(0.03, 0.8, 0.85, 1.05, 14), tone(sk, 0.94), face(-0.035, 0) + 0.006, HY - 0.035, 0)]; if (st !== 5) for (const q of [-1, 1]) HD.push(paint(ball(0.062, 0.72, 1.05, 0.5, 16), sk, -0.012, HY - 0.02, q * 0.322), paint(ball(0.036, 0.72, 1.05, 0.4, 12), tone(sk, 0.78), 0.004, HY - 0.02, q * 0.344)); add(h, HD, vinyl);
      const eyes = [], brow = []; for (const q of [-1, 1]) {
        eyes.push(paint(ball(0.036, 0.42, 1.28, 0.95, 18), '#16181d', face(0.01, 0.1) - 0.002, HY + 0.01, q * 0.1), paint(ball(0.0105, 0.6, 1, 1, 8), '#ffffff', face(0.01, 0.1) + 0.0135, HY + 0.028, q * 0.1 - 0.011));
        const w = new T.CapsuleGeometry(0.0125, 0.055, 4, 10); w.rotateX(Math.PI / 2); w.rotateX(q * 0.14); w.scale(0.8, 1, 1); brow.push(paint(w, tone(hair, st === 2 ? 0.62 : 0.8), face(0.088, 0.105) + 0.004, HY + 0.088, q * 0.105));
      }
      const plain = (geo, m) => { const x = add(h, geo, m); x.castShadow = false; return x; }, dark = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, side: T.DoubleSide }); this.eyes = plain(eyes, dark); this.brows = plain(brow, dark);
      // Ağız: sakinken ince gülümseme, sevinçte açık
      const my = -0.098, bend = (geo, off) => { const P = geo.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i), z = P.getX(i); P.setXYZ(i, face(my + y, z) + off + P.getZ(i), HY + my + y, z); } geo.computeVertexNormals(); return geo; };
      const sm = new T.TorusGeometry(0.052, 0.0085, 6, 20, 1.9); sm.rotateZ(-Math.PI / 2 - 0.95); sm.translate(0, 0.045, 0); this.smile = plain([paint(bend(sm, 0), tone(sk, 0.3))], dark);
      const mo = new T.CircleGeometry(0.062, 24, Math.PI, Math.PI), tg = new T.CircleGeometry(0.034, 16); tg.scale(1, 0.62, 1); tg.translate(0, -0.036, 0); const te = new T.PlaneGeometry(0.094, 0.016, 8, 1); te.translate(0, -0.009, 0); this.grin = plain([paint(bend(mo, 0.004), '#4a1418'), paint(bend(tg, 0.007), '#e0606a'), paint(bend(te, 0.008), '#ffffff')], dark); this.grin.visible = false;
      /** Baş yüzeyini izleyen dolgun saç. line(φ): saç çizgisinin tepeden açısı, vol(θ, φ): kalınlık. φ=0 alın, π ense. */
      const hairCap = (line, vol, rows = 20, seg = 56) => {
        const P = [], I = []; for (let j = 0; j <= rows; j++) for (let i = 0; i <= seg; i++) { const f = i / seg * 6.28319, end = line(f), v = j / rows, th = end * v, x = Math.sin(th) * Math.cos(f), y = Math.cos(th), z = Math.sin(th) * Math.sin(f), edge = v > 0.84 ? Math.sqrt(Math.max(0, 1 - ((v - 0.84) / 0.16) ** 2)) : 1, r = headR(x, y, z) * (0.985 + (0.03 + vol(th, f)) * edge); P.push(x * r, HY + y * r, z * r); }
        for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const p = j * (seg + 1) + i, q = p + seg + 1; I.push(p, p + 1, q, p + 1, q + 1, q); } const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(P, 3)); geo.setIndex(I); geo.computeVertexNormals();
        const N = geo.attributes.normal; for (let j = 0; j <= rows; j++) { const p = j * (seg + 1), q = p + seg, n = new T.Vector3(N.getX(p) + N.getX(q), N.getY(p) + N.getY(q), N.getZ(p) + N.getZ(q)).normalize(); for (const k of [p, q]) N.setXYZ(k, n.x, n.y, n.z); } for (let i = 0; i <= seg; i++) N.setXYZ(i, 0, 1, 0); return geo;
      };
      const mix = (f, front, side, back) => { const c = Math.cos(f); return c > 0 ? K.lerp(side, front, K.clamp(c * 1.5 - 0.3, 0, 1)) : K.lerp(side, back, K.clamp(-c * 1.6, 0, 1)); }, front = (f) => Math.max(0, Math.cos(f)) ** 2;
      const spike = (len, r, x, y, z, tz, tx = 0) => { const q = lathe(smoothPts([[0.0001, len], [r * 0.3, len * 0.86], [r * 0.82, len * 0.36], [r, 0], [r * 0.7, -0.04], [0.0001, -0.05]], 14), 16); q.rotateX(tx); q.rotateZ(tz); return paint(q, hair, x, y, z); };
      const H = [], X = [], acc = o.hat || ['#f43f5e', '#ef4444', '#f43f5e', '#ef4444', '#f59e0b', '#fbbf24'][st];
      if (st === 0) H.push(paint(hairCap((f) => mix(f, 0.98 + 0.12 * Math.sin(f * 2 + 0.7), 1.5, 2.08), (th, f) => 0.1 + 0.2 * front(f) * Math.sin(Math.min(1, th / 0.95) * 2.6) + 0.05 * Math.sin(f - 0.8) + 0.016 * Math.sin(f * 9 + th * 5)), hair)); // yana taranmış kâkül
      if (st === 1) { H.push(paint(hairCap((f) => mix(f, 0.9, 1.52, 2.02), (th, f) => 0.045 + 0.014 * Math.sin(f * 14) * Math.min(1, th)), hair), paint(ball(0.135, 1, 0.94, 1, 24), hair, -0.13, HY + 0.375, 0)); X.push(paint(torus(0.082, 0.024, 1, 1, 24).rotateZ(0.42), acc, -0.1, HY + 0.285, 0)); for (const q of [-1, 1]) H.push(paint(new T.CapsuleGeometry(0.018, 0.1, 4, 10).rotateX(q * -0.12), hair, 0.1, HY + 0.015, q * 0.315)); }
      if (st === 2) { H.push(paint(hairCap((f) => mix(f, 0.86 + 0.05 * Math.cos(f * 10), 1.4, 1.95), () => 0.05), hair)); [[0.17, 0.235, 0, 0.2, -0.5], [0.13, 0.225, 0.13, 0.17, -0.42, 0.45], [0.13, 0.225, -0.13, 0.17, -0.42, -0.45], [0.03, 0.27, 0.07, 0.2, -0.06, 0.24], [0.03, 0.27, -0.08, 0.2, -0.02, -0.28], [-0.11, 0.25, 0.02, 0.18, 0.4, 0.05], [-0.09, 0.215, 0.17, 0.14, 0.34, 0.62], [-0.09, 0.215, -0.17, 0.14, 0.34, -0.62], [-0.2, 0.17, 0.07, 0.16, 0.5, 0.15], [-0.2, 0.17, -0.08, 0.15, 0.55, -0.2]].forEach(([x, y, z, l, tz, tx]) => H.push(spike(l, 0.082, x, HY + y, z, tz, tx || 0))); }
      if (st === 3) { // kabarık afro: dolgun gövde üstünde düzenli bukleler
        const line = (f) => mix(f, 0.8, 1.5, 2.05); H.push(paint(hairCap(line, () => 0.2), hair));
        for (let i = 0; i < 150; i++) { const y = 1 - 2 * (i + 0.5) / 150, q = Math.sqrt(1 - y * y), f = i * 2.39996, th = Math.acos(y), x = Math.cos(f) * q, z = Math.sin(f) * q; if (th > line(Math.atan2(z, x)) - 0.09) continue; const r = headR(x, y, z) * 0.45 + 0.3 * 0.55 + 0.055, c = new T.SphereGeometry(0.062, 10, 7); H.push(paint(c, hair, x * r - 0.012, HY + y * r + 0.012, z * r)); }
        X.push(paint(torus(1, 0.1, 1, 1, 56).scale(HA * 1.0, 0.36, HC * 1.0).rotateZ(0.1), acc, 0.012, HY + 0.135, 0)); }
      if (st === 4) { H.push(paint(hairCap((f) => mix(f, 1.02, 1.6, 2.12), () => 0.045), hair)); X.push(paint(hairCap((f) => mix(f, 1.08, 1.2, 1.3), (th, f) => 0.105 + 0.03 * front(f)), acc), paint(ball(0.024, 1, 0.6, 1, 12), tone(acc, 0.8), 0, HY + 0.325, 0)); const v = soft(0.19, 2.3, 1.05, 0.1, 1.12); v.rotateZ(-0.16); X.push(paint(v, tone(acc, 0.86), 0.29, HY + 0.142, 0)); for (const q of [-0.52, 0.52]) { const arc = new T.TorusGeometry(0.318, 0.004, 5, 28, Math.PI * 0.78); arc.rotateZ(0.35); arc.rotateY(q * 2); X.push(paint(arc, tone(acc, 0.72), 0, HY + 0.012, 0)); } }
      if (st === 5) {
        H.push(paint(hairCap((f) => mix(f, 0.94 + 0.05 * Math.cos(f * 7), 1.72, 2.5), (th, f) => 0.1 + 0.07 * (1 - front(f)) * Math.min(1, th / 1.8) + 0.02 * Math.sin(f * 8)), hair)); const G = [new T.CylinderGeometry(0.2, 0.185, 0.075, 40, 1, true), torus(0.187, 0.017, 1, 1, 40).translate(0, -0.036, 0)]; for (let i = 0; i < 6; i++) { const q = i / 6 * 6.2832, c = Math.cos(q) * 0.197, z = Math.sin(q) * 0.197; G.push(new T.ConeGeometry(0.066, 0.12, 4, 1).rotateY(Math.PI / 4).scale(0.35, 1, 1).rotateY(-q).translate(c, 0.092, z), new T.SphereGeometry(0.021, 10, 8).translate(c * 1.01, 0.158, z * 1.01)); }
        const cr = mesh(T.mergeGeometries(G.map((x) => { x = x.toNonIndexed(); return x; })), new T.MeshPhysicalMaterial({ color: acc, metalness: 0.85, roughness: 0.3, side: T.DoubleSide }), -0.01, HY + 0.32, 0); cr.rotation.z = 0.08; h.add(cr);
      }
      if (H.length + X.length) add(h, H.concat(X), new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.62, clearcoat: 0.12, side: T.DoubleSide }));
      // Kısa, küt uzuvlar; iki parça olduğu için koşu hâlâ doğal bükülür
      const limb = (r1, r2, l) => lathe(smoothPts([[0.0001, r1 * 0.98], [r1 * 0.75, r1 * 0.66], [r1, 0], [r2, -l], [r2 * 0.75, -l - r2 * 0.66], [0.0001, -l - r2 * 0.98]], 16), 20), tube = (pts, seg = 22) => lathe(pts, seg), shirtC = o.shirt, long = o.sleeve === 'long';
      this.arms = [-1, 1].map((s) => {
        const u = new T.Group(); u.position.set(0, 0.385, s * 0.25); hip.add(u); add(u, [paint(limb(0.088, 0.082, 0.14), shirtC), paint(torus(0.082, 0.0135, 1, 1, 22), long ? shirtC : trim, 0, -0.165, 0)], vinyl); const e = new T.Group(); e.position.y = -0.17; u.add(e);
        const glove = o.gloves, hand = glove || sk; add(e, [paint(limb(0.066, 0.055, 0.13), long ? shirtC : sk), paint(ball(glove ? 0.104 : 0.076, 0.92, 1.1, 0.86, 20), hand, 0.006, -0.19, 0), paint(ball(glove ? 0.044 : 0.032, 1, 1.35, 1, 12), hand, glove ? 0.082 : 0.058, -0.17, -s * 0.03)].concat(glove ? [paint(torus(0.066, 0.02, 1, 1, 20), trim, 0, -0.118, 0)] : []), vinyl); u.e = e; return u;
      });
      this.legs = [-1, 1].map((s) => {
        const u = new T.Group(); u.position.set(0, -0.05, s * 0.128); hip.add(u);
        const leg = tube([[0.0001, 0.1], [0.09, 0.075], [0.118, 0], [0.126, -0.1], [0.134, -0.172], [0.126, -0.18], [0.09, -0.17]]); leg.scale(1, 1, 0.97); const stripe = new T.CapsuleGeometry(0.014, 0.15, 3, 8); stripe.scale(1.25, 1, 0.5); stripe.rotateX(-s * 0.06);
        add(u, [paint(leg, shorts), paint(stripe, trim, 0, -0.075, s * 0.121)], vinyl); const e = new T.Group(); e.position.y = -0.2; u.add(e);
        const boot = soft(0.118, 2.5, 1.36, 0.7, 0.88), B = [paint(ball(0.083, 1, 1, 1, 16), sk, 0, -0.006, 0), paint(limb(0.08, 0.074, 0.19).translate(0, -0.03, 0), sock), paint(torus(0.079, 0.014, 1, 1, 22), trim, 0, -0.056, 0), paint(boot, shoe, 0.045, -0.288, 0), paint(soft(0.115, 3, 1.36, 0.17, 0.88), '#2a2f3a', 0.045, -0.352, 0)];
        for (let i = 0; i < 3; i++) B.push(paint(new T.CapsuleGeometry(0.008, 0.045, 3, 6).rotateX(Math.PI / 2), '#2a2f3a', 0.075 + i * 0.032, -0.212 - i * i * 0.0035 - i * 0.004, 0)); add(e, B, vinyl); u.e = e; return u;
      });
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
      this.bl -= dt; if (this.bl < 0) this.bl = 2 + Math.random() * 4; this.eyes.scale.y = this.bl < 0.12 ? 0.15 : 1; this.eyes.position.y = this.bl < 0.12 ? 0.2635 : 0;
      const joy = ch > 0.4 || s.happy, effort = this.k > 0.3 || sl > 0.4 || s.push; this.grin.visible = Boolean(joy); this.smile.visible = !joy; this.brows.position.y = D(this.brows.position.y, joy || s.stun ? 0.022 : effort ? -0.02 : 0, 14);
    }
  }
  /** Eğimli geçişli zemin gölgesi yerine: oyuncunun altındaki halka. */
  function ring(color, r0, r1, op = 0.8) { const m = new T.Mesh(new T.RingGeometry(r0, r1, 36), new T.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false })); m.rotation.x = -Math.PI / 2; return m; }
  function webglOk() { try { const c = document.createElement('canvas'); return Boolean(c.getContext('webgl2')); } catch (e) { return false; } }

  Object.assign(K, { Stage, Human, mat, mesh, canvasTex, ring, webglOk });
})(window);
