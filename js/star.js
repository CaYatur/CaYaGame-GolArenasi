/* Yıldız oyuncular: Tizemi ve Kovaru. Seçilince yüklenir, takımın formasını giyer; istatistikleri öbür oyuncularla aynıdır. */
(function () {
  'use strict';
  const K = window.K, T = window.THREE, GOL = window.GOL, ROOT = 'assets/star/';
  // Kemikli ağ: oyunun küçültülmüş three.js'inde yalnız çizici tarafı var, bu üç sınıf onun beklediği arayüzü sağlar.
  class Bone extends T.Object3D { constructor() { super(); this.isBone = true; this.type = 'Bone'; } }
  class Skeleton {
    constructor(bones, inv) { this.bones = bones; this.boneInverses = inv; this.boneTexture = null; this.frame = -1; this.previousBoneMatrices = null; const n = Math.max(4, Math.ceil(Math.sqrt(bones.length * 4) / 4) * 4); this.size = n; this.boneMatrices = new Float32Array(n * n * 4); this._m = new T.Matrix4(); }
    update() { const { bones, boneInverses: I, boneMatrices: M, _m: m } = this; for (let i = 0; i < bones.length; i++) m.multiplyMatrices(bones[i].matrixWorld, I[i]).toArray(M, i * 16); if (this.boneTexture) this.boneTexture.needsUpdate = true; }
    computeBoneTexture() { const t = new T.DataTexture(this.boneMatrices, this.size, this.size, T.RGBAFormat, T.FloatType); t.needsUpdate = true; this.boneTexture = t; return this; }
    dispose() { if (this.boneTexture) { this.boneTexture.dispose(); this.boneTexture = null; } }
  }
  class SkinnedMesh extends T.Mesh {
    constructor(g, m) { super(g, m); this.isSkinnedMesh = true; this.type = 'SkinnedMesh'; this.bindMode = 'attached'; this.bindMatrix = new T.Matrix4(); this.bindMatrixInverse = new T.Matrix4(); this.boundingSphere = new T.Sphere(new T.Vector3(0, 0.9, 0), 1.7); }
    bind(s, m) { this.skeleton = s; this.bindMatrix.copy(m); this.bindMatrixInverse.copy(m).invert(); }
    updateMatrixWorld(f) { super.updateMatrixWorld(f); this.bindMatrixInverse.copy(this.matrixWorld).invert(); }
  }
  /** Görünüm numarası → karakter. col: saç, ten ve tutam; gz: iris yeri; ps: forma deseninin aralığı ve orta yüksekliği (metre). */
  const STARS = GOL.STARS = {
    6: { id: 'tizemi', scale: 1.15, skin: '#fbd9c4', hair: ['#3a3048', '#861a37', '#f23a52', '#b3a1d0'], tuft: '#e0263c', shoe: '#17181d', gz: [278, 122, 130], ps: [0.062, 1.10], no: [0.088, 1.018, 1.193], ng: [0.069, 1.170, 1.238], arm: 27, chains: [['kuyruk1', 'kuyruk2', 'kuyruk3', 'kuyruk4', 'kuyruk5', 'kuyruk6', 'kuyruk7'], ['sacYan1L', 'sacYan2L'], ['sacYan1R', 'sacYan2R']] },
    7: { id: 'kovaru', scale: 1.06, skin: '#f9d9c4', hair: ['#e9dcc8', '#9c8f88', '#2b2931', '#fffdf6'], tuft: '#f2a516', shoe: '#17181d', gz: [268, 122, 112], ps: [0.076, 1.24], no: [0.100, 1.150, 1.350], ng: [0.094, 1.294, 1.374], arm: 22, chains: [] }
  };
  const VS = `#include <common>
#include <skinning_pars_vertex>
varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying vec3 vW; varying vec3 vP; uniform float uOut; uniform float uBias; uniform float uAsp; uniform float uSoft; varying float vK; varying float vT;
#ifdef DECAL
varying vec3 vD;
#endif
void main(){ vUv=uv; vP=position; vK=1.; vT=.5;
#ifdef USE_COLOR
vK=color.r;
#endif
#ifdef USE_COLOR_ALPHA
vK=color.r; vT=color.a;
#endif
#include <beginnormal_vertex>
#include <skinbase_vertex>
#include <skinnormal_vertex>
#include <begin_vertex>
#include <skinning_vertex>
vec4 w=modelMatrix*vec4(transformed,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*objectNormal); vV=normalize(cameraPosition-w.xyz); vec4 p=projectionMatrix*viewMatrix*w;
#ifdef OUTLINE
vec2 n=normalize((projectionMatrix*viewMatrix*vec4(vN,0.)).xy+1e-5); p.xy+=n*vec2(1./uAsp,1.)*(uSoft>.07?1.1:uSoft>.05?.55:1.)*min(max(uOut*p.w,.0015*projectionMatrix[1][1]),.0052*projectionMatrix[1][1]); vec4 q=viewMatrix*w; q.z-=.009*-q.z*uBias; q=projectionMatrix*q; p.z=q.z/q.w*p.w;
#endif
#ifdef DECAL
mat3 hm=mat3(modelMatrix);
#ifdef USE_SKINNING
hm=hm*mat3(skinMatrix);
#endif
vD=(cameraPosition-w.xyz)*hm; // bakış yönü, başın kendi ekseninde
vec4 q=viewMatrix*w; q.z+=.0075; q=projectionMatrix*q; p.z=q.z/q.w*p.w;
#endif
gl_Position=p; }`;
  const FS = `varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying vec3 vW; varying vec3 vP; uniform float uFab; uniform vec3 uC,uS,uL,uLC,uAmb,uRim,uH0,uH1,uH2,uHS; uniform vec2 uOff; uniform float uKind,uTone,uGlow,uIr,uAl,uLin,uSoft; uniform vec3 uI0,uI1,uC2,uS2,uC3,uS3,uC4,uNo,uNg; uniform float uPat; uniform vec2 uPs; uniform vec3 uGz; uniform sampler2D uMap; varying float vK; varying float vT;
#ifdef DECAL
varying vec3 vD; uniform vec4 uMo;
// ağız içi: yüzeydeki noktadan içeri ışın gider; önce kavisli üst dişler, sonra dil, en arkada karanlık boşluk (metre)
vec3 agizIci(vec2 c,vec3 r,float gol){ vec2 p=vec2((c.x-.5)*.072,(1.-c.y)*.054); vec2 e=r.xy/max(-r.z,.25); vec3 o;
 vec2 b=p+e*.024; float ic=length((b-vec2(0.,.026))/vec2(.017,.015)); o=mix(vec3(.42,.075,.13),vec3(.13,.022,.055),smoothstep(.15,1.15,ic));
 if(uMo.y>0.){ vec3 ce=vec3(0.,uMo.y-.0050,-.0125),ra=vec3(.0112,.0078,.0105),q0=(vec3(p,0.)-ce)/ra,qd=vec3(e,-1.)/ra; float A=dot(qd,qd),B=dot(q0,qd),C=dot(q0,q0)-1.,D=B*B-A*C; float t=(-B-sqrt(max(D,0.)))/A; vec3 n=q0+qd*t; float kd=smoothstep(0.,.12*A,D); vec3 dil=mix(vec3(.60,.20,.25),vec3(.95,.50,.49),smoothstep(-.25,.75,n.y*.65+n.z*.55)); dil*=1.-.16*exp(-pow(n.x*7.,2.))*step(0.,n.z); o=mix(o,dil,kd); }
 if(uMo.x>0.){ vec2 h=p+e*.0030; h=p+e*(.0030+9.*h.x*h.x); float al=uMo.x+4.*h.x*h.x; float fw=fwidth(h.y)+1e-5; float m=smoothstep(al-fw,al+fw,h.y); float kal=smoothstep(al-.0011-fw,al-.0011+fw,h.y); o*=1.-.45*smoothstep(al-.0045,al,h.y); o=mix(o,vec3(.78,.70,.74),kal*(1.-m)); vec3 di=vec3(1.,.985,.965)*mix(1.,.72,smoothstep(.0060,.0135,abs(h.x))); o=mix(o,di,m); }
 return o*mix(.74,1.,gol); }
#endif
// kumaş: duruş pozundaki konumdan hesaplanır, hareket edince kaymaz; piksele sığmayan sıklıkta kendiliğinden söner
float rs(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float gur(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(rs(i),rs(i+vec3(1,0,0)),f.x),mix(rs(i+vec3(0,1,0)),rs(i+vec3(1,1,0)),f.x),f.y),mix(mix(rs(i+vec3(0,0,1)),rs(i+vec3(1,0,1)),f.x),mix(rs(i+vec3(0,1,1)),rs(i+vec3(1,1,1)),f.x),f.y),f.z); }
float dal(float c,float f){ return cos(6.2832*c)*(1.-smoothstep(.14,.36,f)); }
float cz(float x,float w){ float f=fwidth(x)+1e-6; return (1.-smoothstep(w,w+f*1.2,abs(x)))*min(1.,w*2.4/f); }
// forma dokusu: ince örgü ve hafif düzensizlik
void kumas(inout float d,inout vec3 m){ vec3 p=vP; float n=gur(p*24.)*.6+gur(p*66.)*.4-.5,f=(fwidth(p.x)+fwidth(p.y))/.0042; d+=n*.06; m*=1.+n*.05+.07*dal(p.y/.0042,f)*dal((p.x+p.z)/.0042,f); }
// takım deseni: 1 çubuklu, 2 enine çizgili, 3 çapraz kuşak
// numara kumaşa basılıdır: uNo sırtın, uNg göğsün (yarı genişlik, alt, üst) alanı
vec2 numara(){ vec3 n=vP.z<0.?uNo:uNg; vec2 u=vec2(vP.x/n.x*.5+.5,(n.z-vP.y)/(n.z-n.y)); if(u.x<.01||u.x>.99||u.y<.01||u.y>.99)return vec2(0.); u.x=vP.z<0.?.5-u.x*.5:.5+u.x*.5; return texture2D(uMap,u,-.5).ra; }
float desen(){ vec3 p=vP; float x=uPat<1.5?abs(fract(p.x/uPs.x+.5)-.5)*uPs.x-uPs.x*.25:uPat<2.5?abs(fract((p.y-uPs.y)/(uPs.x*1.15)+.5)-.5)*uPs.x*1.15-uPs.x*.29:abs((p.y-uPs.y)-p.x*1.05)*.69-.036; float w=fwidth(x)+.0004; return 1.-smoothstep(-w,w,x); }
void main(){
#ifdef OUTLINE
vec3 o=uS*(uAmb+uLC*.35)*(uSoft>.07?.10:uSoft>.05?.22:.30); if(uLin>0.)o=pow(o,vec3(2.2))*uLin; gl_FragColor=vec4(o,1.); return;
#endif
vec3 N=normalize(vN),V=normalize(vV); if(!gl_FrontFacing)N=-N; float d=dot(N,uL)*.5+.5-(1.-vK)*2.; float a=1.; vec3 base=uC,sh=uS; float hi=0.; if(uPat>.5){ float k=desen(); base=mix(base,uC2,k); sh=mix(sh,uS2,k); } if(uNo.x>0.){ vec2 k=numara(); base=mix(base,mix(uC4,uC3,k.x),k.y); sh=mix(sh,mix(uC4*.6,uS3,k.x),k.y); } if(uFab>.5){ vec3 m=vec3(1.); kumas(d,m); base*=m; sh*=m; }
if(uKind>.5&&uKind<1.5){ vec2 du=vec2(0.);
#ifdef DECAL
vec3 R=-normalize(vD);
if(uMo.w<.5){ vec2 g=vUv*vec2(4096.,3072.); g=vec2(abs(g.x-512.)-uGz.x,g.y-414.)/uGz.yz; if(vUv.y+uOff.y<.5)du=clamp(R.xy/max(-R.z,.3),-1.,1.)*vec2(1.,-1.)*.0020/vec2(.624,.468)*(1.-smoothstep(.74,1.20,length(g))); } // iris, kirpiğin gerisinde kayar
#endif
vec4 t=texture2D(uMap,vUv+uOff+du); a=t.a; if(a<.01)discard; base=t.rgb;
#ifdef DECAL
if(uMo.w>.5){ vec2 mu=vUv+uOff+vec2(0.,.5); float mk=texture2D(uMap,mu).a; if(mk>.003){ float gol=texture2D(uMap,mu-vec2(.0,.0075),2.).a*texture2D(uMap,mu-vec2(.003,.003),2.).a; base=mix(base,agizIci(vUv*4.,R,smoothstep(.1,1.,gol)),mk); a=max(a,mk); } }
#endif
if(uIr>.5){ float mx=max(base.r,max(base.g,base.b)),mn=min(base.r,min(base.g,base.b)),q=smoothstep(.10,.28,(mx-mn)/(mx+.001))*smoothstep(.05,.14,mx)*smoothstep(.85,.97,a)*step(vUv.y+uOff.y,.5); base=mix(base,mix(uI0,uI1,smoothstep(.05,.75,base.g))*(.55+.5*mx)*smoothstep(.02,.50,mx),q); } sh=base*vec3(.90,.78,.82); }
if(uKind>1.5&&uKind<2.5){ vec4 t=texture2D(uMap,vUv); base=t.r<.5?mix(uH0,uH1,t.r*2.):mix(uH1,uH2,t.r*2.-1.); base*=.66+.62*t.b; sh=base*vec3(.54,.47,.62); vec3 H=normalize(uL+V); hi=t.g*smoothstep(.15,.75,1.-abs(dot(N,V)-.62)*1.6)*smoothstep(.30,.55,d); }
float w=(uSoft>.07?.085:uSoft)+fwidth(d),es=uSoft>.07?.60:.46; float k=smoothstep(es-w,es+w,d); float k2=smoothstep(.24-w,.24+w,d);
vec3 c=mix(mix(sh*.80,sh,k2),base,k)*(uAmb+uLC*mix(uSoft>.07?.82:.55,1.,k));
if(uSoft>.07)c*=mix(vec3(.985,.955,.95),vec3(1.),smoothstep(.55,.90,d)); // tende geniş, yumuşak ara ton: yanak ve çene yuvarlak görünür
if(uSoft>.07)c+=base*vec3(.02,-.004,-.004)*2.*k*(1.-k);
if(uSoft>.07){ float tn=clamp((.5-vT)*2.,0.,1.); c*=mix(vec3(1.),vec3(.83,.655,.625),tn*mix(.55,1.,k)); c+=uLC*vec3(.105,.095,.085)*max(vT-.5,0.)*2.*k; } // çizer gölgesi: önden ışıkta da kalır
if(uKind>1.5&&uKind<2.5)c=mix(c,uHS*(uAmb+uLC),hi*.85);
if(uKind>2.5&&uKind<3.5){ float s=pow(max(dot(N,normalize(uL+V)),0.),40.); c+=uLC*smoothstep(.2,.5,s)*.6; c*=.75+.5*smoothstep(-.3,.6,N.y); }
if(uKind<.5&&uSoft<.07)c*=mix(vec3(.90,.885,.93),vec3(1.),smoothstep(.62-w,.62+w,d)); // kumaşta ikinci, açık gölge
if(uKind<.5&&uTone>0.){ float s=max(dot(N,normalize(uL+V)),0.); c+=uLC*smoothstep(.90,.97,s)*uTone; }
float f=pow(1.-max(dot(N,V),0.),3.2)*smoothstep(-.35,.5,dot(N,normalize(vec3(-uL.x,.35,-abs(uL.z)*.6)))+.45); c+=uRim*smoothstep(.22,.55,f)*(uKind>.5&&uKind<1.5?0.:uKind>1.5&&uKind<2.5?.07:uSoft>.07?.14:.5);
c+=base*uGlow; if(uLin>0.)c=pow(max(c,0.),vec3(2.2))*uLin; gl_FragColor=vec4(c,a*uAl); }`;
  const EYE = { open: 0, half: 1, closed: 2, happy: 3, wink: 4, wide: 5, focus: 6, soft: 7 }, MOUTH = { smile: 0, a: 1, i: 2, u: 3, e: 4, o: 5, grin: 6, rest: 7 };
  const IC = { 1: [180, 262], 2: [206, 0], 3: [0, 0], 4: [188, 250], 5: [0, 256], 6: [198, 264] }; // ağız içi: üst dişin alt kenarı, dilin tepesi (hücre pikseli)
  const YUM = { index: 0.70, middle: 0.95, ring: 1.12, little: 1.26 }; // gevşek el: serçeye doğru daha kıvrık
  function mix(a, b, k) { if (k <= 0) return a; if (k >= 1) return b; const o = {}; for (const n of new Set([...Object.keys(a), ...Object.keys(b)])) { const x = a[n], y = b[n]; if (Array.isArray(x) || Array.isArray(y)) { const X = x || [], Y = y || [], L = Math.max(X.length, Y.length); o[n] = Array.from({ length: L }, (_, i) => (X[i] || 0) * (1 - k) + (Y[i] || 0) * k); } else if (n === 'fist') o.fist = { L: x.L * (1 - k) + y.L * k, R: x.R * (1 - k) + y.R * k }; else o[n] = k < 0.5 ? x : y; } return o; }
  // geometri bir kez kurulur, aynı karakteri seçen herkes paylaşır
  function parse(D) {
    const T = window.THREE, buf = D.buf, geo = D.geo || (D.geo = []); let gi = 0; const d = new DataView(buf), jl = d.getUint32(12, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl))), off = 28 + jl, C = { 5120: Int8Array, 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
  const arr = (i) => { const a = J.accessors[i], v = J.bufferViews[a.bufferView], K = C[a.componentType], n = v.byteStride ? v.byteStride / K.BYTES_PER_ELEMENT : N[a.type]; return { a: new K(buf, off + (v.byteOffset || 0) + (a.byteOffset || 0), a.count * n), n, z: !!a.normalized }; }, at = (i) => { const x = arr(i); return new T.BufferAttribute(x.a, x.n, x.z); };
  const joints = new Set(J.skins.flatMap((s) => s.joints)), M = {}, nodes = J.nodes.map((n, i) => { let o; if (n.mesh !== undefined) { o = new T.Group(); for (const p of J.meshes[n.mesh].primitives) { let g = geo[gi]; if (!g) { g = geo[gi] = new T.BufferGeometry(); const A = p.attributes; g.setAttribute('position', at(A.POSITION)); g.setAttribute('normal', at(A.NORMAL)); if (A.TEXCOORD_0 !== undefined) g.setAttribute('uv', at(A.TEXCOORD_0)); if (A.COLOR_0 !== undefined) g.setAttribute('color', at(A.COLOR_0)); g.setAttribute('skinIndex', at(A.JOINTS_0)); g.setAttribute('skinWeight', at(A.WEIGHTS_0)); g.setIndex(at(p.indices)); } gi++; const nm = J.materials[p.material].name, m = new SkinnedMesh(g, (M[nm] ||= new T.MeshBasicMaterial({ name: nm }))); m.skin = n.skin; o.add(m); } } else o = joints.has(i) ? new Bone() : new T.Group(); o.name = n.name || ''; if (n.translation) o.position.fromArray(n.translation); if (n.rotation) o.quaternion.fromArray(n.rotation); if (n.scale) o.scale.fromArray(n.scale); return o; });
  J.nodes.forEach((n, i) => (n.children || []).forEach((c) => nodes[i].add(nodes[c]))); const root = new T.Group(); for (const i of J.scenes[J.scene || 0].nodes) root.add(nodes[i]); root.updateMatrixWorld(true);
  const sk = J.skins.map((s) => { const b = arr(s.inverseBindMatrices).a; return new Skeleton(s.joints.map((j) => nodes[j]), s.joints.map((_, i) => new T.Matrix4().fromArray(b, i * 16))); }); root.traverse((o) => { if (o.isSkinnedMesh) o.bind(sk[o.skin], new T.Matrix4()); }); return { scene: root };
  }
  const DATA = {}, sn = Math.sin, cs = Math.cos, PI = Math.PI, ease = (x) => x * x * (3 - 2 * x), cl = K.clamp;
  const rgb = (h) => { const n = parseInt(String(h).slice(1), 16); return new T.Color().setRGB((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); }; // gölgelendirici sRGB ile çalışır, çıkışta doğrusala çevirir
  async function fetchStar(c) {
    const img = async (f) => { const im = new Image(); im.src = ROOT + c.id + '-' + f + '.webp'; await im.decode(); const t = new T.CanvasTexture(im); t.flipY = false; t.anisotropy = 8; return t; };
    const [buf, goz, agiz, sac] = await Promise.all([fetch(ROOT + c.id + '.glb').then((r) => { if (!r.ok) throw new Error(c.id + ' ' + r.status); return r.arrayBuffer(); }), img('goz'), img('agiz'), img('sac')]);
    return { buf, tex: { goz, agiz, hair: sac } };
  }
  /** Sırtta büyük, göğüste küçük numara ve yıldız arması. */
  function numberTex(n, edge) {
    return K.canvasTex(512, 256, (g) => {
      g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineJoin = 'round'; const wr = (x, y, w, l) => { if (edge) { g.lineWidth = l; g.strokeText(n, x, y, w); } g.fillText(n, x, y, w); }; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 236px Geist, Arial, sans-serif'; wr(128, 138, 226, 24);
      g.save(); g.translate(330, 136); g.scale(0.4, 1); g.font = '800 226px Geist, Arial, sans-serif'; wr(0, 0, 260, 26); g.restore();
      g.save(); g.translate(448, 132); g.scale(0.4, 1); g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * PI / 5 - PI / 2, r = i % 2 ? 38 : 88; g[i ? 'lineTo' : 'moveTo'](cs(a) * r, sn(a) * r); } g.closePath(); if (edge) { g.lineWidth = 26; g.stroke(); } g.fill(); g.restore();
    });
  }

  // ------------------------------------------------------------------ duruşlar (açılar derece, x eksi: öne; ayaklar yere göre metre)
  const P0 = {
    idle(t, A) { const s = sn(t * 0.9), b = sn(t * 2.1); return { hip: [0.012 * s, -0.022, 0], hips: [2, 3 * s, 1.5 * s], spine: [3 + b, -2 * s, -2 * s], chest: [-1 - b, -1.5 * s, 0], neck: [1, 1.5 * s, 0], head: [1, 7 * sn(t * 0.43), -1.5 * s], upperArmL: [2, 0, 6 - A + b], upperArmR: [2, 0, A - 6 - b], lowerArmL: [-34, 0, 6], lowerArmR: [-34, 0, -6], footLAt: [0.050, 0, 0.02, 14], footRAt: [-0.050, 0, -0.02, -14], fist: { L: 0.38, R: 0.38 } }; },
    run(p, f, A) {
      const s = sn(p), foot = (q, d) => { const z = sn(q), up = Math.max(0, cs(q + 0.55)), a = 0.25 + 0.20 * f; return [d * -0.028, (0.10 + 0.20 * f) * up + 0.02 * f, z * a - 0.05 * f - 0.05 * up, 0, 58 * Math.max(0, cs(q + 1.15)) + 26 * Math.max(0, -z) - 16 * Math.max(0, z)]; };
      return { hip: [0, -0.045 + 0.034 * Math.abs(cs(p)), 0.01], hips: [5 + 4 * f, 9 * -s, 0], spine: [5 + 6 * f, 8 * s, 0], chest: [3 + 3 * f, 9 * s, 0], neck: [-4 - 4 * f, -4 * s, 0], head: [-5 - 5 * f, -5 * s, 0], upperArmL: [10 + (34 + 16 * f) * s, 0, 4 - A], upperArmR: [10 - (34 + 16 * f) * s, 0, A - 4], lowerArmL: [-84 + 20 * s, -8, 0], lowerArmR: [-84 - 20 * s, 8, 0], footLAt: foot(p, 1), footRAt: foot(p + PI, -1), fist: { L: 0.72, R: 0.72 } };
    },
    slide: { hip: [0, -0.655, -0.20], hips: [-46, 0, 6], spine: [10, 0, 4], chest: [14, 0, 0], neck: [10, 0, 0], head: [12, 0, 0], upperArmL: [34, 0, 34], upperArmR: [48, 0, 6], lowerArmL: [-24, 0, 0], lowerArmR: [-14, 0, 0], footLAt: [0.02, 0.03, 0.56, 6, -58], footRAt: [-0.02, 0.05, 0.12, -14, -10], fist: { L: 0.2, R: 0.1 } },
    stun(t) { const s = sn(t * 7), c = cs(t * 5); return { hip: [0.03 * s, -0.05, 0], hips: [0, 0, 5 * s], spine: [12, 5 * c, 6 * s], chest: [6, 0, 4 * s], neck: [8, 0, 0], head: [12, 8 * c, 14 * s], upperArmL: [-14, 0, 6], upperArmR: [-14, 0, -6], lowerArmL: [-24, 0, 0], lowerArmR: [-24, 0, 0], footLAt: [0.09, 0, 0.05, 16], footRAt: [-0.09, 0, -0.06, -18], fist: { L: 0.15, R: 0.15 } }; },
    cheer(t, A) { const h = Math.abs(sn(t * 5.2)), s = sn(t * 5.2); return { hip: [0, -0.05 + 0.03 * h, 0], hips: [0, 6 * s, 0], spine: [-3, -4 * s, 0], chest: [-9, 0, 0], neck: [-3, 0, 0], head: [-9, 0, 5 * s], shoulderL: [0, 0, 12], shoulderR: [0, 0, -12], upperArmL: [-18, 0, 84 + 12 * s], upperArmR: [-18, 0, -84 + 12 * s], lowerArmL: [-16, 0, 24], lowerArmR: [-16, 0, -24], footLAt: [0.05, 0.02 * h, 0, 14, 28 * h], footRAt: [-0.05, 0.02 * h, 0, -14, 28 * h], fist: { L: 0.95, R: 0.95 } }; },
    // vuruş: u 0-1; bacak geriye açılır, içinden geçer, karşı kol dengeler
    kick(u) { const w = u < 0.24 ? -ease(u / 0.24) : u < 0.52 ? -1 + 2 * ease((u - 0.24) / 0.28) : 1 - ease((u - 0.52) / 0.48), f = Math.max(0, w), b = Math.max(0, -w); return { hip: [0.03, -0.055, 0.02 + 0.05 * f], hips: [-10 * f + 6 * b, 22 * w, -4], spine: [6 + 6 * f, -10 * w, 3], chest: [8 * f - 4 * b, -16 * w, 0], neck: [6, 0, 0], head: [6, -4 * w, 0], upperArmL: [30 * b - 62 * f, 0, 30], upperArmR: [-24 * b + 40 * f, 0, -18], lowerArmL: [-26, 0, 0], lowerArmR: [-34, 0, 0], footLAt: [-0.02, 0, 0.03, 10], footRAt: [0.02 * f, 0.24 * b + 0.38 * f, 0.74 * f - 0.40 * b, 0, 62 * b + 14 * f], fist: { L: 0.3, R: 0.4 } }; },
    volley(u) { const w = sn(u * PI); return { hip: [0, -0.02, 0], hips: [-16 * w, 26 * w, -10 * w], spine: [10 * w, -8, 0], chest: [6, -14 * w, 0], head: [8, 0, 0], upperArmL: [-40 * w, 0, 46 * w], upperArmR: [34 * w, 0, -40 * w], lowerArmL: [-20, 0, 0], lowerArmR: [-20, 0, 0], footLAt: [0, 0.10 * w, -0.16 * w, 0, 44 * w], footRAt: [0, 0.62 * w, 0.76 * w, 0, 14], fist: { L: 0.2, R: 0.2 } }; },
    bicycle(u) { const w = sn(u * PI), k = cl((u - 0.24) / 0.3, 0, 1), r = sn(k * PI * 0.5) * w; return { hip: [0, 0, 0], hips: [-6 * w, 0, 0], spine: [16 * w, 0, 0], chest: [10 * w, 0, 0], head: [16 * w, 0, 0], upperArmL: [10, 0, 52 * w], upperArmR: [10, 0, -52 * w], lowerArmL: [-22, 0, 0], lowerArmR: [-22, 0, 0], footLAt: [0.03, 0.34 * w * (1 - 0.5 * k), 0.32 * w * (1 - 1.3 * k), 0, 26], footRAt: [-0.02, 0.10 * w + 0.52 * r, 0.10 * w + 0.52 * r, 0, 30], fist: { L: 0.1, R: 0.1 } }; },
    tuck(w, A) { return { hip: [0, -0.10 * (1 - w), 0], hips: [6 * w, 0, 0], spine: [22 * w, 0, 0], chest: [14 * w, 0, 0], head: [10 * w - 6, 0, 0], shoulderL: [0, 0, 10], shoulderR: [0, 0, -10], upperArmL: [-26 - 40 * w, 0, 100 - 92 * w], upperArmR: [-26 - 40 * w, 0, -100 + 92 * w], lowerArmL: [-12 - 50 * w, 0, 0], lowerArmR: [-12 - 50 * w, 0, 0], footLAt: [0.04, 0.50 * w, 0.22 * w, 8, 26 * w], footRAt: [-0.04, 0.50 * w, 0.22 * w, -8, 26 * w], fist: { L: 0.3, R: 0.3 } }; },
    knees(t, k) { const s = sn(t * 3) * 2; return { hip: [0, k, 0.05], hips: [-12, 0, 0], spine: [-10 + s, 0, 0], chest: [-14, 0, 0], neck: [-8, 0, 0], head: [-18 - s, 0, 0], shoulderL: [0, 0, 8], shoulderR: [0, 0, -8], upperArmL: [8, 0, 58 + s], upperArmR: [8, 0, -58 - s], lowerArmL: [-10, 0, 8], lowerArmR: [-10, 0, -8], footLAt: [0.06, -0.012, -0.36, 4, 78], footRAt: [-0.06, -0.012, -0.36, -4, 78], fist: { L: 0.98, R: 0.98 } }; },
    plane(p) { return { ...P0.run(p, 0.25, 0), chest: [8, 0, 0], head: [-10, 0, 0], shoulderL: [0, 0, 4], shoulderR: [0, 0, -4], upperArmL: [8, 0, 50], upperArmR: [8, 0, -50], lowerArmL: [0, 0, 0], lowerArmR: [0, 0, 0], handL: [0, 0, 0], handR: [0, 0, 0], fist: { L: 0.02, R: 0.02 } }; },
    dance(t) { const b = t * 2.1, a = sn(PI * b), p = Math.pow(0.5 + 0.5 * cs(2 * PI * b), 1.6), l = Math.max(0, a), r = Math.max(0, -a), up = Math.floor(b / 4) % 2; return { hip: [0.06 * a, -0.05 - 0.03 * p, 0], hips: [3, 12 * a, 6 * a], spine: [4, -8 * a, -6 * a], chest: [2 - 6 * p, -8 * a, -3 * a], neck: [0, 4 * a, 0], head: [-3 + 7 * p, 6 * a, 6 * a], shoulderL: [0, 0, 6 * p], shoulderR: [0, 0, -6 * p], upperArmL: up ? [-24, 0, 82 + 14 * a] : [-24 - 32 * a, 0, -10], upperArmR: up ? [-24, 0, -82 + 14 * a] : [-24 + 32 * a, 0, 10], lowerArmL: up ? [-22, 0, 24] : [-92 + 14 * a, -12, 0], lowerArmR: up ? [-22, 0, -24] : [-92 - 14 * a, 12, 0], footLAt: [0.07, 0.10 * r, 0, 14, 40 * r], footRAt: [-0.07, 0.10 * l, 0, -14, 40 * l], fist: { L: up ? 0.1 : 0.6, R: up ? 0.1 : 0.6 } }; }
  };

  class Star {
    /** o: { shirt, shirt2, shorts, sock, number, pattern, band, sun (Vector3), outline } */
    constructor(look, D, o) {
      const c = this.c = STARS[look], g = this.g = new T.Group(), body = this.body = new T.Group(), s = parse(D).scene; this.root = s; g.add(body); body.add(s); s.rotation.y = PI / 2; s.scale.setScalar(c.scale); this.bones = {}; this.m = {}; this.outs = [];
      const U = this.u = { uL: { value: o.sun.clone() }, uLC: { value: new T.Color(0.58, 0.52, 0.45) }, uAmb: { value: new T.Color(0.385, 0.395, 0.465) }, uRim: { value: new T.Color(0.70, 0.52, 0.42) }, uOut: { value: 0.0042 }, uAsp: { value: 1 }, uBias: { value: 1 }, uLin: { value: 1 }, uGz: { value: new T.Vector3(...c.gz) }, uPs: { value: new T.Vector2(...c.ps) } };
      const V = (x) => ({ value: x }), C = () => V(new T.Color()), kinds = { goz: 1, agiz: 1, hair: 2 }, outs = [];
      const mk = (n) => { const kind = kinds[n] || 0, flat = kind === 1; return (this.m[n] = new T.ShaderMaterial(Object.assign({ vertexShader: VS, fragmentShader: FS, side: T.DoubleSide, vertexColors: n === 'ten', uniforms: Object.assign({}, U, { uC: C(), uS: C(), uC2: C(), uS2: C(), uC3: C(), uS3: C(), uC4: C(), uNo: V(new T.Vector3()), uNg: V(new T.Vector3()), uH0: C(), uH1: C(), uH2: C(), uHS: C(), uI0: C(), uI1: C(), uOff: V(new T.Vector2()), uKind: V(kind), uTone: V(n === 'krampon' ? 0.12 : 0), uFab: V({ forma: 1, sort: 1, corap: 1 }[n] || 0), uPat: V(0), uSoft: V(n === 'ten' ? 0.085 : n === 'hair' ? 0.06 : 0.045), uGlow: V(0), uIr: V(0), uAl: V(1), uMo: V(new T.Vector4(0, 0, 0, n === 'agiz' ? 1 : 0)), uMap: V(D.tex[n] || null) }) }, flat ? { transparent: true, depthWrite: false, side: T.FrontSide } : {}, kind === 1 ? { defines: { DECAL: 1 } } : {}))); };
      s.traverse((q) => { if (q.isBone) this.bones[q.name] = q; if (!q.isMesh) return; const n = q.material.name; q.name = n; q.material = this.m[n] || mk(n); if (kinds[n] === 1) q.renderOrder = 2; else q.castShadow = true; if (n === 'bant') { q.visible = Boolean(o.band); return; } if (o.outline && /^(ten|forma|sort|hair|corap|krampon)$/.test(n)) outs.push(q); });
      for (const q of outs) { const k = new SkinnedMesh(q.geometry, new T.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, defines: { OUTLINE: 1 }, uniforms: q.material.uniforms, side: T.BackSide })); k.bind(q.skeleton, q.bindMatrix); q.parent.add(k); this.outs.push(k); }
      const set = (n, h, k, to = 'uC', st = 'uS') => { const m = this.m[n]; if (!m) return; const a = rgb(h); a.r = Math.max(a.r, 0.10); a.g = Math.max(a.g, 0.10); a.b = Math.max(a.b, 0.115); m.uniforms[to].value.copy(a); m.uniforms[st].value.setRGB(a.r * k[0], a.g * k[1], a.b * k[2]); }, cloth = [0.60, 0.55, 0.68], pale = [0.74, 0.71, 0.82];
      set('ten', c.skin, [0.89, 0.775, 0.77]); set('forma', o.shirt, cloth); set('forma', o.shirt2 || '#ffffff', pale, 'uC2', 'uS2'); set('serit', o.shirt2 || '#ffffff', pale); set('sort', o.shorts, cloth); set('corap', o.sock, cloth); set('krampon', c.shoe, [0.5, 0.48, 0.62]); set('beyaz', '#f4f2ee', pale); set('taban', '#e3e6ec', pale); set('siyah', '#1d1b22', cloth); set('tutam', c.tuft, cloth); set('bant', '#fbbf24', cloth); set('forma', o.pattern ? '#ffffff' : o.shirt2 || '#ffffff', pale, 'uC3', 'uS3'); set('hair', c.hair[0], [0.6, 0.6, 0.6]);
      this.m.forma.uniforms.uPat.value = { stripes: 1, hoops: 2, sash: 3 }[o.pattern] || 0; ['uH0', 'uH1', 'uH2', 'uHS'].forEach((k, i) => this.m.hair.uniforms[k].value.copy(rgb(c.hair[i]))); this.num = numberTex(String(o.number), Boolean(o.pattern)); this.num.flipY = false; const F = this.m.forma.uniforms; F.uMap.value = this.num; F.uNo.value.set(...c.no); F.uNg.value.set(...c.ng); F.uC4.value.copy(rgb('#17181d'));
      s.updateMatrixWorld(true); this.setup(); this.s = { speed: 0 }; Object.assign(this, { ph: Math.random() * 6, t: Math.random() * 9, run: 0, sl: 0, ch: 0, su: 0, k: 0, ck: 0, bl: 2 }); this.eyes('open'); this.mouth('smile'); this.apply(P0.idle(0, c.arm));
    }
    cell(n, i) { const m = this.m[n]; m.uniforms.uOff.value.set((i % 4) * 0.25, (i >> 2) * 0.25); if (n === 'agiz') { const y = (p) => (p ? (384 - p) * 0.000140625 : 0), a = IC[i] || [0, 0]; m.uniforms.uMo.value.set(y(a[0]), y(a[1]), 0, 1); } }
    eyes(k) { this.cell('goz', EYE[k]); } mouth(k) { this.cell('agiz', MOUTH[k]); }
    setup() {
      this.T = T; const inv = this.root.matrixWorld.clone().invert(), R = this.R = {}; for (const n in this.bones) { const b = this.bones[n], p = new T.Vector3(), q = new T.Quaternion(); inv.clone().multiply(b.matrixWorld).decompose(p, q, new T.Vector3()); R[n] = { p, q, l: b.quaternion.clone(), lp: b.position.clone(), par: b.parent && b.parent.isBone ? b.parent.name : null }; }
      this._e = new T.Euler(); this._q = new T.Quaternion(); this._q2 = new T.Quaternion(); this._v = Array.from({ length: 10 }, () => new T.Vector3());
      this.springs = this.c.chains.map((names, c) => names.map((n, i) => { const nx = names[i + 1], tip = nx ? R[nx].p.clone() : R[n].p.clone().multiplyScalar(1.9).addScaledVector(R[names[i - 1]].p, -0.9); return { n, rest: tip.clone().sub(R[n].p).normalize(), len: Math.max(0.02, tip.distanceTo(R[n].p)), cur: null, prev: null, k: (c ? 60 : 30) * (1 - 0.55 * i / names.length), d: c ? 16 : 12, g: c ? 3 : 9, col: !c }; }));
    }
  rot(n, x = 0, y = 0, z = 0) { const r = this.R[n]; if (!r) return; const P = r.par ? this.R[r.par].q : null, k = Math.PI / 180; this._q.setFromEuler(this._e.set(x * k, y * k, z * k, 'YZX')); const b = this.bones[n]; if (P) b.quaternion.copy(this._q2.copy(P).invert()).multiply(this._q).multiply(P).multiply(r.l); else b.quaternion.copy(this._q).multiply(r.l); }
  apply(p) {
    for (const n in this.R) if (!/^(kuyruk|sacYan|etek)/.test(n)) this.rot(n, ...(p[n] || [0, 0, 0])); const h = p.hip || [0, 0, 0], H = this.bones.hips; H.position.copy(this.R.hips.lp); if (H.parent) { const v = this._v[0].set(h[0], h[1], h[2]); H.position.add(v); }
    for (const s of ['L', 'R']) { const c = (p.fist && p.fist[s]) ?? 0.25, sg = s === 'L' ? 1 : -1, pt = p.point && p.point[s], vs = p.peace && p.peace[s]; for (const f of ['index', 'middle', 'ring', 'little']) for (let k = 1; k <= 3; k++) { const open = (pt && f === 'index') || (vs && (f === 'index' || f === 'middle')); const a = open ? -11 : (vs || pt ? 1 : Math.min(1, c * YUM[f])) * (k === 1 ? 72 : k === 2 ? 92 : 60); this.curl(`${f}${k}${s}`, a, s, 0, vs && open && k === 1 ? (f === 'index' ? 13 : -11) : 0); } for (let k = 1; k <= 3; k++) this.curl(`thumb${k}${s}`, ((vs || pt) ? 0.9 : c) * (k === 1 ? 40 : 38), s, 1); }
    this.root.updateMatrixWorld(true); for (const s of ['L', 'R']) this.leg(s, p['foot' + s + 'At'] || [0, 0, 0, 0]);
  }
  curl(n, deg, s, th, ac = 0) { const r = this.R[n]; if (!r) return; const T = this.T, h = this.R['hand' + s], f = this.R['middle1' + s], a = this._v[1].copy(f.p).sub(h.p).normalize(), side = this._v[2].set(0, 0, 1).addScaledVector(a, -a.z).normalize(); const sg = s === 'L' ? -1 : 1; let ax = side; if (th) ax = this._v[3].copy(side).multiplyScalar(0.55).addScaledVector(a, -1).normalize(); this._q.setFromAxisAngle(ax, sg * deg * Math.PI / 180); if (ac) this._q.premultiply(this._q2.setFromAxisAngle(this._v[3].crossVectors(a, side).normalize(), ac * Math.PI / 180)); const P = this.R[r.par].q; this.bones[n].quaternion.copy(this._q2.copy(P).invert()).multiply(this._q).multiply(P).multiply(r.l); }
  wq(n, q) { const b = this.bones[n]; b.parent.getWorldQuaternion(this._q2); b.quaternion.copy(this._q2.invert()).multiply(q); b.updateMatrixWorld(true); }
  leg(s, at) {
    const T = this.T, [v0, v1, v2, v3, v4, v5] = this._v, U = 'upperLeg' + s, L = 'lowerLeg' + s, F = 'foot' + s, R = this.R, rq = this.root.getWorldQuaternion(new T.Quaternion()), rs = this.root.getWorldScale(new T.Vector3()).x; const A = this.bones[U].getWorldPosition(new T.Vector3()), tg = this.root.localToWorld(new T.Vector3(R[F].p.x + at[0], R[F].p.y + at[1], R[F].p.z + at[2])), l1 = R[L].p.distanceTo(R[U].p) * rs, l2 = R[F].p.distanceTo(R[L].p) * rs; const d = tg.clone().sub(A); let D = d.length(); D = Math.min(D, (l1 + l2) * 0.9995); d.normalize(); const yaw = (at[3] || 0) * Math.PI / 180, pole = new T.Vector3(Math.sin(yaw * 0.8) + (s === 'L' ? 0.10 : -0.10), 0, Math.cos(yaw * 0.8)).applyQuaternion(rq); pole.addScaledVector(d, -pole.dot(d)).normalize(); const ca = (l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), sa = Math.sqrt(Math.max(0, 1 - ca * ca)), K = A.clone().addScaledVector(d, l1 * ca).addScaledVector(pole, l1 * sa), E = A.clone().addScaledVector(d, D);
    const aim = (n, from, to, a, b) => { const rd = R[b].p.clone().sub(R[a].p).normalize(), nd = to.clone().sub(from).normalize(), rx = new T.Vector3(1, 0, 0), nx = new T.Vector3().crossVectors(nd, pole).normalize().multiplyScalar(-1); const m = (y, x) => { const z = new T.Vector3().crossVectors(x, y).normalize(), xx = new T.Vector3().crossVectors(y, z).normalize(); return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(xx, y, z)); }; const q = m(nd, nx).multiply(m(rd, new T.Vector3().crossVectors(rd, new T.Vector3(0, 0, 1)).normalize().multiplyScalar(-1)).invert()); this.wq(n, q.multiply(R[n].q)); };
    aim(U, A, K, U, L); aim(L, K, E, L, F); const q = rq.clone().multiply(new T.Quaternion().setFromEuler(new T.Euler((at[4] || 0) * Math.PI / 180, yaw, 0, 'YXZ'))); this.wq(F, q.multiply(R[F].q)); if (at[4]) this.rot('toes' + s, -at[4] * 0.8); else this.rot('toes' + s);
  }
    /** Saç yayları: at kuyruğu koşarken savrulur, sırta girmez. */
    physics(dt) {
      if (!this.springs.length) return; const n = Math.max(1, Math.ceil(dt / 0.0125)), h = dt / n, s = this.c.scale, w = (b) => this.bones[b].getWorldPosition(new T.Vector3()), A = new T.Vector3(), q = new T.Quaternion(), t = new T.Vector3(), v = new T.Vector3(), dir = new T.Vector3(), dq = new T.Quaternion(), e = new T.Vector3(), H = w('head'), COL = [[w('spine'), w('neck'), 0.150 * s], [H, H.clone().addScaledVector(v.set(0, 0.09 * s, 0), 1), 0.115 * s]];
      for (let i = 0; i < n; i++) for (const c of this.springs) for (const j of c) {
        const b = this.bones[j.n], r = this.R[j.n], pr = this.R[r.par].q; b.getWorldPosition(A); b.parent.getWorldQuaternion(q); dir.copy(j.rest).applyQuaternion(dq.copy(pr).invert()).applyQuaternion(q); t.copy(A).addScaledVector(dir, j.len * s);
        if (!j.cur || j.cur.distanceTo(t) > 0.9) { j.cur = t.clone(); j.prev = t.clone(); } v.copy(j.cur).sub(j.prev).multiplyScalar(Math.exp(-j.d * h)); j.prev.copy(j.cur); j.cur.add(v).addScaledVector(t.sub(j.cur), Math.min(1, j.k * h * h * 9)); j.cur.y -= j.g * h * h * s;
        const fix = () => { v.copy(j.cur).sub(A).normalize(); j.cur.copy(A).addScaledVector(v, j.len * s); }; fix(); if (j.col) { for (const [a, z, rad] of COL) { v.copy(z).sub(a); const u = cl(t.copy(j.cur).sub(a).dot(v) / (v.lengthSq() + 1e-9), 0, 1); t.copy(a).addScaledVector(v, u); e.copy(j.cur).sub(t); const l = e.length(); if (l < rad) j.cur.copy(t).addScaledVector(e, rad / (l + 1e-6)); } fix(); }
        v.copy(j.cur).sub(A).normalize(); dq.setFromUnitVectors(dir, v).multiply(q).multiply(this._q.copy(pr).invert()).multiply(r.q); this.wq(j.n, dq);
      }
    }
    /** Uzakta kontur bir pikselden incedir, hiç çizilmez. */
    detail(d) { const v = d < 14; if (this.near !== v) { this.near = v; for (const k of this.outs) k.visible = v; } }
    animate(dt, s) { this.s = s; }
    /** Bütün hareketler tek duruşta karışır. o: maç görüntüsünden gelen durum (fe çalım, vo vole/röveşata, cel sevinç, v hız). */
    moves(o, dt) {
      const s = this.s, A = this.c.arm, D = (a, b, r) => K.damp(a, b, r, dt), b = this.body, mid = 0.92 * this.c.scale; this.t += dt; this.run = D(this.run, Math.min(1, s.speed / 4), 12); const fast = this.fa = D(this.fa || 0, cl((s.speed - 4) / 5, 0, 1), 8); this.ph += dt * (2.4 + s.speed * 1.55);
      this.sl = D(this.sl, s.slide ? 1 : 0, 15); this.ch = D(this.ch, s.cheer ? 1 : 0, 9); this.su = D(this.su, s.stun ? 1 : 0, 10); if (s.kick) this.k = 0.0001; b.rotation.set(0, 0, 0); b.position.set(0, 0, 0);
      let p = mix(P0.idle(this.t, A), P0.run(this.ph, fast, A), this.run); p = mix(p, P0.cheer(this.t, A), this.ch); p = mix(p, P0.stun(this.t), this.su); p = mix(p, P0.slide, this.sl); b.position.y += this.ch * Math.abs(sn(this.t * 5.2)) * 0.26;
      if (this.k > 0) { this.k += dt / 0.42; if (this.k >= 1) this.k = 0; else p = mix(p, P0.kick(this.k), Math.min(1, this.k * 9, (1 - this.k) * 4)); }
      if (o.fe && !this.feOn) this.ft = 0.0001; this.feOn = Boolean(o.fe); if (o.vo) { this.vt = 0.0001; this.vk = o.vo; }
      if (this.ft > 0) { this.ft += dt / 0.4; if (this.ft >= 1) this.ft = 0; else { b.rotation.y = -ease(this.ft) * PI * 2; const w = sn(this.ft * PI); p = mix(p, Object.assign({}, p, { upperArmL: [-10, 0, 30], upperArmR: [-10, 0, -30], hip: [0, -0.09, 0], spine: [12, 0, 0] }), w); } }
      const flip = (a, lift) => { b.rotation.z = a; b.position.x = mid * sn(a); b.position.y = mid - mid * cs(a) + lift; };
      if (this.vt > 0) { this.vt += dt / (this.vk === 2 ? 0.72 : 0.5); if (this.vt >= 1) this.vt = 0; else { const u = this.vt, up = sn(u * PI), e = Math.min(1, u * 8, (1 - u) * 8); this.k = 0; if (this.vk === 2) { flip(ease(u) * PI * 2, up * 0.7); p = mix(p, P0.bicycle(u), e); } else { b.position.y += up * 0.34; b.rotation.z = up * 0.30; p = mix(p, P0.volley(u), e); } } }
      const cel = o.cel | 0; if (cel && this.celK !== cel) this.ct = 0; this.celK = cel; this.ck = cel ? Math.min(1, this.ck + dt / 0.18) : 0;
      if (cel) {
        const t = this.ct += dt; let q; if (cel === 1) { const u = Math.min(1, (t % 1.25) / 0.8), w = sn(u * PI); if (u < 1) flip(ease(u) * PI * 2, w * 0.85); q = P0.tuck(w, A); }
        else if (cel === 2) q = P0.knees(t, -(this.R.lowerLegL.p.y - 0.075)); else if (cel === 3) { q = P0.plane(this.ph); b.rotation.x = sn(t * 3.4) * 0.26; if (o.v < 1) b.rotation.y = t * 2.2; } else q = P0.dance(t); p = mix(p, q, this.ck);
      }
      this.g.updateMatrixWorld(true); this.apply(p); if (dt > 0) this.physics(Math.min(dt, 0.05));
      this.bl -= dt; if (this.bl < -0.12) this.bl = 1.8 + Math.random() * 3.4; const joy = cel || s.cheer || s.happy, hard = this.k > 0 || this.vt > 0 || this.sl > 0.4;
      this.eyes(s.stun ? 'closed' : joy ? (cel === 4 ? 'wink' : 'happy') : this.bl < 0 ? 'closed' : hard ? 'focus' : 'open'); this.mouth(s.stun ? 'o' : joy ? 'grin' : hard ? 'i' : fast > 0.6 ? 'a' : 'smile');
    }
    dispose() { this.g.traverse((q) => { if (q.isMesh) q.material.dispose(); if (q.isSkinnedMesh && q.skeleton) q.skeleton.dispose(); }); this.num.dispose(); }
    /** Karakter hazırsa verisini döndürür, değilse indirmeyi başlatır. Olmazsa oyuncu klasik görünümle oynar. */
    static get(look) { const c = STARS[look]; if (!c) return null; const d = DATA[look] || (DATA[look] = { p: null, v: null }); if (!d.p) d.p = fetchStar(c).then((v) => (d.v = v)).catch((e) => { console.warn('star', e); setTimeout(() => { d.p = null; }, 15000); }); return d.v; }
    static wait(look) { Star.get(look); return DATA[look] ? DATA[look].p : Promise.resolve(); }
  }
  GOL.Star = Star;
})();
