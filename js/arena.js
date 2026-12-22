/* Stadyum: çim, reklam panoları, cam kafes, kaleler, tribünler, çatı, projektörler ve şehir. Hepsi yordamsal. */
(function () {
  'use strict';
  const K = window.K, T = window.THREE, GOL = window.GOL, { GOAL, CORNER } = GOL;
  const V = (x, y, z) => new T.Vector3(x, y, z);
  const FONT = 'Geist, "Segoe UI", sans-serif';

  /** Yuvarlak köşeli saha çevresi. İçeriden bakınca soldan sağa ilerler. */
  function ringPath(L, W, off, seg = 14, step = 1.2) {
    const r = CORNER + off, X = L - CORNER, Z = W - CORNER, out = [];
    const line = (x0, z0, x1, z1, nx, nz, side) => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / step)); for (let i = 0; i < n; i++) out.push({ x: x0 + (x1 - x0) * i / n, z: z0 + (z1 - z0) * i / n, nx, nz, side }); };
    const arc = (cx, cz, a, side) => { for (let i = 0; i < seg; i++) { const k = a + i / seg * Math.PI / 2; out.push({ x: cx + Math.cos(k) * r, z: cz + Math.sin(k) * r, nx: Math.cos(k), nz: Math.sin(k), side }); } };
    line(-X, -Z - r, X, -Z - r, 0, -1, 'N'); arc(X, -Z, -Math.PI / 2, 'E'); line(X + r, -Z, X + r, Z, 1, 0, 'E'); arc(X, Z, 0, 'E'); line(X, Z + r, -X, Z + r, 0, 1, 'S'); arc(-X, Z, Math.PI / 2, 'W'); line(-X - r, Z, -X - r, -Z, -1, 0, 'W'); arc(-X, -Z, Math.PI, 'W');
    out.push(Object.assign({}, out[0])); let s = 0; out.forEach((p, i) => { if (i) s += Math.hypot(p.x - out[i - 1].x, p.z - out[i - 1].z); p.s = s; }); out.len = s; return out;
  }
  const shift = (path, d) => path.map((p) => Object.assign({}, p, { x: p.x + p.nx * d, z: p.z + p.nz * d }));
  /** Dörtgenlerden geometri biriktirir. */
  class Geo {
    constructor() { this.p = []; this.n = []; this.u = []; this.i = []; }
    quad(a, b, c, d, n, uv) { const k = this.p.length / 3; for (const q of [a, b, c, d]) this.p.push(q[0], q[1], q[2]); for (let i = 0; i < 4; i++) { const m = n.length === 4 ? n[i] : n; this.n.push(m[0], m[1], m[2]); } this.u.push(...(uv || [0, 0, 1, 0, 1, 1, 0, 1])); this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); }
    build() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i); return g; }
  }
  /** Çevre boyunca dik şerit. us: metre başına u. out: dış yüz. */
  function ribbon(path, y0, y1, us, keep, out) {
    const g = new Geo();
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], b = path[i + 1]; if (keep && !keep(a, b)) continue; const s = out ? 1 : -1, na = [a.nx * s, 0, a.nz * s], nb = [b.nx * s, 0, b.nz * s], u0 = a.s * us, u1 = b.s * us;
      if (out) g.quad([b.x, y0, b.z], [a.x, y0, a.z], [a.x, y1, a.z], [b.x, y1, b.z], [nb, na, na, nb], [u1, 0, u0, 0, u0, 1, u1, 1]); else g.quad([a.x, y0, a.z], [b.x, y0, b.z], [b.x, y1, b.z], [a.x, y1, a.z], [na, nb, nb, na], [u0, 0, u1, 0, u1, 1, u0, 1]);
    }
    return g.build();
  }
  /** Çevre boyunca yatay şerit (üst yüz). */
  function flatRibbon(a, b, y, keep) { const g = new Geo(); for (let i = 0; i < a.length - 1; i++) { if (keep && !keep(a[i], a[i + 1])) continue; g.quad([a[i].x, y, a[i].z], [a[i + 1].x, y, a[i + 1].z], [b[i + 1].x, y, b[i + 1].z], [b[i].x, y, b[i].z], [0, 1, 0]); } return g.build(); }
  const merge = (l) => T.mergeGeometries(l.map((g) => { const x = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(x.attributes)) if (!['position', 'normal', 'uv'].includes(k)) x.deleteAttribute(k); return x; }));
  function rod(a, b, r, s = 8) { const d = b.clone().sub(a), l = d.length(), g = new T.CylinderGeometry(r, r, l, s, 1, true); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); return g; }
  function box(w, h, d, x, y, z, r = 0.05) { const g = K.rbox(w, h, d, r, 1); g.translate(x, y, z); return g; }

  // ------------------------------------------------------------------ dokular
  function noiseCanvas(cells, seed, lo, hi) { const n = 256, f = K.tfbm(n, cells, 5, seed), c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), d = g.createImageData(n, n); for (let i = 0; i < n * n; i++) d.data[i * 4 + 3] = K.clamp((f[i] - lo) / (hi - lo), 0, 1) * 255; g.putImageData(d, 0, 0); return c; }
  function tint(c, color) { const o = document.createElement('canvas'); o.width = c.width; o.height = c.height; const g = o.getContext('2d'); g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, o.width, o.height); return o; }
  function pitchTex(L, W) {
    const w = 2560, h = Math.round(w * W / L), k = w / (2 * L);
    const t = K.canvasTex(w, h, (g) => {
      const X = (x) => (x + L) * k, Z = (z) => (z + W) * k, n = Math.round(L / 1.9) * 2, bw = w / n;
      for (let i = 0; i < n; i++) { const e = i % 2, a = e ? '#6a9c3f' : '#4c7f2f', b = e ? '#5f9139' : '#538634', gr = g.createLinearGradient(i * bw, 0, (i + 1) * bw, 0); gr.addColorStop(0, b); gr.addColorStop(0.07, a); gr.addColorStop(0.93, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(Math.floor(i * bw), 0, Math.ceil(bw) + 1, h); }
      for (let j = 0, m = Math.round(W / 1.9) * 2; j < m; j += 2) { g.fillStyle = 'rgba(255,255,200,.04)'; g.fillRect(0, j * h / m, w, h / m); }
      const big = tint(noiseCanvas(4, 5, 0.42, 0.78), '#2a5519'), dry = tint(noiseCanvas(8, 9, 0.5, 0.86), '#b7ab58'), soil = tint(noiseCanvas(16, 21, 0.36, 0.7), '#8a7148');
      g.globalAlpha = 0.36; for (let x = 0; x < w; x += 900) for (let y = 0; y < h; y += 900) g.drawImage(big, x, y, 900, 900);
      g.globalAlpha = 0.34; for (let x = -300; x < w; x += 700) for (let y = -200; y < h; y += 700) g.drawImage(dry, x, y, 700, 700); g.globalAlpha = 1;
      // Aşınma: kale önleri ve orta nokta
      const wear = (x, z, rx, rz, a) => { const s = 420, c = document.createElement('canvas'); c.width = c.height = s; const q = c.getContext('2d'); q.drawImage(soil, 0, 0, s, s); q.globalCompositeOperation = 'destination-in'; const gr = q.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.5, 'rgba(0,0,0,.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = gr; q.fillRect(0, 0, s, s); g.globalAlpha = a; g.drawImage(c, X(x - rx), Z(z - rz), rx * 2 * k, rz * 2 * k); g.globalAlpha = 1; };
      for (const s of [-1, 1]) { wear(s * (L - 1), 0, 3, 4, 0.7); wear(s * (L - 6.4), 0, 1.6, 1.6, 0.45); } wear(0, 0, 2.2, 2.2, 0.5); wear(-L * 0.4, W * 0.5, 5, 3, 0.2); wear(L * 0.45, -W * 0.45, 5, 3, 0.2);
      // Çizgiler
      const m = 0.42; g.strokeStyle = g.fillStyle = 'rgba(248,250,244,.94)'; g.lineWidth = 0.11 * k;
      g.beginPath(); g.roundRect(X(-L + m), Z(-W + m), (2 * L - 2 * m) * k, (2 * W - 2 * m) * k, (CORNER - m) * k); g.stroke(); g.beginPath(); g.moveTo(w / 2, Z(-W + m)); g.lineTo(w / 2, Z(W - m)); g.stroke();
      g.beginPath(); g.arc(w / 2, h / 2, 3 * k, 0, 7); g.stroke(); g.beginPath(); g.arc(w / 2, h / 2, 0.16 * k, 0, 7); g.fill();
      for (const s of [-1, 1]) {
        g.save(); g.translate(X(s * (L - m)), h / 2); g.scale(-s, 1); const a = 5.6 * k, q = GOAL.w * 0.35 * k;
        g.beginPath(); g.moveTo(0, -q - a); g.arc(0, -q, a, -Math.PI / 2, 0); g.lineTo(a, q); g.arc(0, q, a, 0, Math.PI / 2); g.stroke(); g.beginPath(); g.arc(6 * k, 0, 0.13 * k, 0, 7); g.fill(); g.restore();
      }
      g.globalAlpha = 0.22; for (let x = 0; x < w; x += 340) for (let y = 0; y < h; y += 340) g.drawImage(big, x, y, 340, 340); g.globalAlpha = 1;
    });
    t.anisotropy = 16; return t;
  }
  function ledTex() {
    const P = [['#1b2540', 'CaYaDev', '#ffffff'], ['#c81e1e', 'Gol Arenası', '#ffffff'], ['#f5f1e8', 'game.cayadev.com', '#1b2540'], ['#1d4ed8', 'Gol Arenası', '#ffffff']];
    const draw = (g) => {
      P.forEach(([bg, txt, c], i) => { g.fillStyle = bg; g.fillRect(i * 1024, 0, 1024, 128); g.fillStyle = c; g.font = '700 74px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, i * 1024 + 512, 68, 720); });
    };
    const t = K.canvasTex(4096, 128, draw); t.wrapS = T.RepeatWrapping; t.anisotropy = 8;
    if (document.fonts) document.fonts.load('700 74px Geist').then(() => { draw(t.image.getContext('2d')); t.needsUpdate = true; }).catch(() => {});
    return t;
  }
  function netTex() { const t = K.canvasTex(128, 128, (g) => { g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); for (let i = 0; i <= 4; i++) { g.moveTo(i * 32, 0); g.lineTo(i * 32, 128); g.moveTo(0, i * 32); g.lineTo(128, i * 32); } g.stroke(); }); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t; }

  // ------------------------------------------------------------------ kale
  class Goal {
    constructor(side, L, M) {
      this.side = side; const g = this.g = new T.Group(), { w, h, d } = GOAL, s2 = 0.05; g.position.x = side * L; if (side < 0) g.rotation.y = Math.PI;
      const fr = new T.CatmullRomCurve3([V(s2, 0, -w), V(s2, h * 0.5, -w), V(s2, h - 0.2, -w), V(s2, h - 0.03, -w + 0.09), V(s2, h + 0.03, -w + 0.28), V(s2, h + 0.03, 0), V(s2, h + 0.03, w - 0.28), V(s2, h - 0.03, w - 0.09), V(s2, h - 0.2, w), V(s2, h * 0.5, w), V(s2, 0, w)], false, 'centripetal');
      g.add(K.mesh(new T.TubeGeometry(fr, 90, 0.075, 12), M.post)); const back = [rod(V(d, h - 0.12, -w), V(d, h - 0.12, w), 0.035), rod(V(d, 0.04, -w), V(d, 0.04, w), 0.035)];
      for (const s of [-1, 1]) back.push(rod(V(s2, h, s * w), V(d, h - 0.12, s * w), 0.035), rod(V(d, h - 0.12, s * w), V(d, 0, s * w), 0.035), rod(V(s2, 0.04, s * w), V(d, 0.04, s * w), 0.035)); g.add(K.mesh(merge(back), M.steel));
      this.nets = [];
      const panel = (nu, nv, f, ru, rv, n) => { const geo = new T.PlaneGeometry(1, 1, nu, nv), P = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < P.count; i++) { const u = uv.getX(i), v = uv.getY(i), q = f(u, v), sag = Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * 0.07; P.setXYZ(i, q[0] + n[0] * sag, q[1] - Math.abs(n[1]) * sag, q[2] + n[2] * sag); uv.setXY(i, u * ru, v * rv); } geo.computeVertexNormals(); const m = new T.Mesh(geo, M.net); m.renderOrder = 2; m.frustumCulled = false; g.add(m); this.nets.push({ geo, base: P.array.slice(), n }); };
      panel(26, 10, (u, v) => [d, v * (h - 0.12), (u * 2 - 1) * w], w * 4, h * 2, [1, 0, 0]); panel(26, 8, (u, v) => [v * d + s2, h - v * 0.12, (u * 2 - 1) * w], w * 4, d * 2, [0, 1, 0]);
      for (const s of [-1, 1]) panel(8, 10, (u, v) => [u * d + s2, v * (h - 0.12 * u), s * w], d * 2, h * 2, [0, 0, s]);
      this.hit = 0; this.t = 0; this.at = V(d, 1, 0); this.scale = 1;
    }
    /** Top ağa değdi: ağ esner ve salınır. */
    bulge(y, z, v) { this.at.set(GOAL.d, y, z * this.side / this.scale); this.hit = Math.min(1.1, 0.35 + v / 26); this.t = 0; }
    step(dt, big) {
      this.scale = K.damp(this.scale, big ? 1.55 : 1, 7, dt); this.g.scale.z = this.scale; if (this.hit <= 0) return;
      this.t += dt; const a = this.hit * Math.exp(-this.t * 2.4) * (0.55 + 0.45 * Math.cos(this.t * 13)); if (this.t > 2.6) this.hit = 0;
      for (const N of this.nets) { const P = N.geo.attributes.position, b = N.base; for (let i = 0; i < P.count; i++) { const x = b[i * 3], y = b[i * 3 + 1], z = b[i * 3 + 2], q = (x - this.at.x) ** 2 + (y - this.at.y) ** 2 + (z - this.at.z) ** 2, k = this.hit ? a * Math.exp(-q * 0.85) + 0.05 * a * Math.sin(z * 5 + y * 4 + this.t * 24) : 0; P.setXYZ(i, x + N.n[0] * k, y + N.n[1] * k, z + N.n[2] * k); } P.needsUpdate = true; }
    }
  }

  // ------------------------------------------------------------------ seyirci
  const U = () => ({ tm: { value: 0 }, ex: { value: new T.Vector2(0, 0) } });
  function crowd(spots, cols) {
    const rng = new K.Rng(4242 + spots.length), tag = (g, v) => { if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv'); g.setAttribute('pt', new T.BufferAttribute(new Float32Array(g.attributes.position.count).fill(v), 1)); return g; }, parts = [];
    const body = new T.LatheGeometry([[0.2, 0], [0.225, 0.3], [0.15, 0.47], [0.0001, 0.52]].map((p) => new T.Vector2(p[0], p[1])), 6); body.scale(0.8, 1, 1.08); parts.push(tag(body, 0));
    const head = new T.SphereGeometry(0.165, 7, 5); head.translate(0, 0.66, 0); parts.push(tag(head, 1));
    for (const s of [-1, 1]) { const a = new T.CylinderGeometry(0.05, 0.055, 0.36, 3, 1, true); a.translate(0, 0.21, 0); a.rotateX(s * 0.22); a.translate(0, 0.46, s * 0.18); parts.push(tag(a, 2)); }
    const geo = T.mergeGeometries(parts), n = spots.length, pr = new Float32Array(n * 4), sk = new Float32Array(n * 3), u = U(), mat = new T.MeshStandardMaterial({ roughness: 0.9 });
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float pt;attribute vec4 pr;attribute vec3 sk;uniform float tm;uniform vec2 ex;')
        .replace('#include <begin_vertex>', `vec3 transformed=position;float e=clamp(mix(ex.x,ex.y,pr.y)*(.55+pr.z*.7),0.,1.);float w=tm*(5.+pr.z*3.)+pr.x*6.283;
if(pt>1.5&&pt<2.5){float a=smoothstep(.1+pr.w*.45,.3+pr.w*.45,e);transformed.y=mix(.46-(transformed.y-.46)*.75,transformed.y,a);transformed.x+=(1.-a)*.08+sin(w)*.05*a;}
transformed.y+=abs(sin(w*.62))*.32*e+sin(tm*1.3+pr.x*20.)*.012;transformed.x+=sin(tm*.9+pr.x*31.)*.02*transformed.y;transformed.z+=sin(tm*(1.1+pr.z)+pr.x*17.)*.035*transformed.y;`)
        .replace('#include <color_vertex>', '#include <color_vertex>\nif(pt>.5&&pt<1.5)vColor.rgb=sk;if(pt>1.5&&pt<2.5)vColor.rgb=mix(vColor.rgb,sk,step(.5,pr.x));');
    };
    const im = new T.InstancedMesh(geo, mat, n), m4 = new T.Matrix4(), q = new T.Quaternion(), up = V(0, 1, 0), sc = V(1, 1, 1), c = new T.Color(), skins = ['#e2ae8a', '#c68a62', '#8f5a3a', '#5e3c28'], neutral = ['#f5f1e8', '#1b2540', '#f5f1e8', '#3a4a70', '#1b2540', '#f2c879', '#f5f1e8', '#3a4a70'];
    spots.forEach((p, i) => {
      q.setFromAxisAngle(up, -p.f + rng.range(-0.18, 0.18)); const s = rng.range(0.94, 1.14); m4.compose(V(p.x, p.y, p.z), q, sc.set(s, s * rng.range(0.95, 1.08), s)); im.setMatrixAt(i, m4);
      c.set(rng.next() < 0.66 ? cols[p.t][rng.int(cols[p.t].length)] : neutral[rng.int(8)]).multiplyScalar(rng.range(0.86, 1)); im.setColorAt(i, c); pr.set([rng.next(), p.t, rng.next(), rng.next()], i * 4); c.set(skins[rng.int(4)]); sk.set([c.r, c.g, c.b], i * 3);
    });
    geo.setAttribute('pr', new T.InstancedBufferAttribute(pr, 4)); geo.setAttribute('sk', new T.InstancedBufferAttribute(sk, 3)); im.frustumCulled = false; im.userData.U = u; return im;
  }
  function flags(spots, colors) {
    const geo = new T.PlaneGeometry(1.5, 0.95, 10, 4); geo.translate(0.75, 0, 0); const n = spots.length, ph = new Float32Array(n), u = U(), mat = new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: 0.75 });
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float ph;uniform float tm;varying float wv;varying vec2 fu;').replace('#include <begin_vertex>', 'vec3 transformed=position;fu=uv;float w=sin(position.x*4.2-tm*5.5+ph*9.);wv=w*position.x;transformed.z+=w*.16*position.x;transformed.y+=sin(position.x*2.5-tm*4.+ph*5.)*.07*position.x;float sw=sin(tm*1.7+ph*6.)*.5+.25;transformed.xy=mat2(cos(sw),sin(sw),-sin(sw),cos(sw))*transformed.xy;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float wv;varying vec2 fu;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=1.+wv*.3;');
    };
    const im = new T.InstancedMesh(geo, mat, n), m = new T.Matrix4(), q = new T.Quaternion(), up = V(0, 1, 0), one = V(1, 1, 1), c = new T.Color(); spots.forEach((p, i) => { q.setFromAxisAngle(up, -p.f + Math.PI / 2 + (i % 3 - 1) * 0.3); m.compose(V(p.x, p.y + 1.35, p.z), q, one); im.setMatrixAt(i, m); im.setColorAt(i, c.set(colors[p.t])); ph[i] = (i * 0.618) % 1; });
    geo.setAttribute('ph', new T.InstancedBufferAttribute(ph, 1)); im.frustumCulled = false; im.userData.U = u; return im;
  }

  // ------------------------------------------------------------------ şehir: alacakaranlıkta ışıklı bloklar
  function city() {
    const rng = new K.Rng(77), n = 190, geo = new T.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
    const mat = new T.ShaderMaterial({
      vertexShader: 'varying vec3 p;varying vec3 nn;flat varying float id;varying float ds;varying float hy;void main(){vec4 w=instanceMatrix*vec4(position,1.);p=vec3(position.x*length(instanceMatrix[0].xyz),w.y,position.z*length(instanceMatrix[2].xyz));hy=position.y;nn=normal;id=instanceMatrix[3].x*.37+instanceMatrix[3].z*.91;ds=length(w.xz);gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: `varying vec3 p;varying vec3 nn;flat varying float id;varying float ds;varying float hy;float h(vec2 a){return fract(sin(dot(a,vec2(127.1,311.7)))*43758.5);}
void main(){vec2 q=abs(nn.x)>.5?p.zy:p.xy;vec2 s=vec2(4.2,5.);vec2 c=floor(q/s),f=fract(q/s);float wn=step(.2,f.x)*step(f.x,.8)*step(.28,f.y)*step(f.y,.78)*(1.-step(.5,abs(nn.y)));float r=h(c+id);vec3 base=mix(vec3(.05,.055,.1),vec3(.12,.1,.15),hy)*(.75+.35*abs(nn.x));
vec3 lit=mix(vec3(1.,.62,.28),vec3(.75,.88,1.),step(.72,fract(r*7.3)));vec3 o=base+lit*wn*step(.8,r)*(.3+.4*fract(r*13.7))*.8*smoothstep(260.,130.,ds);float fg=smoothstep(60.,310.,ds);o=mix(o,vec3(.56,.34,.32),fg*.8);gl_FragColor=vec4(o,1.);}` });
    const im = new T.InstancedMesh(geo, mat, n), m = new T.Matrix4(), q = new T.Quaternion(), up = V(0, 1, 0);
    for (let i = 0; i < n; i++) { const a = i / n * 6.283 + rng.range(-0.02, 0.02), d = 100 + rng.next() * 190, h = (10 + Math.pow(rng.next(), 2.2) * 56) * (0.7 + d / 300); q.setFromAxisAngle(up, rng.range(0, 1.5)); m.compose(V(Math.cos(a) * d, -1, Math.sin(a) * d), q, V(rng.range(9, 24), h, rng.range(9, 20))); im.setMatrixAt(i, m); }
    im.frustumCulled = false; return im;
  }

  // ------------------------------------------------------------------ hepsi
  class Arena {
    constructor(stage, sim, kits, low) {
      const { L, W } = sim.P, s = stage.scene, M = this.M = {}; Object.assign(this, { L, W, kits, stage, t: 0, ex: [0.06, 0.06], people: [], pulse: 0 });
      M.post = new T.MeshPhysicalMaterial({ color: '#f7f8fa', roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.15 }); M.steel = K.pbr('metal', '#a7b0be', { repeat: [2, 2] }); M.dark = K.pbr('paint', '#1b2540', { world: 0.5 });
      M.net = new T.MeshStandardMaterial({ map: netTex(), transparent: true, depthWrite: false, side: T.DoubleSide, roughness: 0.9, opacity: 0.8, emissive: '#ffffff', emissiveIntensity: 0.12 });
      M.concrete = K.pbr('concrete', '#c9c4ba', { world: 0.28, bump: 0.5 }); M.floor = K.pbr('concrete', '#565d70', { world: 0.22, bump: 0.5 }); M.roof = K.pbr('paint', '#dfe4ec', { world: 0.4 });
      const add = (g, m, c = true, r = true, par = s) => { const x = K.mesh(g, m, 0, 0, 0, c, r); par.add(x); return x; }; this.add = add;
      this.pitch(add); this.cage(add);
      this.goals = [new Goal(-1, L, M), new Goal(1, L, M)]; this.goals.forEach((g) => s.add(g.g));
      this.stands(add, low); this.towers(add); s.add(city()); this.board(add); this.props(add);
    }
    pitch(add) {
      const { L, W, M } = this, c = CORNER, fl = new T.PlaneGeometry(320, 320); fl.rotateX(-Math.PI / 2); fl.translate(0, -0.05, 0); add(fl, M.floor, false);
      const sh = new T.Shape(); sh.moveTo(-L + c, -W); sh.lineTo(L - c, -W); sh.absarc(L - c, -W + c, c, -Math.PI / 2, 0); sh.lineTo(L, W - c); sh.absarc(L - c, W - c, c, 0, Math.PI / 2); sh.lineTo(-L + c, W); sh.absarc(-L + c, W - c, c, Math.PI / 2, Math.PI); sh.lineTo(-L, -W + c); sh.absarc(-L + c, -W + c, c, Math.PI, Math.PI * 1.5);
      const g = new T.ShapeGeometry(sh, 16), P = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < P.count; i++) uv.setXY(i, (P.getX(i) + L) / (2 * L), (P.getY(i) + W) / (2 * W)); g.rotateX(-Math.PI / 2);
      const src = K.pbr('grass', '#ffffff'), nm = src.normalMap.clone(), rp = new T.Vector2(L / 1.1, W / 1.1); nm.repeat.copy(rp); M.turf = new T.MeshStandardMaterial({ map: pitchTex(L, W), normalMap: nm, normalScale: new T.Vector2(0.8, 0.8), roughness: 0.9, envMapIntensity: 0.6 }); const dt = src.map;
      // Yakından bakınca çim telleri, uzaktan bakınca biçme izleri.
      M.turf.onBeforeCompile = (q) => { q.uniforms.dt = { value: dt }; q.uniforms.rp = { value: rp }; q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D dt;uniform vec2 rp;').replace('#include <map_fragment>', '#include <map_fragment>\nfloat d1=texture2D(dt,vMapUv*rp).r,d2=texture2D(dt,vMapUv.yx*rp.yx*.31+.37).r;diffuseColor.rgb*=(.35+d1*.95)*(.7+d2*.45);'); };
      add(g, M.turf, false); for (const k of [-1, 1]) { const e = new T.PlaneGeometry(GOAL.d + 0.1, GOAL.w * 3.2); e.rotateX(-Math.PI / 2); e.translate(k * (L + GOAL.d / 2), -0.01, 0); add(e, K.pbr('grass', '#5a8a36', { repeat: [2, 8] }), false); }
    }
    /** Reklam panoları, cam, direkler ve kale arkası ağ. */
    cage(add) {
      const { L, W, M } = this, s = this.stage.scene, wide = GOAL.w * 1.55, inn = ringPath(L, W, 0, 14, 0.2), out = shift(inn, 0.16), us = Math.max(1, Math.round(inn.len / 25.6)) / inn.len, mid = (a, b) => Math.abs((a.z + b.z) / 2), end = (a) => Math.abs(Math.abs(a.x) - L) < 0.7 && Math.abs(a.nx) > 0.99;
      const led = this.led = new T.MeshStandardMaterial({ color: '#05070c', emissive: '#ffffff', emissiveMap: ledTex(), emissiveIntensity: 0.95, roughness: 0.35 });
      const wall = (keep, par) => { add(ribbon(inn, 0.16, 1.0, us, keep), led, false, false, par); add(ribbon(inn, 0, 0.16, 0.5, keep), M.dark, false, true, par); add(ribbon(out, 0, 1.06, 0.5, keep, true), M.dark, true, true, par); add(merge([flatRibbon(inn, out, 1.06, keep), ribbon(inn, 1.0, 1.06, 1, keep)]), M.steel, false, true, par); };
      const main = new T.Group(), shut = this.shut = new T.Group(); s.add(main, shut); wall((a, b) => !(end(a) && mid(a, b) < wide), main); wall((a, b) => end(a) && mid(a, b) < wide && mid(a, b) > GOAL.w + 0.05, shut);
      const HG = 3.3, gl = ringPath(L, W, 0.08, 12, 0.6), glass = new T.MeshStandardMaterial({ color: '#bfe0ff', transparent: true, opacity: 0.07, roughness: 0.04, metalness: 0.1, envMapIntensity: 2, depthWrite: false, side: T.DoubleSide });
      add(ribbon(gl, 1.06, HG, 0.2, (a, b) => !(end(a) && mid(a, b) < wide)), glass, false, false).renderOrder = 3; add(ribbon(gl, GOAL.h + 0.14, HG, 0.2, (a, b) => end(a) && mid(a, b) < wide + 0.3), glass, false, false).renderOrder = 3;
      const posts = []; let next = 0; for (const p of gl) { if (p.s < next) continue; next = p.s + 3.05; if (end(p) && Math.abs(p.z) < wide + 0.2) continue; const g = K.rbox(0.09, HG - 0.95, 0.07, 0.02, 1); g.rotateY(-Math.atan2(p.nz, p.nx)); g.translate(p.x + p.nx * 0.05, (HG + 0.95) / 2, p.z + p.nz * 0.05); posts.push(g); }
      for (const k of [-1, 1]) for (const z of [-wide, wide]) posts.push(box(0.12, HG, 0.12, k * (L + 0.12), HG / 2, z, 0.03));
      // Uzun kenarların direkleri ayrı durur: yayın kamerası önündekini gizler.
      this.fence = {}; for (const k of [-1, 1]) { const q = gl.slice(0, -1).filter((p) => p.z * k > 0).sort((a, b) => a.x - b.x || (a.z - b.z) * k), lo = q.filter((p) => p.x < 0).sort((a, b) => (a.z - b.z) * k || a.x - b.x), hi = q.filter((p) => p.x >= 0).sort((a, b) => (b.z - a.z) * k || a.x - b.x), rail = new T.CatmullRomCurve3(lo.concat(hi).map((p) => V(p.x, HG, p.z)), false, 'catmullrom', 0.1), gr = [new T.TubeGeometry(rail, 130, 0.045, 6, false)]; for (let i = posts.length - 1; i >= 0; i--) { posts[i].computeBoundingBox(); const b = posts[i].boundingBox; if ((b.min.z + b.max.z) / 2 * k > 0) gr.push(posts.splice(i, 1)[0]); } this.fence[k] = add(merge(gr), M.steel); }
      const HN = 7.2; for (const k of [-1, 1]) for (const e of [-1, 1]) posts.push(rod(V(k * (L - CORNER), 0, e * (W + 0.2)), V(k * (L - CORNER), HN + 0.2, e * (W + 0.2)), 0.07), rod(V(k * (L + 0.2), 0, e * (W - CORNER)), V(k * (L + 0.2), HN + 0.2, e * (W - CORNER)), 0.07)); add(merge(posts), M.steel);
      const hn = M.net.clone(); hn.map = M.net.map.clone(); hn.opacity = 0.16; const ng = ribbon(gl, HG, HN, 1.6, (a) => a.side !== 'N' && a.side !== 'S'), nu = ng.attributes.uv; for (let i = 0; i < nu.count; i++) nu.setY(i, nu.getY(i) * (HN - HG) * 1.6); add(ng, hn, false, false).renderOrder = 4;
    }
    stands(add, low) {
      const { L, W, M, kits } = this, s = this.stage.scene, rows = 9, o0 = 2.7, dp = 0.84, h0 = 0.95, rs = 0.42, spots = [], seats = [], rng = new K.Rng(99), base = ringPath(L, W, o0, 16, 1.4), at = (r) => shift(base, r * dp), tier = [];
      for (let r = 0; r < rows; r++) { const a = at(r), b = at(r + 1), y = h0 + r * rs; tier.push(ribbon(a, r ? y - rs : 0, y, 1), flatRibbon(a, b, y)); }
      const top = at(rows), yT = h0 + (rows - 1) * rs, tb = shift(top, 0.3); tier.push(ribbon(top, yT, yT + 1.5, 1), flatRibbon(top, tb, yT + 1.5), ribbon(tb, 0, yT + 1.5, 1, null, true)); add(merge(tier), M.concrete, false);
      const step = low ? 1.05 : 0.62;
      for (let r = 0; r < rows; r++) {
        const p = ringPath(L, W, o0 + r * dp + 0.42, 26, 0.3), y = h0 + r * rs, aisle = p.len / 22; let nx = 0.2;
        for (let i = 0; i < p.length - 1; i++) { const a = p[i], b = p[i + 1]; while (nx < b.s) { const k = (nx - a.s) / (b.s - a.s), x = K.lerp(a.x, b.x, k), fr = (nx / aisle) % 1; if (fr > 0.05 && fr < 0.95) (rng.next() < 0.86 ? spots : seats).push({ x, y, z: K.lerp(a.z, b.z, k), f: Math.atan2(-(a.nz + b.nz), -(a.nx + b.nx)), t: x < 0 ? 0 : 1 }); nx += step * (0.95 + rng.next() * 0.1); } }
      }
      // Uzun kenarlarda ikinci kat ve konsol çatı. Yayın kamerasının önünde kalan taraf gizlenir.
      this.upper = {}; const X = L + 3.5, u0 = o0 + rows * dp - 0.6, ur = 8, ud = 0.8, uh = 6.3, uy = 0.54, back = u0 + ur * ud, yb = uh + ur * uy, yr = yb + 3.1, zi = u0 - 2.6, zo = back + 1.2;
      for (const e of [-1, 1]) {
        const grp = this.upper[e] = new T.Group(); s.add(grp); const zz = (o) => e * (W + o), put = (g, m, r = true) => add(g, m, false, r, grp), B = [];
        for (let r = 0; r < ur; r++) B.push(box(2 * X, 0.5 + uy, ud + 0.06, 0, uh + r * uy - (0.5 + uy) / 2, zz(u0 + r * ud + ud / 2), 0.03)); B.push(box(2 * X, yb + 2.2, 0.24, 0, (yb + 2.2) / 2, zz(back + 0.2), 0.04));
        for (const k of [-1, 1]) for (let r = 0; r < ur; r++) B.push(box(0.28, 1.9 + uy, ud + 0.04, k * X, uh + r * uy + 0.1, zz(u0 + r * ud + ud / 2), 0.03)); put(merge(B), M.concrete);
        put(box(2 * X, 0.95, 0.16, 0, uh + 0.32, zz(u0 - 0.12), 0.05), M.dark); const rb = new T.PlaneGeometry(2 * X - 0.6, 0.62); if (e > 0) rb.rotateY(Math.PI); rb.translate(0, uh + 0.34, zz(u0 - 0.21)); const ru = rb.attributes.uv; for (let i = 0; i < ru.count; i++) ru.setX(i, ru.getX(i) * 2); put(rb, this.led, false);
        put(merge([rod(V(-X, uh + 1.25, zz(u0 - 0.1)), V(X, uh + 1.25, zz(u0 - 0.1)), 0.035)].concat(Array.from({ length: 15 }, (_, i) => rod(V(-X + i * X / 7, uh + 0.7, zz(u0 - 0.1)), V(-X + i * X / 7, uh + 1.25, zz(u0 - 0.1)), 0.025, 6)))), M.steel);
        const list = []; for (let r = 0; r < ur; r++) for (let x = -X + 0.7; x < X - 0.6; x += step * 1.03) if (((x + X) / 6.4) % 1 >= 0.09 && rng.next() < 0.82) list.push({ x: x + rng.range(-0.05, 0.05), y: uh + r * uy, z: zz(u0 + r * ud + 0.42), f: -e * Math.PI / 2, t: x < 0 ? 0 : 1 });
        const im = crowd(list, kits.crowd); grp.add(im); this.people.push(im);
        // Çatı: eğimli kabuk, kafes kirişler, ışık dizisi
        const len = Math.hypot(zo - zi, 1.5), slab = K.rbox(2 * X + 3, 0.24, len, 0.08, 1); slab.rotateX(e * Math.atan2(1.5, zo - zi)); slab.translate(0, yr + 0.75, zz((zi + zo) / 2)); put(slab, M.roof); const tr = [];
        for (let i = 0; i < 9; i++) { const x = -X + i * 2 * X / 8, a = V(x, yr + 1.25, zz(zi + 0.3)), b = V(x, yr - 0.3, zz(zo - 0.3)), a2 = V(x, yr + 0.55, zz(zi + 0.6)), b2 = V(x, yr - 1.9, zz(zo - 0.3)); tr.push(rod(a, b, 0.07), rod(a2, b2, 0.07), rod(V(x, 0, zz(zo - 0.3)), V(x, yr, zz(zo - 0.3)), 0.16, 10)); for (let j = 0; j < 6; j++) { const c = a2.clone().lerp(b2, (j + 0.5) / 6); tr.push(rod(a.clone().lerp(b, j / 6), c, 0.035, 5), rod(c, a.clone().lerp(b, (j + 1) / 6), 0.035, 5)); } }
        tr.push(rod(V(-X, yr + 0.6, zz(zi + 0.6)), V(X, yr + 0.6, zz(zi + 0.6)), 0.06), rod(V(-X, yr - 0.6, zz((zi + zo) / 2)), V(X, yr - 0.6, zz((zi + zo) / 2)), 0.06)); put(merge(tr), M.steel); put(box(2 * X + 3, 0.5, 0.2, 0, yr + 1.45, zz(zi), 0.08), M.dark);
        const lp = []; for (let i = 0; i < 18; i++) lp.push(box(1.15, 0.12, 0.34, -X + 1 + i * (2 * X - 2) / 17, yr + 1.05, zz(zi + 0.32), 0.05)); put(merge(lp), new T.MeshStandardMaterial({ color: '#111', emissive: '#fff1dc', emissiveIntensity: 4 }), false);
        put(box(2 * X + 2.6, 0.06, 0.04, 0, yr + 1.45, zz(zi - 0.11), 0.01), new T.MeshStandardMaterial({ color: '#000', emissive: kits[e < 0 ? 0 : 1].css, emissiveIntensity: 2.2 }), false);
      }
      const im = crowd(spots, kits.crowd); s.add(im); this.people.push(im);
      const sg = merge([box(0.4, 0.06, 0.44, 0.04, 0.34, 0, 0.03), box(0.06, 0.42, 0.44, -0.18, 0.52, 0, 0.03), box(0.08, 0.3, 0.1, 0, 0.16, 0, 0.02)]), se = new T.InstancedMesh(sg, K.pbr('plastic', '#ffffff'), seats.length), m4 = new T.Matrix4(), q = new T.Quaternion(), up = V(0, 1, 0), one = V(1, 1, 1), c = new T.Color();
      seats.forEach((p, i) => { q.setFromAxisAngle(up, -p.f); m4.compose(V(p.x, p.y, p.z), q, one); se.setMatrixAt(i, m4); se.setColorAt(i, c.set(p.t ? kits[1].shirt : kits[0].shirt).multiplyScalar(0.6)); }); se.frustumCulled = false; s.add(se);
      const fl = []; for (const p of spots) if (fl.length < 18 && p.y > 1.6 && p.z < W + 3 && rng.next() < 0.014) fl.push(p); this.flags = flags(fl, [kits[0].css, kits[1].css]); s.add(this.flags);
    }
    towers(add) {
      const { L, W, M } = this, s = this.stage.scene, st = [], hd = [], lp = [], H = 21;
      for (const a of [-1, 1]) for (const b of [-1, 1]) {
        const x = a * (L + 12.5), z = b * (W + 11), legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]], P = (k, y) => { const w = K.lerp(0.9, 0.35, y / H); return V(x + legs[k][0] * w, y, z + legs[k][1] * w); };
        for (let k = 0; k < 4; k++) { st.push(rod(P(k, 0), P(k, H), 0.08, 6)); for (let y = 0; y < H; y += 2.1) st.push(rod(P(k, y), P((k + 1) % 4, Math.min(H, y + 2.1)), 0.035, 4), rod(P(k, y), P((k + 1) % 4, y), 0.035, 4)); }
        const dir = V(-x, -H + 2, -z).normalize(), eu = new T.Euler(Math.asin(-dir.y), Math.atan2(dir.x, dir.z), 0, 'YXZ'), q = new T.Quaternion().setFromEuler(eu), pl = (g) => { g.applyQuaternion(q); g.translate(x, H + 1.2, z); return g; };
        hd.push(pl(box(5.4, 3.3, 0.28, 0, 0, -0.2, 0.1))); for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) { const c = new T.CylinderGeometry(0.4, 0.4, 0.12, 18); c.rotateX(Math.PI / 2); c.translate((i - 2) * 1.02, (j - 1) * 1.02, 0.02); lp.push(pl(c)); const rim = new T.TorusGeometry(0.43, 0.05, 6, 18); rim.translate((i - 2) * 1.02, (j - 1) * 1.02, 0.06); hd.push(pl(rim)); }
        const gl = K.glow('#ffe9cc', 15, 0.5); gl.position.set(x, H + 1.2, z).addScaledVector(dir, 0.7); s.add(gl);
        const cg = new T.CylinderGeometry(2.2, 10, 30, 28, 1, true); cg.translate(0, -15, 0); cg.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, -1, 0), dir));
        const bm = new T.Mesh(cg, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, vertexShader: 'varying vec2 u;varying float f;void main(){u=uv;vec4 m=modelViewMatrix*vec4(position,1.);f=abs(dot(normalize(normalMatrix*normal),normalize(m.xyz)));gl_Position=projectionMatrix*m;}', fragmentShader: 'varying vec2 u;varying float f;void main(){gl_FragColor=vec4(vec3(1.,.9,.76)*pow(clamp(u.y,0.,1.),2.2)*clamp(f*f,0.,1.)*.06,1.);}' })); bm.position.set(x, H + 1.2, z); bm.renderOrder = 5; s.add(bm);
      }
      add(merge(st), M.steel, false); add(merge(hd), M.dark, false); add(merge(lp), new T.MeshStandardMaterial({ color: '#222', emissive: '#fff4e2', emissiveIntensity: 7 }), false, false);
    }
    /** Kale arkalarındaki dev skor ekranı. */
    board(add) {
      const { L, M } = this, w = 12, h = 5.4, y = 9.4, fr = [], cv = document.createElement('canvas'); cv.width = 1024; cv.height = 460; const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8; this.scr = { g: cv.getContext('2d'), tex, key: '' };
      const m = new T.MeshStandardMaterial({ color: '#030509', emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 1, roughness: 0.3 });
      for (const k of [-1, 1]) { const x = k * (L + 12.6); fr.push(box(0.6, h + 0.6, w + 0.6, x + k * 0.34, y, 0, 0.16)); for (const z of [-4.6, 4.6]) fr.push(rod(V(x + k * 0.7, 0, z), V(x + k * 0.7, y, z), 0.28, 14)); const g = new T.PlaneGeometry(w, h); g.rotateY(-k * Math.PI / 2); g.translate(x, y, 0); add(g, m, false, false); } add(merge(fr), M.dark, false);
    }
    screen(sim) {
      const S = this.scr, tm = sim.cfg.mode === 'first3' ? '' : K.fmtTime(sim.ot ? Math.floor(sim.time) : sim.time), key = sim.score.join() + tm; if (key === S.key) return; S.key = key; const g = S.g, w = 1024, h = 460;
      g.fillStyle = '#0b0b0d'; g.fillRect(0, 0, w, h); for (const t of [0, 1]) { g.fillStyle = this.kits[t].css; g.fillRect(t ? w - 26 : 0, 0, 26, h); }
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.font = '700 240px ' + FONT; g.fillText(sim.score[0], w * 0.24, h * 0.56); g.fillText(sim.score[1], w * 0.76, h * 0.56); g.font = '700 86px ' + FONT; g.fillStyle = tm && !sim.ot && sim.time < 10 ? '#ff6b6b' : '#ffffff'; g.fillText(tm, w / 2, h * 0.52); g.font = '600 40px ' + FONT; g.fillStyle = 'rgba(255,255,255,.75)'; g.fillText('Gol Arenası', w / 2, h * 0.2); g.fillText('CaYaDev', w / 2, h * 0.84);
      S.tex.needsUpdate = true;
    }
    /** Yedek kulübeleri. */
    props(add) {
      const { L, W, M } = this, d = [], sh = [], be = [];
      for (const e of [-1, 1]) {
        for (const x of [-7.5, 7.5]) { const z = e * (W + 1.55); be.push(box(5.2, 0.12, 0.5, x, 0.48, z, 0.05), box(5.2, 0.5, 0.1, x, 0.82, z + e * 0.27, 0.05)); d.push(box(5.6, 0.1, 0.2, x, 0.05, z, 0.02)); for (const k of [-2.6, 2.6]) d.push(rod(V(x + k, 0, z + e * 0.4), V(x + k, 2, z + e * 0.4), 0.05), rod(V(x + k, 2, z + e * 0.4), V(x + k, 2.15, z - e * 0.5), 0.05)); sh.push(box(5.4, 0.04, 1.1, x, 2.1, z, 0.02), box(5.4, 1.9, 0.04, x, 1.1, z + e * 0.44, 0.02)); }
      }
      add(merge(d), M.dark); add(merge(be), K.pbr('plastic', '#c81e1e', { world: 0.6 })); add(merge(sh), new T.MeshStandardMaterial({ color: '#a9cdf0', transparent: true, opacity: 0.2, roughness: 0.08, depthWrite: false }), false, false).renderOrder = 3;
    }
    cheer(t, v) { this.ex[t] = Math.max(this.ex[t], v); }
    step(dt, sim) {
      this.t += dt; const u = this.ex; for (let i = 0; i < 2; i++) u[i] = K.damp(u[i], 0.05, 0.45, dt); for (const im of this.people.concat(this.flags)) { im.userData.U.tm.value = this.t; im.userData.U.ex.value.set(u[0], u[1]); }
      this.led.emissiveMap.offset.x = (this.t * 0.006) % 1; this.pulse = Math.max(0, this.pulse - dt * 0.5); this.led.emissiveIntensity = 0.95 + (this.pulse > 0 ? 0.9 * Math.abs(Math.sin(this.t * 7)) * this.pulse : 0);
      this.goals[0].step(dt, sim.bigGoal[0] > 0); this.goals[1].step(dt, sim.bigGoal[1] > 0); this.shut.visible = this.goals[0].scale < 1.03 && this.goals[1].scale < 1.03; this.screen(sim);
    }
  }
  GOL.Arena = Arena;
})();
