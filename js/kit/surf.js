/* Yordamsal malzemeler ve doğa parçaları: her yüzeyin rengi, pürüzü ve kabartması koddan üretilir. */
(function (root) {
  'use strict';
  const K = root.K, T = root.THREE;
  // ------------------------------------------------------------------ döşenebilir gürültü
  function lattice(n, seed) { const r = new K.Rng(seed), a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = r.next(); return a; }
  function noise(size, cells, seed) { const L = lattice(cells, seed), o = new Float32Array(size * size), f = cells / size; for (let y = 0; y < size; y++) { const v = y * f, j = v | 0, b = v - j, sb = b * b * (3 - 2 * b), j1 = (j + 1) % cells; for (let x = 0; x < size; x++) { const u = x * f, i = u | 0, a = u - i, sa = a * a * (3 - 2 * a), i1 = (i + 1) % cells; o[y * size + x] = (L[j * cells + i] * (1 - sa) + L[j * cells + i1] * sa) * (1 - sb) + (L[j1 * cells + i] * (1 - sa) + L[j1 * cells + i1] * sa) * sb; } } return o; }
  function fbm(size, cells, oct, seed) { const o = new Float32Array(size * size); let a = 0.5, s = 0; for (let k = 0; k < oct && cells <= size / 2; k++, cells *= 2, a *= 0.5) { const n = noise(size, cells, seed + k * 17); for (let i = 0; i < o.length; i++) o[i] += n[i] * a; s += a; } for (let i = 0; i < o.length; i++) o[i] /= s; return o; }
  const N = 256;
  function tex(fill, srgb) { const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), d = g.createImageData(N, N); for (let i = 0; i < N * N; i++) { const p = fill(i); d.data[i * 4] = p[0]; d.data[i * 4 + 1] = p[1]; d.data[i * 4 + 2] = p[2]; d.data[i * 4 + 3] = 255; } g.putImageData(d, 0, 0); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = T.SRGBColorSpace; return t; }
  const normalOf = (h, k) => tex((i) => { const x = i % N, y = (i / N) | 0, dx = (h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N]) * k, dy = (h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]) * k, l = 1 / Math.hypot(dx, dy, 1); return [(-dx * l * 0.5 + 0.5) * 255, (dy * l * 0.5 + 0.5) * 255, (l * 0.5 + 0.5) * 255]; });
  /** h: kabartma, v: renk çarpanı (0-1.1), r: pürüz (0-1) */
  const KINDS = {
    concrete: () => { const a = fbm(N, 4, 6, 3), b = noise(N, 128, 9); return { h: a.map((x, i) => x * 0.6 + b[i] * 0.4), v: a.map((x, i) => 0.78 + x * 0.22 + b[i] * 0.05), r: a.map((x) => 0.62 + x * 0.3), k: 1.1, metal: 0 }; },
    metal: () => { const L = lattice(256, 5), a = fbm(N, 4, 4, 8); const s = new Float32Array(N * N).map((_, i) => L[((i / N) | 0) * 256 + ((i % N) >> 5)]); return { h: s, v: s.map((x, i) => 0.9 + x * 0.06 + a[i] * 0.06), r: s.map((x, i) => 0.24 + x * 0.14 + a[i] * 0.16), k: 0.6, metal: 1 }; },
    paint: () => { const a = fbm(N, 8, 4, 12), b = noise(N, 64, 4); return { h: b, v: a.map((x) => 0.93 + x * 0.09), r: a.map((x) => 0.34 + x * 0.2), k: 0.5, metal: 0 }; },
    plastic: () => { const b = noise(N, 128, 21), a = fbm(N, 4, 3, 2); return { h: b, v: a.map((x) => 0.95 + x * 0.06), r: a.map((x) => 0.42 + x * 0.14), k: 0.7, metal: 0 }; },
    fabric: () => { const h = new Float32Array(N * N).map((_, i) => { const x = i % N, y = (i / N) | 0; return 0.5 + 0.25 * Math.sin(x * Math.PI / 2) * Math.sin(y * Math.PI / 4) + 0.2 * Math.sin((x + y) * Math.PI / 4); }); return { h, v: h.map((x) => 0.88 + x * 0.14), r: h.map(() => 0.85), k: 1.1, metal: 0 }; },
    grass: () => { const r = new K.Rng(77), h = new Float32Array(N * N).fill(0.2); for (let k = 0; k < 9000; k++) { let x = r.next() * N, y = r.next() * N; const a = r.range(-0.6, 0.6) - 1.57, l = 5 + r.next() * 9, v = 0.4 + r.next() * 0.6; for (let s = 0; s < l; s++) { const i = ((y | 0) + N) % N * N + ((x | 0) + N) % N; h[i] = Math.max(h[i], v * (0.45 + s / l * 0.55)); x += Math.cos(a); y += Math.sin(a); if (x < 0) x += N; if (y < 0) y += N; if (x >= N) x -= N; if (y >= N) y -= N; } } const a = fbm(N, 4, 4, 31); return { h, v: h.map((x, i) => 0.52 + x * 0.42 + a[i] * 0.16), r: h.map((x) => 0.95 - x * 0.2), k: 2.2, metal: 0 }; },
    rock: () => { const a = fbm(N, 4, 7, 41), b = fbm(N, 8, 5, 52); const h = a.map((x, i) => Math.abs(x - 0.5) * 1.6 + b[i] * 0.4); return { h, v: h.map((x, i) => 0.6 + x * 0.45 + b[i] * 0.12), r: h.map(() => 0.93), k: 7, metal: 0 }; },
    wood: () => { const a = fbm(N, 4, 5, 61); const h = new Float32Array(N * N).map((_, i) => { const y = (i / N) | 0; return 0.5 + 0.5 * Math.sin((y / N * 14 + a[((y >> 1) * N + (i % N >> 3)) % (N * N)] * 2.2) * 6.283); }); return { h, v: h.map((x, i) => 0.72 + x * 0.2 + a[i] * 0.12), r: h.map((x) => 0.6 + x * 0.2), k: 1.2, metal: 0 }; },
    ice: () => { const a = fbm(N, 4, 6, 71); return { h: a, v: a.map((x) => 0.86 + x * 0.18), r: a.map((x) => 0.04 + x * 0.2), k: 1.6, metal: 0 }; },
    snow: () => { const a = fbm(N, 8, 5, 81), b = noise(N, 128, 6); return { h: a.map((x, i) => x + b[i] * 0.15), v: a.map((x) => 0.92 + x * 0.1), r: a.map(() => 0.85), k: 2, metal: 0 }; },
    sand: () => { const a = fbm(N, 4, 4, 91), b = noise(N, 128, 7); const h = new Float32Array(N * N).map((_, i) => 0.5 + 0.3 * Math.sin((((i / N) | 0) / N * 10 + a[i] * 1.4) * 6.283) + b[i] * 0.25); return { h, v: h.map((x) => 0.88 + x * 0.14), r: h.map(() => 0.95), k: 2.2, metal: 0 }; },
  };
  const cache = {};
  function maps(kind) { if (!cache[kind]) { const m = KINDS[kind](); cache[kind] = { metal: m.metal, map: tex((i) => { const v = Math.min(255, m.v[i] * 255); return [v, v, v]; }, true), normalMap: normalOf(m.h, m.k), roughnessMap: tex((i) => { const v = K.clamp(m.r[i], 0, 1) * 255; return [v, v, v]; }) }; } return cache[kind]; }
  /**
   * Dokulu malzeme. kind: concrete metal paint plastic fabric grass rock wood ice snow sand.
   * o: repeat [u,v], world: birim başına döşeme (uv yerine dünya konumu, kutularda gerilme olmaz), clearcoat, bump çarpanı, diğer malzeme alanları.
   */
  function pbr(kind, color, o = {}) {
    const { repeat, world, bump = 1, ...rest } = o, src = maps(kind); for (const k of ['clearcoat', 'transmission', 'sheen']) if (!rest[k]) { delete rest[k]; delete rest[k + 'Roughness']; }
    const M = rest.clearcoat || rest.transmission || rest.sheen ? T.MeshPhysicalMaterial : T.MeshStandardMaterial;
    const c = (t) => { if (!repeat) return t; const n = t.clone(); n.repeat.set(...repeat); return n; };
    const m = new M(Object.assign({ color, map: c(src.map), normalMap: c(src.normalMap), roughnessMap: c(src.roughnessMap), roughness: 1, metalness: src.metal, normalScale: new T.Vector2(bump, bump) }, rest));
    if (world) triplanar(m, world); return m;
  }
  /** Dünya uzayında kutu izdüşümü; örneklenmiş (instanced) parçalarda da çalışır. */
  function triplanar(m, scale) {
    m.onBeforeCompile = (s) => {
      s.uniforms.wS = { value: scale };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wP;varying vec3 wN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvec4 wq=vec4(position,1.);vec3 wn0=normal;\n#ifdef USE_INSTANCING\nwq=instanceMatrix*wq;wn0=mat3(instanceMatrix)*wn0;\n#endif\nwP=(modelMatrix*wq).xyz;wN=normalize(mat3(modelMatrix)*wn0);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 wP;varying vec3 wN;uniform float wS;vec3 wB(){vec3 b=pow(abs(wN),vec3(6.));return b/(b.x+b.y+b.z);}vec4 wT(sampler2D t){vec3 b=wB(),p=wP*wS;return texture2D(t,p.zy)*b.x+texture2D(t,p.xz)*b.y+texture2D(t,p.xy)*b.z;}')
        .replace('#include <map_fragment>', 'diffuseColor*=wT(map);').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=roughness*wT(roughnessMap).g;')
        .replace('#include <normal_fragment_maps>', 'vec3 wb=wB(),wp=wP*wS;vec3 n1=texture2D(normalMap,wp.zy).xyz*2.-1.,n2=texture2D(normalMap,wp.xz).xyz*2.-1.,n3=texture2D(normalMap,wp.xy).xyz*2.-1.;vec3 wd=vec3(0.,n1.y,n1.x)*wb.x+vec3(n2.x,0.,n2.y)*wb.y+vec3(n3.x,n3.y,0.)*wb.z;normal=normalize(normal+(viewMatrix*vec4(wd*normalScale.x,0.)).xyz);');
    };
    m.customProgramCacheKey = () => 'tri' + (m.clearcoat ? 1 : 0); return m;
  }

  // ------------------------------------------------------------------ doğa
  /** Yüzen ada: katmanlı kaya, çimenli üst. Üst yüzey y=0. */
  function island(r, o = {}) {
    const g = new T.Group(), rng = new K.Rng(o.seed || 1), H = o.depth || r * 1.3, seg = 72, rows = 18, n = noise(64, 8, (o.seed || 1) * 7), at = (a, b) => n[((b * 64) & 63) * 64 + ((a * 64) & 63)];
    const prof = (v) => (v < 0.08 ? 1 : Math.pow(1 - (v - 0.08) / 0.92, 0.75)), pos = [], idx = [], col = [], c1 = new T.Color(o.rock || '#8b7565'), c2 = new T.Color(o.rock2 || '#5d5048'), c = new T.Color();
    const edge = (a) => 1 + (at(a / 6.2832, 0.3) - 0.5) * 0.34;
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= seg; i++) { const v = j / rows, a = (i % seg) / seg * 6.2832, b = at(a / 6.2832 * 2, v * 1.7), R = r * edge(a) * prof(v) * (0.86 + b * 0.32 * Math.min(1, v * 8)) + (j === rows ? 0 : 0.02); pos.push(Math.cos(a) * R, -r * 0.09 - v * H - (v > 0.1 ? b * r * 0.16 : 0), Math.sin(a) * R); c.copy(c1).lerp(c2, K.clamp(v + Math.sin(v * 34 + b * 4) * 0.22, 0, 1)); col.push(c.r, c.g, c.b); }
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const p = j * (seg + 1) + i, q = p + seg + 1; idx.push(p, p + 1, q, p + 1, q + 1, q); }
    const rg = new T.BufferGeometry(); rg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); rg.setAttribute('color', new T.Float32BufferAttribute(col, 3)); rg.setIndex(idx); rg.computeVertexNormals();
    g.add(K.mesh(rg, pbr('rock', '#ffffff', { world: 0.16, vertexColors: true, bump: 1.5 })));
    const tp = [0, 0.05, 0], ti = [], R = 5; for (let k = 1; k <= R; k++) for (let i = 0; i < seg; i++) { const a = i / seg * 6.2832, q = [0, 0.3, 0.6, 0.84, 0.97, 1][k], e = r * edge(a) * q * (k === R ? 1.035 : 1); tp.push(Math.cos(a) * e, k === R ? -r * 0.13 - at(a / 6.2832 * 3, 0.6) * r * 0.05 : 0.05 + (at(Math.cos(a) * q * 0.5 + 0.5, Math.sin(a) * q * 0.5 + 0.5) - 0.5) * r * (o.flat ? 0 : 0.07), Math.sin(a) * e); }
    for (let i = 0; i < seg; i++) { ti.push(0, 1 + (i + 1) % seg, 1 + i); for (let k = 1; k < R; k++) { const p = 1 + (k - 1) * seg, q = p + seg, i1 = (i + 1) % seg; ti.push(p + i, p + i1, q + i, p + i1, q + i1, q + i); } }
    const tg = new T.BufferGeometry(); tg.setAttribute('position', new T.Float32BufferAttribute(tp, 3)); tg.setIndex(ti); tg.computeVertexNormals(); g.add(K.mesh(tg, pbr(o.top || 'grass', o.grass || '#6fae45', { world: 0.35 })));
    if (o.trees !== 0) { const cnt = o.trees || Math.round(r * 1.2); for (let i = 0; i < cnt; i++) { const a = rng.next() * 6.283, d = r * (0.25 + 0.55 * rng.next()), t = tree(rng, o); t.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); t.scale.setScalar((0.7 + rng.next() * 0.6) * (o.treeScale || 1)); g.add(t); } }
    return g;
  }
  let _tm = null;
  function tree(rng, o = {}) {
    const g = new T.Group(), key = (o.leaf || '#4f9440') + (o.pine ? 1 : 0); if (!_tm || _tm.key !== key) _tm = { key, leaf: pbr('grass', o.leaf || '#4f9440', { world: 0.8 }), bark: pbr('wood', '#7a5a40', { world: 0.8 }) };
    g.add(K.mesh(new T.CylinderGeometry(0.09, 0.17, 1.2, 8), _tm.bark, 0, 0.55, 0)); const L = [];
    if (o.pine) for (let i = 0; i < 4; i++) { const c = new T.ConeGeometry(0.95 - i * 0.2, 1.05, 12, 2); blob(c, rng, 0.1); c.translate(0, 1.15 + i * 0.55, 0); L.push(c); }
    else for (let i = 0; i < 6; i++) { const s = 0.42 + rng.next() * 0.36, c = new T.IcosahedronGeometry(s, 4); blob(c, rng, 0.12); c.translate((rng.next() - 0.5) * 0.95, 1.35 + rng.next() * 0.8, (rng.next() - 0.5) * 0.95); L.push(c); }
    g.add(K.mesh(T.mergeGeometries(L), _tm.leaf)); return g;
  }
  function blob(geo, rng, k) { const p = geo.attributes.position, s = rng.next() * 9; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = 1 + k * (Math.sin(x * 9 + s) + Math.sin(y * 8 + s * 2) + Math.sin(z * 9 + s * 3)) * 0.6; p.setXYZ(i, x * f, y * f, z * f); } geo.computeVertexNormals(); }
  /** Yumuşak bulut öbekleri (örneklenmiş, kameraya dönük). spots: [[x,y,z,ölçek]] */
  function clouds(spots, o = {}) {
    const rng = new K.Rng(o.seed || 5), per = o.puffs || 14, n = spots.length * per, g = new T.PlaneGeometry(1, 1), pos = new Float32Array(n * 4), sh = new Float32Array(n * 2); let k = 0;
    for (const [x, y, z, s] of spots) for (let i = 0; i < per; i++, k++) { const a = rng.next() * 6.283, d = Math.sqrt(rng.next()), h = (1 - d) * rng.next(); pos.set([x + Math.cos(a) * d * s * 1.5, y + h * s * 0.75, z + Math.sin(a) * d * s * 0.8, s * (0.75 + rng.next() * 0.7) * (1.15 - d * 0.5)], k * 4); sh.set([K.clamp(0.35 + h * 1.1, 0, 1), rng.next() * 6.283], k * 2); }
    const im = new T.InstancedMesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: cloudTex() }, lit: { value: new T.Color(o.lit || '#ffffff') }, dark: { value: new T.Color(o.shade || '#a9bfe0') }, op: { value: o.opacity || 0.5 }, tm: { value: 0 } }, vertexShader: 'attribute vec4 cp;attribute vec2 cs;varying vec2 u;varying float s;varying float up;uniform float tm;void main(){float c=cos(cs.y),q=sin(cs.y);u=uv;s=cs.x;vec2 p=position.xy;up=p.y;vec2 r=vec2(p.x*c-p.y*q,p.x*q+p.y*c);u=r+.5;vec4 m=modelViewMatrix*vec4(cp.xyz+vec3(sin(tm*.05+cp.z)*1.2,0.,0.),1.);m.xy+=p*cp.w*1.35;gl_Position=projectionMatrix*m;}', fragmentShader: 'uniform sampler2D t;uniform vec3 lit;uniform vec3 dark;uniform float op;varying vec2 u;varying float s;varying float up;void main(){float a=texture2D(t,clamp(u,0.,1.)).r;vec3 c=mix(dark,lit,clamp(s+up*.9,0.,1.));gl_FragColor=vec4(c,a*op);}' }), n);
    g.setAttribute('cp', new T.InstancedBufferAttribute(pos, 4)); g.setAttribute('cs', new T.InstancedBufferAttribute(sh, 2)); im.frustumCulled = false; im.renderOrder = 5; im.onBeforeRender = () => { im.material.uniforms.tm.value = performance.now() / 1000; }; return im;
  }
  let _ct = null;
  function cloudTex() { if (_ct) return _ct; const a = fbm(N, 4, 6, 101); _ct = tex((i) => { const x = (i % N) / N - 0.5, y = ((i / N) | 0) / N - 0.5, d = Math.hypot(x, y) * 2, v = K.clamp((1 - d) * 1.5 - (1 - a[i]) * 0.75, 0, 1); const w = v * v * (3 - 2 * v) * 255; return [w, w, w]; }); return _ct; }
  /** Yumuşak yuvarlak ışık/duman dokusu. */
  let _gt = null; const glowTex = () => _gt || (_gt = tex((i) => { const d = Math.hypot((i % N) / N - 0.5, ((i / N) | 0) / N - 0.5) * 2, v = Math.pow(K.clamp(1 - d, 0, 1), 2.2) * 255; return [v, v, v]; }));
  function glow(color, size, k = 1) { const c = new T.Color(color).multiplyScalar(k); const s = new T.Sprite(new T.SpriteMaterial({ map: glowTex(), color: c, blending: T.AdditiveBlending, depthWrite: false, transparent: true })); s.scale.setScalar(size); return s; }
  const rbox = (w, h, d, r = 0.08, s = 3) => new T.RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2.01, h / 2.01, d / 2.01));

  Object.assign(K, { pbr, triplanar, island, tree, clouds, glow, glowTex, rbox, tnoise: noise, tfbm: fbm });
})(window);
