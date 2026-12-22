/* Maç görüntüsü: oyuncular, top, kameralar, nişan oku, güçler, gol tekrarı ve kutlama. */
(function () {
  'use strict';
  const K = window.K, T = window.THREE, GOL = window.GOL, { BR, GOAL } = GOL, NUMS = [10, 7, 9, 11, 8, 5, 4, 6], MARK = ['#ffffff', '#f5b83d', '#22d3ee', '#f472b6'];
  const V = (x, y, z) => new T.Vector3(x, y, z), basic = (c, o) => new T.MeshBasicMaterial(Object.assign({ color: c, transparent: true, depthWrite: false }, o));
  const RSTART = 2.5, RBACK = 1.7, RLEN = 3.35; // tekrar kutlamadan sonra başlar, golden bu kadar öncesini gösterir

  /** Oyuncak top: krem gövde, on iki iri yuvarlak benek. */
  function ballTex() {
    const c = [], p = (1 + Math.sqrt(5)) / 2, n = Math.hypot(1, p); for (const a of [-1, 1]) for (const b of [-1, 1]) c.push([0, a / n, b * p / n], [a / n, b * p / n, 0], [b * p / n, 0, a / n]);
    const w = 512, h = 256, cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'), im = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const th = (y + 0.5) / h * Math.PI, ph = (x + 0.5) / w * Math.PI * 2, X = -Math.cos(ph) * Math.sin(th), Y = Math.cos(th), Z = Math.sin(ph) * Math.sin(th); let d = 9, k = 0;
      c.forEach((v, j) => { const q = Math.acos(K.clamp(X * v[0] + Y * v[1] + Z * v[2], -1, 1)); if (q < d) { d = q; k = j; } });
      const m = K.clamp((0.36 - d) / 0.018, 0, 1), s = k % 4 === 0 ? [220, 38, 38] : [30, 38, 62], i = (y * w + x) * 4; for (let j = 0; j < 3; j++) im.data[i + j] = K.lerp([250, 247, 240][j], s[j], m); im.data[i + 3] = 255;
    }
    g.putImageData(im, 0, 0); const t = new T.CanvasTexture(cv); t.wrapS = T.RepeatWrapping; t.anisotropy = 8; t.colorSpace = T.SRGBColorSpace; return t;
  }
  function iconTex(kind) {
    return K.canvasTex(128, 128, (g) => {
      g.translate(64, 64); g.fillStyle = g.strokeStyle = '#fff'; g.lineWidth = 11; g.lineCap = g.lineJoin = 'round';
      if (kind === 'rocket') { g.rotate(0.7); g.beginPath(); g.moveTo(0, -46); g.bezierCurveTo(26, -24, 22, 10, 14, 26); g.lineTo(-14, 26); g.bezierCurveTo(-22, 10, -26, -24, 0, -46); g.fill(); g.beginPath(); g.moveTo(-14, 4); g.lineTo(-32, 30); g.lineTo(-12, 26); g.moveTo(14, 4); g.lineTo(32, 30); g.lineTo(12, 26); g.fill(); g.beginPath(); g.moveTo(0, 38); g.lineTo(0, 46); g.stroke(); }
      if (kind === 'freeze') for (let i = 0; i < 3; i++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(0, -42); g.lineTo(0, 42); g.stroke(); }
      if (kind === 'goal') { g.beginPath(); g.moveTo(-42, 32); g.lineTo(-42, -28); g.lineTo(42, -28); g.lineTo(42, 32); g.stroke(); g.beginPath(); g.arc(0, 14, 14, 0, 7); g.fill(); }
      if (kind === 'turbo') { g.beginPath(); g.moveTo(10, -46); g.lineTo(-26, 8); g.lineTo(-3, 8); g.lineTo(-10, 46); g.lineTo(28, -12); g.lineTo(4, -12); g.closePath(); g.fill(); }
      if (kind === 'magnet') { g.rotate(0.5); g.lineWidth = 21; g.lineCap = 'butt'; g.beginPath(); g.moveTo(-24, -34); g.lineTo(-24, 4); g.arc(0, 4, 24, Math.PI, 0, true); g.lineTo(24, -34); g.stroke(); g.globalCompositeOperation = 'destination-out'; g.fillRect(-40, -20, 80, 6); }
    });
  }

  // ------------------------------------------------------------------ özel hareketler (kitin yürüyüş ve koşusunun üstüne biner)
  const ease = (u) => u * u * (3 - 2 * u);
  /** Gövdeyi ayaktan değil belden döndürür; lift kadar havalandırır. */
  function flip(h, a, lift) { h.body.rotation.z = a; h.body.position.x = 0.62 * Math.sin(a); h.body.position.y = 0.62 - 0.62 * Math.cos(a) + lift; }
  function moves(h, o, dt) {
    const [aL, aR] = h.arms, [lL, lR] = h.legs; h.body.position.x = 0; h.body.rotation.y = 0;
    if (o.fe && !h.feOn) h.ft = 0.0001; h.feOn = Boolean(o.fe); if (o.vo) { h.vt = 0.0001; h.vk = o.vo; }
    if (h.ft > 0) { h.ft += dt / 0.4; if (h.ft >= 1) h.ft = 0; else { h.body.rotation.y = -ease(h.ft) * Math.PI * 2; aL.rotation.x += 0.7 * Math.sin(h.ft * Math.PI); aR.rotation.x -= 0.7 * Math.sin(h.ft * Math.PI); } }
    if (h.vt > 0) {
      h.vt += dt / (h.vk === 2 ? 0.72 : 0.5); if (h.vt >= 1) h.vt = 0; else {
        const u = h.vt, up = Math.sin(u * Math.PI);
        if (h.vk === 2) { flip(h, ease(u) * Math.PI * 2, up * 0.75); lR.rotation.z = 1.9 * up; lR.e.rotation.z = -0.1; lL.rotation.z = 0.5 - 1.1 * up; lL.e.rotation.z = -1.1 * up; aL.rotation.x = 1.3 * up; aR.rotation.x = -1.3 * up; }
        else { h.body.position.y += up * 0.42; h.body.rotation.z += up * 0.45; lR.rotation.z = 1.75 * up; lR.e.rotation.z = -0.15; aL.rotation.x = 1.1 * up; aR.rotation.x = -0.8 * up; }
      }
    }
    if (o.cel) {
      if (h.celK !== o.cel) { h.celK = o.cel; h.ct = 0; } h.ct += dt; const t = h.ct;
      if (o.cel === 1) { const u = Math.min(1, (t % 1.25) / 0.8), up = Math.sin(u * Math.PI); flip(h, u < 1 ? ease(u) * Math.PI * 2 : 0, up * 0.95); lL.rotation.z = lR.rotation.z = 0.9 * up; lL.e.rotation.z = lR.e.rotation.z = -1.5 * up; aL.rotation.x = 2.5 - up; aR.rotation.x = -2.5 + up; }
      if (o.cel === 2) { const k = Math.min(1, t / 0.25); h.body.position.y = -0.27 * k; h.body.rotation.z = 0.32 * k; h.body.position.x = 0.1 * k; for (const l of [lL, lR]) { l.rotation.z = 0.25 * k; l.e.rotation.z = -1.95 * k; } aL.rotation.x = 1.75 * k; aR.rotation.x = -1.75 * k; aL.e.rotation.z = aR.e.rotation.z = 0.1; h.head.rotation.z = 0.35 * k; }
      if (o.cel === 3) { h.body.rotation.x = Math.sin(t * 3.4) * 0.34; h.body.rotation.y = o.v < 1 ? t * 2.2 : 0; aL.rotation.x = 1.5; aR.rotation.x = -1.5; aL.rotation.z = aR.rotation.z = 0; aL.e.rotation.z = aR.e.rotation.z = 0; }
      if (o.cel === 4) { const b = Math.sin(t * 9), c = Math.sin(t * 4.5); h.body.position.y = Math.abs(b) * 0.09; h.hip.rotation.y = c * 0.55; h.body.rotation.x = c * 0.12; aL.rotation.x = 1.4 + b * 1.1; aR.rotation.x = -1.4 + b * 1.1; aL.e.rotation.z = aR.e.rotation.z = 1.1; lL.rotation.z = Math.max(0, b) * 0.8; lR.rotation.z = Math.max(0, -b) * 0.8; lL.e.rotation.z = -Math.max(0, b); lR.e.rotation.z = -Math.max(0, -b); }
    } else h.celK = 0;
  }

  class View {
    constructor(stage, app) {
      this.stage = stage; this.app = app; this.yw = null; this.replaying = false; this.tag = document.getElementById('replay-tag');
      if (!this.tag) { this.tag = K.el('div', { id: 'replay-tag', class: 'replay', hidden: true }, [K.el('b')]); document.getElementById('hud').prepend(this.tag); }
    }
    kitsOf(sim) {
      const a = GOL.KITS[0], b = sim.cfg.cup ? Object.assign({ gk: { shirt: '#d946ef', shorts: '#1b2540', sock: '#d946ef', trim: '#ffffff' } }, GOL.CLUBS[sim.cfg.cup.club]) : GOL.KITS[1], k = [a, b];
      const shades = (c, n) => { const o = new T.Color(c), h = {}; o.getHSL(h); return n.map((d) => '#' + new T.Color().setHSL(h.h, h.s * 0.9, K.clamp(h.l + d, 0.08, 0.9)).getHexString()); }; k.crowd = [shades(a.shirt, [0, 0.07]), shades(b.shirt, [0, 0.07])]; return k;
    }
    setSim(sim, me, mes) {
      this.sim = sim; this.me = me; this.mes = mes || (me ? [me] : []); this.solo = Boolean(me);
      const mine = sim.players.find((p) => p.pid === me), near = mine && mine.team === 1 ? -1 : 1; // güneş yayın kamerasının arkasında kalır
      const s = this.scene = this.stage.reset({ top: '#2b468f', bottom: '#f6b48a', ground: '#74606a', sun: [-0.5, 0.62, 0.52 * near], sunColor: '#ffd9ae', sunPower: 3.3, hemi: 0.55, hemiSky: '#cfdcff', hemiGround: '#74705a', env: 0.85, range: 21, clouds: 0.4, cloudColor: '#f7c4b0', fog: [90, 330], fogColor: '#d49a86', grade: { exposure: 1.05, saturation: 1.12, contrast: 0.22, vignette: 0.24, bloom: 0.22, ao: 0.85, aoRadius: 0.7, lift: [0.006, 0.01, 0.03], gain: [1.02, 1, 0.98] } });
      this.kits = this.kitsOf(sim); this.arena = new GOL.Arena(this.stage, sim, this.kits, this.stage.opts.quality === 'low'); this.h = new Map(); this.buf = []; this.replaying = false; this.gAt = -9; this.t = 0; this.dist = 26; this.yw = null; this.cup = null; this.waves = []; this.tag.hidden = true; this.cut = !me;
      this.intro = me && sim.tick < 30 && !this.stage.opts.reduced ? 2.8 : 0; this.pos = V(0, 12, 26); this.look = V(0, 0, 0); this.sp = 0; this.py = BR;
      s.add(this.ball = K.mesh(new T.SphereGeometry(BR, 36, 26), new T.MeshPhysicalMaterial({ map: ballTex(), roughness: 0.4, clearcoat: 0.4, clearcoatRoughness: 0.35 })));
      this.spot = new T.Mesh(new T.CircleGeometry(0.34, 28).rotateX(-Math.PI / 2), basic('#0b1020', { opacity: 0.4 })); this.spot.renderOrder = 1; s.add(this.spot);
      this.halo = K.glow('#ff8a2a', 2.4, 1.6); this.halo.visible = false; s.add(this.halo); this.mkTrail(s);
      this.marks = this.mes.map((_, i) => { const g = new T.Group(), c = new T.Color(MARK[i]), r = K.ring(c, 0.56, 0.68, 0.95), a = new T.Mesh(new T.ShapeGeometry(this.arrowShape()).rotateX(-Math.PI / 2), basic(c, { opacity: 0.95 })), aim = this.mkAim(); g.add(r, a); s.add(g, aim.m); return { g, a, r, aim }; });
      this.pk = new Map(); this.icons = {}; for (const k of GOL.POWERS) this.icons[k] = new T.SpriteMaterial({ map: iconTex(k), transparent: true, depthWrite: false });
      this.mkConfetti(s);
    }
    arrowShape() { const h = new T.Shape(); h.moveTo(1.2, 0); h.lineTo(0.84, 0.23); h.lineTo(0.84, -0.23); h.closePath(); return h; }
    mkAim() {
      const g = new T.PlaneGeometry(1, 0.8); g.rotateX(-Math.PI / 2); g.translate(0.5, 0, 0);
      const m = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { p: { value: 0 }, l: { value: 1 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 u;uniform float p;uniform float l;
void main(){float y=abs(u.y-.5)*.8;float x=u.x*l;float hd=l-.75;float body=(1.-smoothstep(.13,.155,y))*step(x,hd+.05);float tip=1.-smoothstep(-.02,.02,y-(l-x)*.5);tip*=step(hd,x);float a=max(body*smoothstep(0.,1.2,x),tip);vec3 k=mix(vec3(1.),mix(vec3(1.,.72,.12),vec3(1.,.16,.1),smoothstep(.55,.95,p)),smoothstep(.15,.5,p));if(p>=.78&&p<=.94)k=vec3(.25,1.,.45);gl_FragColor=vec4(k,a*.92);}` })); m.renderOrder = 2; m.visible = false; return { m, u: m.material.uniforms };
    }
    mkTrail(s) {
      const N = this.tn = 26, g = new T.BufferGeometry(), ix = []; g.setAttribute('position', new T.BufferAttribute(new Float32Array(N * 6), 3)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(N * 6), 3)); for (let i = 0; i < N - 1; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(ix);
      this.tr = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })); this.tr.frustumCulled = false; this.tr.renderOrder = 4; this.tp = []; s.add(this.tr);
    }
    stepTrail(p, sp, fire) {
      const N = this.tn, t = this.tp; t.unshift({ x: p.x, y: p.y, z: p.z, k: K.clamp((sp - 13) / 15, 0, 1) * (fire ? 1.6 : 0.45), f: fire }); if (t.length > N) t.length = N;
      const P = this.tr.geometry.attributes.position, C = this.tr.geometry.attributes.color, cam = this.stage.camera.position, d = this._d, e = this._e;
      for (let i = 0; i < N; i++) {
        const a = t[Math.min(i, t.length - 1)], b = t[Math.min(i + 1, t.length - 1)]; d.set(a.x - b.x, a.y - b.y, a.z - b.z); e.set(cam.x - a.x, cam.y - a.y, cam.z - a.z); d.cross(e); const w = (1 - i / N) * (a.f ? 0.36 : 0.24) / (d.length() || 1), k = a.k * (1 - i / N) ** 1.5;
        for (const j of [0, 1]) { const q = j ? -w : w; P.setXYZ(i * 2 + j, a.x + d.x * q, a.y + d.y * q, a.z + d.z * q); if (a.f) C.setXYZ(i * 2 + j, k * 1.6, k * 0.55, k * 0.12); else C.setXYZ(i * 2 + j, k, k * 0.96, k * 0.88); }
      }
      P.needsUpdate = C.needsUpdate = true;
    }
    mkConfetti(s) {
      const n = this.cn = 420, g = new T.CircleGeometry(0.1, 10), a = new Float32Array(n * 4), v = new Float32Array(n * 4), u = this.cf = { t: { value: 99 }, o: { value: V(0, 0, 0) } }; for (let i = 0; i < n * 4; i++) { a[i] = Math.random(); v[i] = Math.random() - (i % 2 ? 0 : 0.5); }
      g.setAttribute('ra', new T.InstancedBufferAttribute(a, 4)); g.setAttribute('rv', new T.InstancedBufferAttribute(v, 4)); const m = new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: 0.5 });
      m.onBeforeCompile = (q) => {
        Object.assign(q.uniforms, { ct: u.t, co: u.o });
        q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 ra;attribute vec4 rv;uniform float ct;uniform vec3 co;mat3 rt(vec3 a,float w){float c=cos(w),s=sin(w);a=normalize(a);return mat3(c+a.x*a.x*(1.-c),a.y*a.x*(1.-c)+a.z*s,a.z*a.x*(1.-c)-a.y*s,a.x*a.y*(1.-c)-a.z*s,c+a.y*a.y*(1.-c),a.z*a.y*(1.-c)+a.x*s,a.x*a.z*(1.-c)+a.y*s,a.y*a.z*(1.-c)-a.x*s,c+a.z*a.z*(1.-c));}')
          .replace('#include <beginnormal_vertex>', 'mat3 R=rt(rv.xyz+.01,ct*(3.+ra.x*7.)+ra.y*6.);vec3 objectNormal=R*normal;')
          .replace('#include <begin_vertex>', 'float tt=max(0.,ct-ra.w*.5);float up=(1.-exp(-tt*2.2));vec3 cp=co+vec3(rv.x*15.*up,.5+(7.+rv.y*6.)*up-tt*tt*.32-tt*1.1,rv.z*15.*up);cp.x+=sin(tt*2.+ra.x*9.)*.5;cp.z+=cos(tt*1.7+ra.y*9.)*.5;float sz=step(ct,7.)*step(.001,tt)*smoothstep(7.,5.5,ct);cp.y=max(cp.y,.03);vec3 transformed=R*position*sz+cp;');
      };
      const im = this.conf = new T.InstancedMesh(g, m, n), id = new T.Matrix4(); for (let i = 0; i < n; i++) im.setMatrixAt(i, id); im.frustumCulled = false; im.visible = false; s.add(im);
    }
    fireConfetti(x, z, team) { const c = new T.Color(), l = [this.kits[team].css, '#ffffff', this.kits[team].shirt, '#fbbf24']; for (let i = 0; i < this.cn; i++) this.conf.setColorAt(i, c.set(l[i % 4])); this.conf.instanceColor.needsUpdate = true; this.cf.o.value.set(x, 0, z); this.cf.t.value = 0; this.conf.visible = true; }

    // ------------------------------------------------------------------ oyuncular
    human(p) {
      const star = p.gk ? null : GOL.Star.get(p.skin), key = [p.team, p.skin, p.gk ? 1 : 0, p.bot ? 1 : 0, p.pid, star ? 1 : 0].join('|'), old = this.h.get(p.id); if (old && old.key === key) return old; if (old) this.drop(p.id, old);
      const kit = this.kits[p.team], k = p.gk ? kit.gk || GOL.KITS[p.team].gk : kit, mates = this.sim.players.filter((q) => q.team === p.team && !q.gk), n = p.gk ? 1 : NUMS[mates.indexOf(p) % NUMS.length];
      if (star) { const S = this.stage, h = new GOL.Star(p.skin, star, { shirt: k.shirt, shirt2: k.trim, shorts: k.shorts, sock: k.sock, number: n, pattern: k.pattern, band: !p.bot, sun: S.sunDir, outline: S.opts.quality !== 'low' }); h.key = key; h.kick = false; h.y = 0; this.scene.add(h.g); this.h.set(p.id, h); return h; }
      const h = new K.Human({ shirt: k.shirt, shirt2: k.trim, numberColor: k.trim, number: n, shorts: k.shorts, sock: k.sock, pattern: k.pattern, skin: (p.id * 7 + p.skin * 3) % 4, style: p.skin, gloves: p.gk ? '#f8f5ee' : undefined, sleeve: p.gk ? 'long' : 'short' });
      if (!p.bot) h.arms[0].add(K.mesh(new T.CylinderGeometry(0.094, 0.09, 0.055, 24, 1, true), new T.MeshStandardMaterial({ color: '#fbbf24', side: T.DoubleSide, roughness: 0.55 }), 0, -0.07, 0)); // kaptan bandı insan oyuncuyu gösterir
      h.key = key; h.kick = false; h.y = 0; this.scene.add(h.g); this.h.set(p.id, h); return h;
    }
    drop(id, h) { this.scene.remove(h.g); if (h.dispose) { if (h.ice) { h.ice.geometry.dispose(); h.g.remove(h.ice); } h.dispose(); } else h.g.traverse((n) => { if (n.geometry) n.geometry.dispose(); if (n.material) { if (n.material.map) n.material.map.dispose(); n.material.dispose(); } }); this.h.delete(id); this.stage.dropLabel(id); }
    pose(p) { return { id: p.id, x: p.rx, z: p.rz, f: p.f, v: Math.hypot(p.vx, p.vz), sl: p.sl > 0 && !p.gk ? 1 : 0, dv: p.gk && p.sl > 0.12 ? Math.sign(Math.sin(p.f)) : 0, st: p.stun > 0 ? 1 : 0, k: 0, fe: p.fe > 0 ? 1 : 0, vo: 0, cel: this.sim.phase === 'goal' ? p.cel : 0 }; }
    drawHuman(p, h, o, dt, cheer) {
      const g = h.g, dive = o.dv ? o.dv * (p.team === 0 ? 1 : -1) : 0, C = this.stage.camera, f = o.dv ? (p.team === 0 ? 0 : Math.PI) : o.cel && o.v < 1.5 && !this.replaying ? Math.atan2(C.position.z - o.z, C.position.x - o.x) : o.f; h.f = h.f === undefined ? f : h.f + K.angDiff(h.f, f) * (1 - Math.exp(-(o.cel ? 9 : 22) * dt)); h.y = K.damp(h.y, dive ? 0.42 : 0, dive ? 12 : 7, dt);
      g.position.set(o.x, h.y, o.z); g.rotation.y = -h.f; h.animate(dt, { speed: o.v, slide: o.sl, dive, stun: o.st, cheer, happy: o.cel > 0, kick: o.k, push: p.gk && this.sim.ball.own === p.id && !this.replaying }); if (h.moves) { h.detail(C.position.distanceTo(g.position) * C.fov / 40); h.moves(o, dt); } else moves(h, o, dt);
    }

    // ------------------------------------------------------------------ olaylar
    event(e, me) {
      const S = this.stage, sim = this.sim, h = e.id && this.h.get(e.id), A = this.arena, dust = '#c9b98c';
      if ((e.e === 'kick' || e.e === 'pass') && h) {
        h.kick = true; if (e.vo) h.vol = e.vo; if (e.e === 'pass') return; S.puff(e.x, 0.1, e.z, { n: 4, size: 0.5, color: dust, alpha: 0.26 }); if (e.pw > 0.5 || e.rk) this.turf(e.x, e.z, 6);
        if (e.rk) { S.burst(e.x, 0.4, e.z, { n: 24, speed: 6, colors: ['#ff8a2a', '#ffd166'], size: 0.1, life: 0.5, grav: 4, glow: 2.5 }); S.shake(0.35); }
        if (e.pf || e.rk) { this.wave(e.x, e.z, e.rk ? '#ff8a2a' : '#ffffff'); if (me && e.id === me.id) { this.punch = e.rk ? 1 : 0.6; if (e.pf && !e.rk) S.shake(0.16); } }
      } else if (e.e === 'feint') { S.puff(e.x, 0.1, e.z, { n: 6, size: 0.55, color: dust, alpha: 0.3 }); this.turf(e.x, e.z, 7); if (me && e.v === me.id) S.shake(0.2); }
      else if (e.e === 'hot') { for (const p of sim.players) if (p.team === e.team && !p.gk) this.wave(p.rx, p.rz, '#ff8a2a'); A.cheer(e.team, 0.6); }
      else if (e.e === 'slide') { const p = sim.byId(e.id); if (p) { S.puff(p.rx, 0.1, p.rz, { n: 7, size: 0.6, color: dust, alpha: 0.3 }); this.turf(p.rx, p.rz, 8); } }
      else if (e.e === 'steal' && e.hard) { this.turf(e.x, e.z, 10); S.puff(e.x, 0.2, e.z, { n: 6, size: 0.5, color: dust, alpha: 0.3 }); if (me && (e.id === me.id || e.v === me.id)) S.shake(0.3); }
      else if (e.e === 'wall' && e.v > 14) S.shake(0.12);
      else if (e.e === 'post') { S.burst(e.x, 1.2, e.z, { n: 12, speed: 4, color: '#ffffff', size: 0.07, life: 0.4 }); S.shake(0.4); A.cheer(0, 0.4); A.cheer(1, 0.4); }
      else if (e.e === 'save') { const p = sim.byId(e.id); S.puff(e.x, 1, e.z, { n: 4, size: 0.4, color: '#ffffff', alpha: 0.25 }); if (p) A.cheer(p.team, 0.55); }
      else if (e.e === 'power') { const c = GOL.POWER_CSS[e.k]; S.burst(e.x, 0.9, e.z, { n: 22, speed: 4.5, up: 2, color: c, size: 0.13, life: 0.7, glow: 1.5 }); this.wave(e.x, e.z, c); }
      else if (e.e === 'goal') {
        A.goals[e.x > 0 ? 1 : 0].bulge(sim.ball.ry || 1, e.z, e.sp / 3.6); A.cheer(e.team, 1.25); A.cheer(1 - e.team, 0.1); A.pulse = 1; this.fireConfetti(Math.sign(e.x) * (sim.P.L - 1.5), 0, e.team); S.shake(0.55);
        Object.assign(this, { gAt: this.t, gX: Math.sign(e.x), gZ: e.z, scorer: e.id, gTeam: e.team, angle: Math.floor(Math.random() * 3), done: false });
      } else if (e.e === 'end') { this.endT = 0; this.endF = undefined; if (sim.winner >= 0) { A.cheer(sim.winner, 1.25); this.fireConfetti(0, 0, sim.winner); } }
      else if (e.e === 'kickoff') this.stopReplay();
    }
    wave(x, z, c) { const w = K.ring(c, 0.7, 0.86, 0.9); w.position.set(x, 0.06, z); this.scene.add(w); this.waves.push({ m: w, t: 0 }); }
    turf(x, z, n) { this.stage.burst(x, 0.08, z, { n, speed: 2.6, up: 1.4, colors: ['#5f8f35', '#7aa548'], size: 0.07, life: 0.6 }); }
    trophy(team) {
      const g = this.cup = new T.Group(), gold = new T.MeshPhysicalMaterial({ color: '#ffc648', metalness: 0.9, roughness: 0.26, clearcoat: 0.5 }), pts = [[0.0001, 0], [0.17, 0], [0.17, 0.05], [0.07, 0.11], [0.06, 0.22], [0.13, 0.28], [0.24, 0.4], [0.28, 0.56], [0.28, 0.7], [0.25, 0.7], [0.23, 0.54], [0.0001, 0.36]].map((p) => new T.Vector2(p[0], p[1]));
      g.add(K.mesh(new T.LatheGeometry(pts, 48), gold), K.mesh(new T.CylinderGeometry(0.2, 0.22, 0.14, 36), K.mat('#1b2540', { roughness: 0.5 }), 0, -0.07, 0)); for (const s of [-1, 1]) { const h = K.mesh(new T.TorusGeometry(0.12, 0.032, 14, 30), gold, 0, 0.54, s * 0.29); h.rotation.y = Math.PI / 2; g.add(h); }
      this.scene.add(g); this.fireConfetti(0, 0, team);
    }

    // ------------------------------------------------------------------ gol tekrarı
    record(b) { this.buf.push({ t: this.t, b: [b.rx, b.ry, b.rz, b.fire > 0 ? 1 : 0], p: this.sim.players.map((p) => { const o = this.pose(p), h = this.h.get(p.id); if (h && h.kick) o.k = 1; if (h && h.vol) o.vo = h.vol; return o; }) }); while (this.buf.length && this.buf[0].t < this.t - 6) this.buf.shift(); }
    stopReplay() { if (this.replaying) { this.replaying = false; this.wipe(); } this.done = true; this.tag.hidden = true; }
    skipReplay() { this.stopReplay(); }
    wipe() { const c = document.documentElement.classList; c.remove('wipe'); void this.tag.offsetWidth; c.add('wipe'); this.cut = true; }
    sample(t) { const B = this.buf; let i = B.length - 1; while (i > 0 && B[i].t > t) i--; const a = B[i], b = B[Math.min(i + 1, B.length - 1)], k = b.t > a.t ? K.clamp((t - a.t) / (b.t - a.t), 0, 1) : 0; return { a, b, k, i, ball: [0, 1, 2].map((j) => K.lerp(a.b[j], b.b[j], k)), fire: a.b[3] }; }

    // ------------------------------------------------------------------ kamera
    /** Dik telefonda saha enine sığmaz: seçim yapılmadıysa takip kamerası açılır. */
    chase() { const c = this.app.settings.cam || (this.stage.w < this.stage.h * 0.8 ? 'chase' : 'side'); return c === 'chase' && this.solo && this.mes.length === 1; }
    yaw() { if (!this.solo) return 0; const me = this.sim.players.find((p) => p.pid === this.me), t = me ? me.team : 0; return this.chase() ? (this.yw === null ? (t ? -Math.PI / 2 : Math.PI / 2) : this.yw) : t ? Math.PI : 0; }
    camera(dt, me) {
      const S = this.stage, sim = this.sim, b = sim.ball, { L, W } = sim.P, snap = this.cut, D = (a, z, r) => (snap ? z : K.damp(a, z, r, dt)), { look, pos } = this, small = S.h < 480, tall = S.w / S.h < 1.2; this.cut = false; let tx, ty, tz, lx, ly, lz, rate = 7, fov = 36;
      if (!this.solo) { // menü: topun çevresinde alçak ve yavaş dolaşan kamera
        const a = 0.95 + Math.sin(this.t * 0.07) * 0.55, r = tall ? 12 : 9.5; lx = K.clamp(b.rx * 0.85, -L + 7, L - 7); lz = b.rz * 0.7; ly = tall ? -3.9 : 1.0; tx = K.clamp(lx + Math.cos(a) * r, -L + 1, L - 1); tz = Math.min(W - 0.8, lz + Math.sin(a) * r); ty = tall ? 6 : 3.4; rate = 1.3; fov = tall ? 52 : 40;
      } else if (sim.phase === 'end') {
        this.endT = (this.endT || 0) + dt; const w = me && sim.winner === me.team ? me : sim.players.find((p) => p.team === sim.winner && !p.gk) || me || b, a = (this.endF === undefined ? (this.endF = w.f || 0) : this.endF) - 0.7 + this.endT * 0.16; tx = K.clamp(w.rx + Math.cos(a) * 5.4, -L + 1, L - 1); tz = K.clamp(w.rz + Math.sin(a) * 5.4, -W + 1, W - 1); ty = 2.1; lx = w.rx; lz = w.rz; ly = this.cup ? 1.75 : 1.3; rate = 2.6; fov = tall ? 58 : this.cup ? 46 : 40;
      } else if (sim.phase === 'goal' && !S.opts.reduced && this.t - this.gAt > 0.55 && sim.players.some((p) => p.id === this.scorer && p.team === this.gTeam && !p.gk)) {
        // Sevinç: golcünün önünden, tribünü arkaya alan yakın plan
        const w = sim.players.find((p) => p.id === this.scorer), m = me && me.team ? -1 : 1, d = tall ? 7.5 : 6.4; tx = K.clamp(w.rx - this.gX * 2.6, -L + 1, L - 1); tz = w.rz + m * d; ty = 2.5; if (Math.abs(tz) > W - 0.8) { tz = w.rz - m * d; } lx = w.rx; lz = w.rz; ly = 1.05; rate = 3.4; fov = tall ? 56 : 42;
      } else if (this.chase() && me) {
        const s = me.team ? -1 : 1, d = L + 3 - me.rx * s, want = s * Math.PI / 2 + K.clamp(Math.atan2(-me.rz * s, d) * K.clamp((L - me.rx * s) / 6, 0, 1) * 0.6, -0.5, 0.5); this.yw = this.yw === null || snap ? want : this.yw + K.angDiff(this.yw, want) * (1 - Math.exp(-3 * dt)); const fx = Math.sin(this.yw), fz = -Math.cos(this.yw);
        const px = me.rx - fx * 7.2, pz = me.rz - fz * 7.2; tx = K.clamp(px, -L + 0.5, L - 0.5); tz = K.clamp(pz, -W + 0.5, W - 0.5); ty = 3.7 + Math.hypot(px - tx, pz - tz) * 0.5; lx = me.rx + fx * 5.5 + K.clamp(b.rx - me.rx, -5, 5) * 0.14; lz = me.rz + fz * 5.5 + K.clamp(b.rz - me.rz, -5, 5) * 0.14; ly = 0.9; rate = 11; fov = tall ? 70 : 54;
      } else {
        const m = me && me.team ? -1 : 1, ps = this.mes.map((id) => sim.players.find((p) => p.pid === id)).filter(Boolean); let ax = 0, az = 0, sp = 0; for (const p of ps) { ax += p.rx / ps.length; az += p.rz / ps.length; sp = Math.max(sp, Math.abs(p.rx - b.rx)); }
        const k = ps.length ? (tall ? 0.6 : 0.32) : 0, ex = tall ? 4 : 7, fx = K.clamp(K.lerp(b.rx + b.vx * 0.12, ax, k), -L + ex, L - ex), fz = K.clamp(K.lerp(b.rz, az, k), -W, W) * 0.55; this.dist = D(this.dist, (small ? 20.5 : 22.5) + K.clamp(sp - 11, 0, 20) * 0.55 + (tall ? 4 : 0), 2); const d = this.dist; tx = fx * 0.94; ty = d * (tall ? 0.62 : 0.45); tz = fz + m * d * 0.9; lx = fx; ly = 0; lz = fz - m * 0.6; rate = 4.5; if (tall) fov = 54;
        if (ps.length > 1) { // aynı ekrandaki herkes ve top kadrajda kalır
          const xs = ps.map((p) => p.rx).concat(b.rx), zs = ps.map((p) => p.rz).concat(b.rz), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, need = Math.max(22.5, ((x1 - x0) / 2 + 3) / (0.3 * S.w / S.h), (z1 - z0) * 1.1 + 14); this.far = D(this.far || need, Math.min(need, 44), 2.2);
          tx = cx * 0.96; ty = this.far * 0.5; tz = cz * 0.6 + m * this.far * 0.87; lx = cx; lz = cz * 0.6 - m * 0.4; rate = 3.5;
        }
      }
      if (this.intro > 0) { this.intro -= dt; const k = K.clamp(this.intro / 2.8, 0, 1) ** 2, m = Math.sign(tz) || 1; pos.set(K.lerp(tx, -L * 0.7 * m, k), K.lerp(ty, 3.2, k), K.lerp(tz, m * (W - 2), k)); look.set(K.lerp(lx, 3 * m, k), K.lerp(ly, 3.2, k), K.lerp(lz, -m * 4, k)); this.fv = K.lerp(fov, 50, k); }
      else { pos.set(D(pos.x, tx, rate), D(pos.y, ty, rate), D(pos.z, tz, rate)); look.set(D(look.x, lx, rate + 1), D(look.y, ly, rate + 1), D(look.z, lz, rate + 1)); this.fv = D(this.fv || fov, fov, 5); }
      this.punch = Math.max(0, (this.punch || 0) - dt * 3.2); this.apply(this.fv - (S.opts.reduced ? 0 : this.punch * this.punch * 3.2));
    }
    apply(fov) {
      const c = this.stage.camera; if (Math.abs(c.fov - fov) > 0.02) { c.fov = fov; c.updateProjectionMatrix(); } c.position.copy(this.pos); c.lookAt(this.look);
      const near = this.pos.y > 7 ? Math.sign(this.pos.z) : 0; this.arena.upper[-1].visible = near !== -1; this.arena.upper[1].visible = near !== 1; this.arena.fence[-1].visible = near !== -1; this.arena.fence[1].visible = near !== 1; // yayın kamerasının önündeki kat gizlenir
    }
    replayCam(dt, r, first) {
      const S = this.stage, { L, W } = this.sim.P, s = this.gX, [x, y, z] = r.ball, u = K.clamp((this.t - this.gAt - RSTART) / RLEN, 0, 1), { pos, look } = this, e = this.gZ > 0 ? -1 : 1; let fov;
      if (this.angle === 0) { pos.set(s * (L + 1.75), 1.15 + u * 0.5, e * GOAL.w * 0.55); fov = 52 - u * 10; } // ağın içinden
      else if (this.angle === 1) { pos.set(s * (L - 9 + u * 3.5), 1.1 + u * 0.6, e * (W - 1.4)); fov = 40 - u * 8; } // çizgi kenarı, alçak
      else { const p = r.a.p.find((q) => q.id === this.scorer) || { x, z }; pos.set(K.clamp(p.x - s * 6, -L + 1, L - 1), 2.7, K.clamp(p.z + e * 2.6, -W + 1, W - 1)); fov = 42 - u * 10; } // golcünün arkasından
      if (S.w < S.h) fov += 16; const q = first ? 99 : 9; look.set(K.damp(look.x, x, q, first ? 1 : dt), K.damp(look.y, Math.max(0.8, y), q, first ? 1 : dt), K.damp(look.z, z, q, first ? 1 : dt)); this.apply(fov);
    }

    // ------------------------------------------------------------------ kare
    render(dt, me) {
      const sim = this.sim, b = sim.ball, S = this.stage; this.t += dt; const live = sim.phase === 'goal', ga = this.t - this.gAt;
      if (dt > 0 && (sim.phase === 'play' || live) && this.solo) this.record(b);
      const can = this.solo && live && !this.done && this.app.settings.replay !== false && !S.opts.reduced && ga > RSTART && ga < RSTART + RLEN && this.buf.length > 20, net = this.arena.goals[this.gX > 0 ? 1 : 0]; let first = false;
      if (can && !this.replaying) { this.replaying = first = true; this.wipe(); this.ri = -1; this.tag.firstChild.textContent = this.app.t('hud.replay'); this.tag.hidden = false; this.tp.length = 0; this.hitDone = false; } else if (!can && this.replaying) this.stopReplay();
      document.documentElement.classList.toggle('replaying', this.replaying);
      let bx = b.rx, by = b.ry, bz = b.rz, fire = b.fire > 0, r = null, bd = dt;
      if (this.replaying) { // ilk bölüm neredeyse gerçek hızda, topun kaleye girişi ağır çekim
        const u = (ga - RSTART) / RLEN, q = u < 0.42 ? u / 0.42 * 1.15 : 1.15 + (u - 0.42) / 0.58 * 1.05, at = this.gAt - RBACK + q; r = this.sample(at); [bx, by, bz] = r.ball; fire = r.fire > 0; bd = dt * (u < 0.42 ? 0.82 : 0.54); if (!this.hitDone && at >= this.gAt) { this.hitDone = true; net.bulge(by, bz, 22); }
      }
      const seen = new Set();
      for (const p of sim.players) {
        seen.add(p.id); const h = this.human(p); let o = this.pose(p);
        if (r) { const a = r.a.p.find((q) => q.id === p.id), c = r.b.p.find((q) => q.id === p.id) || a; if (a) { o = Object.assign({}, a, { x: K.lerp(a.x, c.x, r.k), z: K.lerp(a.z, c.z, r.k), f: a.f + K.angDiff(a.f, c.f) * r.k, k: 0, vo: 0 }); if (this.ri >= 0) for (let i = this.ri + 1; i <= r.i; i++) { const w = this.buf[i].p.find((q) => q.id === p.id); if (w && w.k) o.k = 1; if (w && w.vo) o.vo = w.vo; } } if (first) h.f = o.f; } else { if (h.kick) o.k = 1; if (h.vol) o.vo = h.vol; }
        h.kick = false; h.vol = 0; const cheer = !r && !o.cel && ((live && p.team === this.gTeam && !(p === me && o.v > 1)) || (sim.phase === 'end' && p.team === sim.winner)); this.drawHuman(p, h, o, bd, cheer); this.fx(p, h, o, dt, r);
        const mi = this.mes.indexOf(p.pid), call = p.call > 0 && me && p.team === me.team && p !== me; S.label(p.id, call ? this.app.t('hud.call') : this.app.nameOf(p), o.x, 2.08, o.z, call ? 'me' : mi >= 0 ? 'me p' + mi : 't' + p.team, this.solo && (call || !p.bot) && !r && sim.phase !== 'end' && this.intro <= 0.4 && (call || !this.chase() || p !== me));
      }
      for (const [id, h] of this.h) if (!seen.has(id)) { S.puff(h.g.position.x, 0.6, h.g.position.z, { n: 8, size: 0.7, color: '#ffffff', alpha: 0.4 }); this.drop(id, h); }
      if (r) this.ri = r.i;
      // Top
      const B = this.ball, dx = bx - B.position.x, dz = bz - B.position.z, dl = Math.hypot(dx, dz), jump = dl >= 3; if (dl > 0.0005 && !jump) B.quaternion.premultiply(this._q.setFromAxisAngle(this._v.set(dz / dl, 0, -dx / dl), dl / BR)); B.position.set(bx, by, bz);
      const hgt = K.clamp((by - BR) / 5, 0, 1); this.spot.position.set(bx, 0.022, bz); this.spot.scale.setScalar(1 + hgt * 0.8); this.spot.material.opacity = 0.4 * (1 - hgt * 0.65);
      if (dt > 0) { this.sp = jump ? 0 : K.damp(this.sp, Math.hypot(dl, by - this.py) / Math.max(bd, 0.004), 18, dt); if (jump) this.tp.length = 0; this.stepTrail(B.position, this.sp, fire); if (fire) S.puff(bx, by, bz, { n: 1, size: 0.55, color: '#ff7a1a', alpha: 0.7, glow: 2.2, life: 0.35, up: 0.6 }); } this.py = by; this.halo.visible = Boolean(fire); this.halo.position.copy(B.position);
      this.marksFor(r); this.picks(dt);
      this.waves = this.waves.filter((w) => { w.t += dt; w.m.scale.setScalar(1 + w.t * 3.5); w.m.material.opacity = Math.max(0, 0.9 - w.t * 1.8); if (w.t <= 0.5) return true; this.scene.remove(w.m); w.m.geometry.dispose(); w.m.material.dispose(); return false; });
      if (this.conf.visible) { this.cf.t.value += bd; if (this.cf.t.value > 7) this.conf.visible = false; }
      if (this.cup && me) { this.cup.position.set(me.rx, 2.2 + Math.sin(this.t * 2.2) * 0.05, me.rz); this.cup.rotation.y = this.t * 0.8; }
      this.arena.step(dt, sim); if (r) this.replayCam(dt, r, first); else this.camera(dt, me);
      S.follow(K.clamp(this.look.x, -sim.P.L + 12, sim.P.L - 12), 0, 0); S.render(dt);
    }
    /** Güçlerin oyuncu üstündeki izi. */
    fx(p, h, o, dt, r) {
      const S = this.stage;
      if (p.frz > 0 && !h.ice) { h.ice = K.mesh(K.rbox(1.05, 1.95, 1.05, 0.2), new T.MeshPhysicalMaterial({ color: '#9fdcff', transparent: true, opacity: 0.32, roughness: 0.08, clearcoat: 1, depthWrite: false }), 0, 0.97, 0, false, false); h.g.add(h.ice); } if (h.ice) h.ice.visible = p.frz > 0 && !r;
      if (dt <= 0 || r) return; const at = (rate) => Math.random() < dt * rate;
      if (p.turbo > 0 && o.v > 5 && at(28)) S.puff(p.rx, 0.35, p.rz, { n: 1, size: 0.5, color: '#fde047', alpha: 0.35, glow: 1.4, life: 0.4, up: 0.2 }); if (p.rocket > 0 && at(24)) S.puff(p.rx, 0.15, p.rz, { n: 1, size: 0.3, color: '#ff7a1a', alpha: 0.6, glow: 2, life: 0.45, up: 1.6 });
      if (!p.gk && this.sim.heat[p.team] >= 1 && this.sim.phase === 'play' && at(p.id === this.sim.ball.own ? 20 : 6)) S.puff(p.rx, 0.12, p.rz, { n: 1, size: 0.26, color: '#ff7a1a', alpha: 0.5, glow: 1.8, life: 0.4, up: 1.1 }); if (p.magnet > 0 && at(14)) S.puff(p.rx, 0.5, p.rz, { n: 1, size: 0.32, color: '#e879f9', alpha: 0.5, glow: 1.8, life: 0.5, up: 0.7, spread: 1.4 }); if (o.v > 8 && at(7)) S.puff(p.rx, 0.06, p.rz, { n: 1, size: 0.3, color: '#c9b98c', alpha: 0.16 });
    }
    marksFor(r) {
      const sim = this.sim, b = sim.ball;
      this.marks.forEach((m, i) => {
        const p = sim.players.find((q) => q.pid === this.mes[i]), on = Boolean(p && !r && sim.phase !== 'end' && this.intro <= 0.3); m.g.visible = on; m.aim.m.visible = on && p.ch > 0.02; if (!on) return;
        m.g.position.set(p.rx, 0.035, p.rz); m.a.visible = Math.hypot(b.rx - p.rx, b.rz - p.rz) > 2.2; m.a.rotation.y = -Math.atan2(b.rz - p.rz, b.rx - p.rx); if (!m.aim.m.visible) return;
        const a = sim.aim(p, p.ch), l = 2.4 + p.ch * 6; m.aim.m.position.set(p.rx + Math.cos(a) * 0.9, 0.05, p.rz + Math.sin(a) * 0.9); m.aim.m.rotation.y = -a; m.aim.m.scale.set(l, 1, 1); m.aim.u.p.value = p.ch; m.aim.u.l.value = l;
      });
    }
    picks(dt) {
      const live = new Set();
      for (const q of this.sim.picks) {
        live.add(q.id); let g = this.pk.get(q.id);
        if (!g) {
          g = new T.Group(); const c = GOL.POWER_CSS[q.k], orb = K.mesh(new T.SphereGeometry(0.55, 32, 24), new T.MeshPhysicalMaterial({ color: c, roughness: 0.35, clearcoat: 0.6, emissive: c, emissiveIntensity: 0.25 })), ic = new T.Sprite(this.icons[q.k]), r = K.ring(c, 0.6, 0.74, 0.9); ic.scale.setScalar(0.72); ic.renderOrder = 5; ic.material.depthTest = false;
          g.add(orb, ic); g.r = r; g.b = 0; r.position.set(q.x, 0.04, q.z); this.scene.add(r, g); this.pk.set(q.id, g);
        }
        g.b = Math.min(1, g.b + dt * 2.5); g.scale.setScalar(Math.max(0.01, g.b * (1 + Math.sin(g.b * Math.PI) * 0.35))); g.position.set(q.x, 0.95 + Math.sin(this.t * 2.4 + q.id) * 0.13, q.z);
      }
      for (const [id, g] of this.pk) if (!live.has(id)) { this.scene.remove(g, g.r); this.pk.delete(id); }
    }
  }
  Object.assign(View.prototype, { _q: new T.Quaternion(), _v: V(0, 0, 0), _d: V(0, 0, 0), _e: V(0, 0, 0) });
  GOL.View = View;
})();
