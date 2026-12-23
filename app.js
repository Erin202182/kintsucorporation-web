// Kintsu · web 3D. Escena, sonido y transiciones generados por código (three.js r160, MIT).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = t => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

/* ---------------- Idioma ---------------- */
const ES = {};
const ES_LB = ['Carcasa', 'Placa del driver y bus', 'Encoder', 'Estátor y bobinado', 'Rotor e imanes', 'Generador de onda', 'Flexspline', 'Corona dentada', 'Brida de salida'];
let LANG = 'es';
$$('[data-i]').forEach(el => { ES[el.dataset.i] = el.textContent; });
function tr(k) { return LANG === 'es' ? ES[k] : (window.KX_I18N?.[LANG]?.[k] ?? ES[k]); }
function labelsText() { return LANG === 'es' ? ES_LB : window.KX_I18N[LANG].lb; }
function setLang(l) {
  LANG = l; document.documentElement.lang = l;
  $$('[data-i]').forEach(el => { const v = tr(el.dataset.i); if (v != null) el.textContent = v; });
  $$('.lang button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.l === l)));
  partLabels.forEach((d, i) => d.textContent = labelsText()[i]);
  const jl = JL[l] || JL.es; $$('.lbl.joint').forEach(d => d.textContent = jl[d.dataset.k] + ' · ' + jl.a);
  const LH = { legal: '/legal', privacidad: '/privacidad', dossier: '/dossier/kintsu-robotics-service-fabricantes' };
  $$('a[data-lh]').forEach(x => { const k = x.dataset.lh, b = LH[k]; x.href = k === 'dossier' ? b + (l === 'es' ? '' : '-en') + '.pdf' : b + (l === 'es' ? '' : '-' + l) + '.html'; });
}
const LANG_URL = { es: '/', ca: '/ca/', en: '/en/' };
$$('.lang button').forEach(b => b.addEventListener('click', () => { if (b.dataset.l !== LANG) location.href = LANG_URL[b.dataset.l] + location.hash; }));

/* ---------------- Sonido (Web Audio, todo sintetizado) ---------------- */
const snd = {
  ctx: null, on: false, master: null, verb: null, drone: null, filt: null,
  init() {
    const c = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = c.createGain(); this.master.gain.value = 0;
    const comp = c.createDynamicsCompressor(); this.master.connect(comp); comp.connect(c.destination);
    // reverberación generada
    const len = c.sampleRate * 3, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    this.verb = c.createConvolver(); this.verb.buffer = ir;
    const wet = c.createGain(); wet.gain.value = .55; this.verb.connect(wet); wet.connect(this.master);
    // pad de fondo: La grave con quinta, filtro que respira
    this.filt = c.createBiquadFilter(); this.filt.type = 'lowpass'; this.filt.frequency.value = 380; this.filt.Q.value = 4;
    const dg = c.createGain(); dg.gain.value = .11; this.filt.connect(dg); dg.connect(this.master); dg.connect(this.verb);
    [[55, 'sawtooth', 0], [55.3, 'sawtooth', 0], [82.4, 'triangle', 0], [110, 'sine', 0], [164.8, 'sine', 0]].forEach(([f, t]) => {
      const o = c.createOscillator(); o.type = t; o.frequency.value = f; const g = c.createGain(); g.gain.value = t === 'sine' ? .5 : .35; o.connect(g); g.connect(this.filt); o.start();
    });
    const lfo = c.createOscillator(); lfo.frequency.value = .07; const lg = c.createGain(); lg.gain.value = 160; lfo.connect(lg); lg.connect(this.filt.frequency); lfo.start();
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const nd = this.noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  },
  toggle() {
    if (!this.ctx) this.init();
    this.on = !this.on;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    const t = this.ctx.currentTime; this.master.gain.cancelScheduledValues(t); this.master.gain.setTargetAtTime(this.on ? .7 : 0, t, .4);
    if (this.on) this.bell(440, .5);
    return this.on;
  },
  bell(f, v = .35) {
    if (!this.on) return; const c = this.ctx, t = c.currentTime;
    [[1, 1], [2.76, .35], [5.4, .15], [.5, .25]].forEach(([r, a]) => {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f * r;
      const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * a * .3, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + 3.2 / Math.sqrt(r));
      o.connect(g); g.connect(this.master); g.connect(this.verb); o.start(t); o.stop(t + 3.5);
    });
  },
  whoosh(up = true) {
    if (!this.on) return; const c = this.ctx, t = c.currentTime;
    const s = c.createBufferSource(); s.buffer = this.noise;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(up ? 250 : 2200, t); bp.frequency.exponentialRampToValueAtTime(up ? 2400 : 260, t + .9);
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.22, t + .35); g.gain.exponentialRampToValueAtTime(.001, t + 1.1);
    s.connect(bp); bp.connect(g); g.connect(this.master); g.connect(this.verb); s.start(t); s.stop(t + 1.2);
  },
  tick(f = 1600) {
    if (!this.on) return; const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = f; const g = c.createGain();
    g.gain.setValueAtTime(.08, t); g.gain.exponentialRampToValueAtTime(.0001, t + .08); o.connect(g); g.connect(this.master); o.start(t); o.stop(t + .1);
  },
  speed(v) { if (this.on && this.filt) this.filt.frequency.setTargetAtTime(320 + Math.min(1800, v * 9), this.ctx.currentTime, .25); }
};
const sndBtn = $('#snd');
sndBtn.addEventListener('click', () => { const on = snd.toggle(); sndBtn.setAttribute('aria-pressed', String(on)); document.body.classList.toggle('snd-on', on); });
const SCALE = [392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5]; // pentatónica

/* ---------------- Escena ---------------- */
const canvas = $('#gl');
let renderer, scene, camera, composer, bloom, ok3d = true;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) { ok3d = false; }

const GOLD = 0xE2AC2C, URUSHI = 0x141B33, BG = 0x0B1022;
const groups = [];
const partLabels = [], cityLabels = [];
let actParts = [], famItems = [], arcs = [], scanPlane, pulseRing, dust, heroJoints = [], STUDIO = null;
const JL = { es: { sh: 'Hombro', el: 'Codo', hi: 'Cadera', kn: 'Rodilla', an: 'Tobillo', a: 'actuador' }, ca: { sh: 'Espatlla', el: 'Colze', hi: 'Maluc', kn: 'Genoll', an: 'Turmell', a: 'actuador' }, en: { sh: 'Shoulder', el: 'Elbow', hi: 'Hip', kn: 'Knee', an: 'Ankle', a: 'actuator' } };

function goldMat(e = .55) { return new THREE.MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: .22, emissive: 0xC08A12, emissiveIntensity: e }); }
function rnd(a, b) { return a + Math.random() * (b - a); }

// Esfera de laca con vetas de oro (kintsugi)
function kintsugiSphere(R = 1.6, veins = 9) {
  const g = new THREE.Group();
  const sph = new THREE.Mesh(new THREE.IcosahedronGeometry(R, 8), new THREE.MeshPhysicalMaterial({ color: 0x18214A, roughness: .42, metalness: .2, clearcoat: .7, clearcoatRoughness: .25, envMapIntensity: .35 }));
  g.add(sph);
  const gm = goldMat(.7);
  const walk = (p, dir, steps, w) => {
    const pts = [p.clone().multiplyScalar(R * 1.004)];
    for (let k = 0; k < steps; k++) {
      const tang = new THREE.Vector3().randomDirection().projectOnPlane(p).normalize();
      dir.addScaledVector(tang, rnd(.3, .9)).projectOnPlane(p).normalize();
      p = p.clone().addScaledVector(dir, rnd(.05, .12)).normalize();
      pts.push(p.clone().multiplyScalar(R * 1.004));
      if (w > .012 && Math.random() < .08) walk(p.clone(), new THREE.Vector3().randomDirection().projectOnPlane(p).normalize(), Math.floor(rnd(5, 12)), w * .6);
    }
    const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', .1), pts.length * 4, w, 6, false);
    g.add(new THREE.Mesh(geo, gm));
  };
  for (let i = 0; i < veins; i++) { const p = new THREE.Vector3().randomDirection(); walk(p, new THREE.Vector3().randomDirection().projectOnPlane(p).normalize(), Math.floor(rnd(22, 40)), rnd(.012, .022)); }
  g.userData.gold = gm;
  return g;
}

function ringGeo(ro, ri, depth, holes = []) {
  const s = new THREE.Shape(); s.absarc(0, 0, ro, 0, Math.PI * 2, false);
  if (ri > 0) { const h = new THREE.Path(); h.absarc(0, 0, ri, 0, Math.PI * 2, true); s.holes.push(h); }
  holes.forEach(([x, y, r]) => { const h = new THREE.Path(); h.absarc(x, y, r, 0, Math.PI * 2, true); s.holes.push(h); });
  const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: .012, bevelThickness: .012, bevelSegments: 2, curveSegments: 64 });
  geo.translate(0, 0, -depth / 2); return geo;
}
function radial(n, r, geo, mat, fn) {
  const m = new THREE.InstancedMesh(geo, mat, n), o = new THREE.Object3D();
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; o.position.set(Math.cos(a) * r, Math.sin(a) * r, 0); o.rotation.set(0, 0, a); fn && fn(o, i); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }
  return m;
}
function canvasTex(draw, s = 512) { const c = document.createElement('canvas'); c.width = c.height = s; draw(c.getContext('2d'), s); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }

// Actuador rotativo genérico (modelo propio, no de ningún fabricante)
function actuator() {
  const g = new THREE.Group();
  const steel = new THREE.MeshPhysicalMaterial({ color: 0xD4D8DE, metalness: 1, roughness: .22, clearcoat: .2 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2C3038, metalness: .85, roughness: .4 });
  const copper = new THREE.MeshPhysicalMaterial({ color: 0xC4743E, metalness: 1, roughness: .26, clearcoat: .6, clearcoatRoughness: .2 });
  const mk = (obj, za, ze, anchor) => { obj.userData = { za, ze, anchor }; g.add(obj); actParts.push(obj); return obj; };
  // 0 carcasa
  const hsg = new THREE.Group();
  const hm = new THREE.MeshPhysicalMaterial({ color: 0x3A404C, metalness: .9, roughness: .38, clearcoat: .5, clearcoatRoughness: .3, transparent: true, side: THREE.DoubleSide });
  const shell = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 1.0, 72, 1, true).rotateX(Math.PI / 2), hm); hsg.add(shell);
  const hv = goldMat(.6); hv.transparent = true;
  for (let v = 0; v < 3; v++) { // vetas de oro en la carcasa
    const pts = []; let a = rnd(0, 6.28), z = -.5;
    while (z < .5) { pts.push(new THREE.Vector3(Math.cos(a) * 1.256, Math.sin(a) * 1.256, z)); a += rnd(-.18, .18); z += rnd(.06, .12); }
    hsg.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, .014, 5), hv));
  }
  mk(hsg, 0, 0, [1.3, .9, 0]);
  hsg.userData.mats = [hm, hv];
  // 1 placa del driver
  const pcbTex = canvasTex((x, s) => {
    x.fillStyle = '#0E3B27'; x.fillRect(0, 0, s, s); x.strokeStyle = '#C9A24A'; x.lineWidth = 3;
    for (let i = 0; i < 26; i++) { x.beginPath(); let px = rnd(60, s - 60), py = rnd(60, s - 60); x.moveTo(px, py); for (let k = 0; k < 4; k++) { if (Math.random() < .5) px += rnd(-120, 120); else py += rnd(-120, 120); x.lineTo(px, py); } x.stroke(); x.beginPath(); x.arc(px, py, 5, 0, 7); x.fillStyle = '#F0C14B'; x.fill(); }
    x.fillStyle = '#121418'; [[200, 200, 110, 110], [340, 160, 60, 40], [150, 360, 70, 50], [330, 250, 34, 20], [120, 150, 22, 40]].forEach(r => x.fillRect(...r));
    x.fillStyle = '#B9BDC4'; for (let i = 0; i < 40; i++) x.fillRect(rnd(80, s - 80), rnd(80, s - 80), 10, 5);
    x.fillStyle = '#E8ECEF'; x.font = 'bold 20px sans-serif'; x.fillText('CAN', 350, 360); x.fillText('J1', 160, 430);
  });
  const pcb = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.12, .06, 64).rotateX(Math.PI / 2), [new THREE.MeshStandardMaterial({ color: 0x0E1533 }), new THREE.MeshPhysicalMaterial({ map: pcbTex, metalness: .2, roughness: .45, clearcoat: .8, clearcoatRoughness: .2 }), new THREE.MeshStandardMaterial({ map: pcbTex })]);
  mk(pcb, -.47, -2.9, [1.1, .5, 0]);
  // 2 encoder
  const encTex = canvasTex((x, s) => {
    x.fillStyle = '#0a0f22'; x.fillRect(0, 0, s, s); x.translate(s / 2, s / 2);
    for (let i = 0; i < 180; i++) { x.rotate(Math.PI * 2 / 180); x.fillStyle = i % 2 ? '#DADDE2' : '#14161a'; x.fillRect(150, -3, 90, 5); }
    x.strokeStyle = '#9AA0A8'; x.lineWidth = 4; x.beginPath(); x.arc(0, 0, 120, 0, 7); x.stroke();
  });
  const enc = new THREE.Mesh(new THREE.CylinderGeometry(.75, .75, .025, 96).rotateX(Math.PI / 2), [dark, new THREE.MeshStandardMaterial({ map: encTex, metalness: .8, roughness: .18 }), new THREE.MeshStandardMaterial({ map: encTex })]);
  mk(enc, -.4, -2.05, [.8, .35, 0]);
  // 3 estátor
  const st = new THREE.Group();
  st.add(new THREE.Mesh(ringGeo(1.1, .86, .5), dark));
  st.add(radial(18, .76, new THREE.BoxGeometry(.2, .1, .5), steel));
  st.add(radial(18, .76, new THREE.BoxGeometry(.13, .2, .42), copper));
  mk(st, 0, -.95, [1.1, .4, 0]);
  // 4 rotor e imanes
  const rt = new THREE.Group();
  rt.add(new THREE.Mesh(ringGeo(.6, .46, .45), steel));
  const magA = new THREE.MeshStandardMaterial({ color: 0xB9BEC6, metalness: 1, roughness: .2 }), magB = new THREE.MeshStandardMaterial({ color: 0x8D939C, metalness: 1, roughness: .26 });
  rt.add(radial(10, .635, new THREE.BoxGeometry(.05, .17, .42), magA, (o, i) => o.rotation.z += i / 10 * Math.PI / 5));
  rt.add(radial(10, .635, new THREE.BoxGeometry(.05, .17, .42), magB, (o, i) => { const a = (i + .5) / 10 * Math.PI * 2; o.position.set(Math.cos(a) * .635, Math.sin(a) * .635, 0); o.rotation.z = a; }));
  mk(rt, 0, .15, [.7, .3, 0]);
  // 5 generador de onda
  const wg = new THREE.Group();
  const el = new THREE.Mesh(new THREE.CylinderGeometry(.4, .4, .16, 64).rotateX(Math.PI / 2), steel); el.scale.set(1.14, .88, 1); wg.add(el);
  const brg = new THREE.Mesh(new THREE.TorusGeometry(.43, .025, 8, 64), dark); brg.scale.set(1.14, .88, 1); wg.add(brg);
  mk(wg, .2, 1.15, [.5, .35, 0]);
  // 6 flexspline
  const fx = new THREE.Group();
  fx.add(new THREE.Mesh(new THREE.CylinderGeometry(.5, .46, .5, 72, 1, true).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xDDE1EA, metalness: .95, roughness: .22, side: THREE.DoubleSide })));
  const t1 = radial(90, .51, new THREE.BoxGeometry(.03, .022, .14), steel); t1.position.z = .18; fx.add(t1);
  fx.scale.set(1.04, .96, 1);
  mk(fx, .2, 1.95, [.55, .3, 0]);
  // 7 corona dentada
  const cs = new THREE.Group();
  cs.add(new THREE.Mesh(ringGeo(.78, .56, .18), new THREE.MeshStandardMaterial({ color: 0x9AA0B4, metalness: .9, roughness: .28 })));
  cs.add(radial(92, .55, new THREE.BoxGeometry(.03, .025, .16), steel));
  mk(cs, .32, 2.7, [.8, .3, 0]);
  // 8 brida de salida (oro)
  const holes = []; for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; holes.push([Math.cos(a) * .6, Math.sin(a) * .6, .055]); }
  const fl = new THREE.Mesh(ringGeo(.82, .16, .12, holes), new THREE.MeshPhysicalMaterial({ color: 0xC9A040, metalness: 1, roughness: .28, clearcoat: .5, clearcoatRoughness: .15 }));
  mk(fl, .5, 3.5, [.82, .3, 0]);
  return g;
}

// Pieza de cada línea de la familia
function famPieces(g) {
  const R = 2.6, items = [];
  const core = kintsugiSphere(.75, 6); g.add(core); g.userData.core = core;
  const mkHit = (obj, i) => { const h = new THREE.Mesh(new THREE.SphereGeometry(.85, 12, 12), new THREE.MeshBasicMaterial({ visible: false })); h.userData.i = i; obj.add(h); obj.userData.hit = h; return obj; };
  // 0 Robotics Service: actuador
  const a = new THREE.Group();
  a.add(new THREE.Mesh(new THREE.CylinderGeometry(.48, .48, .5, 48).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2A3356, metalness: .8, roughness: .3 })));
  a.add(new THREE.Mesh(new THREE.TorusGeometry(.5, .05, 12, 64), goldMat(.6)));
  const fl = new THREE.Mesh(new THREE.CylinderGeometry(.3, .3, .1, 32).rotateX(Math.PI / 2), goldMat(.4)); fl.position.z = .3; a.add(fl);
  // 1 Diagnose: onda de diagnóstico sobre un anillo
  const b = new THREE.Group();
  b.add(new THREE.Mesh(new THREE.TorusGeometry(.5, .03, 8, 64), new THREE.MeshStandardMaterial({ color: 0x8E9CFF, metalness: .5, roughness: .3, emissive: 0x3346D3, emissiveIntensity: .5 })));
  const wp = []; for (let i = 0; i <= 200; i++) { const t = i / 200 * Math.PI * 2; const r = .5 + (Math.abs(Math.sin(t * 6)) > .92 ? .22 * Math.sin(t * 60) : .03 * Math.sin(t * 24)); wp.push(new THREE.Vector3(Math.cos(t) * r, Math.sin(t) * r, 0)); }
  b.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wp, true), 400, .012, 5, true), goldMat(.9)));
  // 2 Scanner 3D: nube de puntos y plano de escaneo
  const c = new THREE.Group();
  const kg = new THREE.TorusKnotGeometry(.36, .12, 160, 16);
  c.add(new THREE.Points(kg, new THREE.PointsMaterial({ color: 0xC3CAFF, size: .025, transparent: true, opacity: .9, depthWrite: false })));
  scanPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: .18, side: THREE.DoubleSide, depthWrite: false }));
  scanPlane.rotation.x = Math.PI / 2; c.add(scanPlane);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.66, .008, 4, 80), new THREE.MeshBasicMaterial({ color: GOLD })); ring.rotation.x = Math.PI / 2; scanPlane.add(ring); ring.rotation.x = 0;
  // 3 Human Anatomy: doble hélice
  const d = new THREE.Group();
  const sg = new THREE.SphereGeometry(.04, 10, 10), wm = new THREE.MeshStandardMaterial({ color: 0xECEFF8, roughness: .3, metalness: .2 }), gm = goldMat(.7);
  const N = 22, hA = new THREE.InstancedMesh(sg, wm, N), hB = new THREE.InstancedMesh(sg, gm, N), o = new THREE.Object3D();
  const rungs = [];
  for (let i = 0; i < N; i++) {
    const y = (i / (N - 1) - .5) * 1.3, t = i * .55;
    o.position.set(Math.cos(t) * .28, y, Math.sin(t) * .28); o.updateMatrix(); hA.setMatrixAt(i, o.matrix);
    o.position.set(-Math.cos(t) * .28, y, -Math.sin(t) * .28); o.updateMatrix(); hB.setMatrixAt(i, o.matrix);
    rungs.push(Math.cos(t) * .28, y, Math.sin(t) * .28, -Math.cos(t) * .28, y, -Math.sin(t) * .28);
  }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rungs, 3));
  d.add(hA, hB, new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0x8E9CFF, transparent: true, opacity: .5 })));
  // 4 Tangram: las siete piezas del tangram, planificación que encaja
  const e = new THREE.Group();
  const TP = [[[0,0],[1,0],[.5,.5]],[[0,0],[.5,.5],[0,1]],[[1,0],[1,.5],[.75,.25]],[[.75,.25],[1,.5],[.75,.75],[.5,.5]],[[.5,.5],[.75,.75],[.25,.75]],[[0,1],[.25,.75],[.75,.75],[.5,1]],[[1,.5],[1,1],[.5,1]]];
  TP.forEach((pp, k) => { const sh = new THREE.Shape(pp.map(q => new THREE.Vector2(q[0] - .5, q[1] - .5))); const ge = new THREE.ExtrudeGeometry(sh, { depth: .06, bevelEnabled: true, bevelSize: .01, bevelThickness: .01, bevelSegments: 1 }); const m = new THREE.Mesh(ge, k % 3 === 0 ? goldMat(.5) : new THREE.MeshStandardMaterial({ color: k % 3 === 1 ? 0x2A3356 : 0x8E9CFF, metalness: .6, roughness: .3 })); m.userData.k = k; m.position.z = (k - 3) * .02; e.add(m); });
  e.scale.setScalar(1.05); e.userData.tg = true;
  // 5 Survivor: brújula (supervivencia)
  const f = new THREE.Group();
  f.add(new THREE.Mesh(new THREE.CylinderGeometry(.46, .46, .1, 48).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2A3356, metalness: .8, roughness: .3 })));
  f.add(new THREE.Mesh(new THREE.TorusGeometry(.47, .04, 12, 64), goldMat(.6)));
  const nd = new THREE.Shape([new THREE.Vector2(0, .36), new THREE.Vector2(.07, 0), new THREE.Vector2(0, -.36), new THREE.Vector2(-.07, 0)]);
  const ndl = new THREE.Mesh(new THREE.ExtrudeGeometry(nd, { depth: .03, bevelEnabled: false }), goldMat(.9)); ndl.position.z = .06; ndl.rotation.z = -.5; f.add(ndl);
  // 6 Constructor: bloques apilados (construir cosas)
  const h = new THREE.Group();
  [[-.22, -.25, 0, 0x8E9CFF], [.22, -.25, 0, 0xECEFF8], [0, .02, 0, GOLD], [-.22, .29, 0, 0xECEFF8], [.22, .29, 0, 0x8E9CFF]].forEach(([x, y, z, col]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(.4, .24, .3), col === GOLD ? goldMat(.6) : new THREE.MeshStandardMaterial({ color: col, metalness: .4, roughness: .35 }));
    m.position.set(x, y, z); h.add(m);
  });
  h.scale.setScalar(.95);
  [a, b, c, d, e, f, h].forEach((it, i, all) => { mkHit(it, i); it.userData.ang = i / all.length * Math.PI * 2; it.userData.R = R; g.add(it); items.push(it); });
  // órbita
  const orb = new THREE.Mesh(new THREE.TorusGeometry(R, .006, 4, 160), new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: .35 }));
  orb.rotation.x = Math.PI / 2; g.add(orb);
  return items;
}

// Mapa de cobertura: ciudades reales por longitud y latitud
const CITIES = [
  ['Barcelona', 2.17, 41.39, 1, 1], ['Girona', 2.82, 41.98, 1], ['Lleida', .62, 41.62, 1], ['Tarragona', 1.25, 41.12, 1], ['Andorra la Vella', 1.52, 42.51, 1, 1],
  ['Zaragoza', -.88, 41.65, 1, 1], ['Huesca', -.41, 42.14, 1], ['Teruel', -1.11, 40.34, 1], ['València', -.38, 39.47, 1, 1], ['Castelló', -.05, 39.99, 1], ['Alacant', -.49, 38.35, 1],
  ['Madrid', -3.70, 40.42, 2, 1], ['Bilbao', -2.93, 43.26, 2, 1], ['Sevilla', -5.98, 37.39, 2, 1], ['Málaga', -4.42, 36.72, 2], ['Murcia', -1.13, 37.99, 2], ['Valladolid', -4.72, 41.65, 2],
  ['A Coruña', -8.41, 43.36, 2], ['Palma', 2.65, 39.57, 2], ['Lisboa', -9.14, 38.72, 2, 1], ['Porto', -8.61, 41.15, 2, 1]
];
const proj = (lon, lat) => new THREE.Vector3((lon + 3.4) * .62 * Math.cos(40 * Math.PI / 180) * 1.3, (lat - 40.2) * .62, 0);
function coverage(g) {
  const plane = new THREE.Group(); plane.rotation.x = -1.0; g.add(plane);
  // retícula de puntos (meridianos y paralelos cada medio grado)
  const gp = []; for (let lo = -10; lo <= 4.5; lo += .5) for (let la = 36; la <= 44; la += .5) { const v = proj(lo, la); gp.push(v.x, v.y, 0); }
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3));
  plane.add(new THREE.Points(gg, new THREE.PointsMaterial({ color: 0x5662A0, size: .035, transparent: true, opacity: .55 })));
  const bcn = proj(2.17, 41.39);
  const dotG = new THREE.SphereGeometry(.07, 16, 16);
  CITIES.forEach(([n, lo, la, ph, lab]) => {
    const v = proj(lo, la);
    const m = new THREE.Mesh(dotG, ph === 1 ? goldMat(1.2) : new THREE.MeshStandardMaterial({ color: 0xC3CAFF, emissive: 0x8E9CFF, emissiveIntensity: .9 }));
    m.position.copy(v); plane.add(m);
    if (n !== 'Barcelona') {
      const mid = bcn.clone().add(v).multiplyScalar(.5); mid.z = bcn.distanceTo(v) * .32;
      const curve = new THREE.QuadraticBezierCurve3(bcn, mid, v);
      const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(48)); geo.setDrawRange(0, 0);
      const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: ph === 1 ? GOLD : 0x8E9CFF, transparent: true, opacity: ph === 1 ? .95 : .6 }));
      line.userData.ph = ph; plane.add(line); arcs.push(line);
    }
    if (lab) { const d = document.createElement('div'); d.className = 'lbl city'; d.textContent = n; $('#labels').appendChild(d); cityLabels.push({ el: d, obj: m }); }
  });
  pulseRing = new THREE.Mesh(new THREE.RingGeometry(.1, .13, 48), new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, side: THREE.DoubleSide }));
  pulseRing.position.copy(bcn); plane.add(pulseRing);
  g.userData.plane = plane;
}

/* Estaciones de cámara: [grupo, desplazamiento de cámara, desplaz. lateral de pantalla, desplaz. vertical] */
const GP = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -40), new THREE.Vector3(0, 0, -80), new THREE.Vector3(0, 0, -120), new THREE.Vector3(0, 0, -160)];
const ST = [
  { g: 0, off: [0, .45, 8.4], moff: [.6, .5, 10.8], sx: .11, sy: .0, msy: -.04 },
  { g: 1, off: [-5.2, 1.8, 4.6], sx: -.22, sy: 0 },
  { g: 1, off: [7.6, 2.4, 4.0], sx: .2, sy: 0 },
  { g: 1, off: [-6.4, 3.4, 6.0], sx: 0, sy: .14 },
  { g: 2, off: [0, 2.8, 9.4], sx: .2, sy: .24 },
  { g: 2, off: [3.5, 4, 10.5], sx: -.28, sy: .28 },
  { g: 2, off: [-3, 5, 11.5], sx: -.26, sy: .3 },
  { g: 3, off: [0, 4.6, 8.6], sx: .16, sy: 0, tgt: [1.5, .2, 0] },
  { g: 4, off: [-4.2, 1.6, 12.5], sx: .3, sy: .3 }
];

let W = innerWidth, H = innerHeight, mobile = W < 760;
if (ok3d) {
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 1.75));
  renderer.setSize(W, H, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  scene = new THREE.Scene(); scene.background = new THREE.Color(BG); scene.fog = new THREE.FogExp2(BG, .045);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(renderer), .04).texture; scene.environmentIntensity = .3;
  camera = new THREE.PerspectiveCamera(mobile ? 50 : 40, W / H, .1, 200);
  scene.add(new THREE.AmbientLight(0x8E9CFF, .25));
  const key = new THREE.DirectionalLight(0xF4F6FF, 1.6); key.position.set(4, 6, 5); scene.add(key);
  const rim = new THREE.PointLight(0x5A6CFF, 40, 30); scene.add(rim); scene.userData.rim = rim;
  const warm = new THREE.PointLight(0xFFD58A, 7, 20); scene.add(warm); scene.userData.warm = warm;

  for (let i = 0; i < 5; i++) { const g = new THREE.Group(); g.position.copy(GP[i]); scene.add(g); groups.push(g); }
  const sph = kintsugiSphere(1.6, 10); groups[4].add(sph); groups[4].userData.obj = sph;
  // portada: robot humanoide propio de Kintsu
  const dec = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;
  const unpack = (m, pos, idx) => {
    const q = new Int16Array(dec(pos)), ix = new Uint32Array(dec(idx)), p = new Float32Array(q.length);
    for (let i = 0; i < q.length; i++) { const k = i % 3; p[i] = (q[i] + 32767) * m.scale[k] + m.min[k]; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(new THREE.BufferAttribute(ix, 1)); return g;
  };
  const stage = new THREE.Group(); groups[0].add(stage); groups[0].userData.obj = stage;
  const heroGold = new THREE.LineBasicMaterial({ color: 0xF0C14B, transparent: true, opacity: .55 });
  stage.userData.gold = heroGold;
  const lacquer = new THREE.MeshPhysicalMaterial({ color: 0x1C2650, metalness: .45, roughness: .48, clearcoat: .45, clearcoatRoughness: .3, envMapIntensity: .45 });
  // tubos de luz y suelo
  const tube = (x, z, h, c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(.06, h, .06), new THREE.MeshBasicMaterial({ color: c })); m.position.set(x, h / 2 - 2.3, z); groups[0].add(m); return m; };
  groups[0].userData.tubes = [tube(-1.7, -3.8, 4.6, 0x7FA0FF), tube(2.9, -2.6, 3.8, 0xF0C14B), tube(1.2, -4.6, 5.4, 0x5A6CFF)];
  const floor = new THREE.Group(); floor.position.y = -2.25; groups[0].add(floor);
  for (let r = .6; r <= 3.2; r += .52) { const ring = new THREE.Mesh(new THREE.RingGeometry(r, r + .008, 96), new THREE.MeshBasicMaterial({ color: r < 1.2 ? GOLD : 0x5A6CFF, transparent: true, opacity: r < 1.2 ? .7 : .28, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; floor.add(ring); }
  const halo = new THREE.Mesh(new THREE.TorusGeometry(1.25, .012, 6, 160), new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: .9 }));
  halo.rotation.x = Math.PI / 2; floor.add(halo); groups[0].userData.halo = halo;
  // plano de escaneo que recorre el robot de arriba abajo
  const scanMat = new THREE.MeshBasicMaterial({ color: 0x7FA0FF, transparent: true, opacity: .16, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  const scan = new THREE.Mesh(new THREE.CircleGeometry(1.5, 64), scanMat); scan.rotation.x = -Math.PI / 2; groups[0].add(scan);
  const scanRing = new THREE.Mesh(new THREE.TorusGeometry(1.5, .012, 6, 128), new THREE.MeshBasicMaterial({ color: 0xBFD0FF })); scanRing.rotation.x = Math.PI / 2; scan.add(scanRing); scanRing.rotation.x = 0;
  groups[0].userData.scan = scan;
  const robot = new THREE.Group(); stage.add(robot); stage.userData.robot = robot;
  // estudio fotográfico: entorno con cajas de luz (blanca arriba, azul y violeta de contra, oro abajo)
  const studio = (() => {
    const es = new THREE.Scene(); es.background = new THREE.Color(0x05070F);
    const box = (w, h, c, i, p, r) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(0, 0, 0); if (r) m.rotateZ(r); es.add(m); };
    box(6, 2.2, 0xFFFFFF, 3.2, [0, 6, 2]);            // caja cenital
    box(1.6, 7, 0x6E86FF, 5, [-6, 1, -3]);            // contra azul
    box(1.6, 7, 0xA070FF, 4, [6, 1, -3]);             // contra violeta
    box(4, 3, 0xEAF0FF, 1.6, [2, 1.5, 6]);            // relleno frontal suave
    box(5, .8, 0xF0C14B, 1.0, [0, -3, 3]);            // rebote dorado bajo
    const t = pm.fromScene(es, .02).texture; STUDIO = t; return t;
  })();
  const shell = new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide, color: 0xD5DAE3, metalness: 0, roughness: .32, clearcoat: 1, clearcoatRoughness: .1, envMap: studio, envMapIntensity: .95, sheen: .25, sheenColor: new THREE.Color(0xBFD0FF) });
  const graphite = new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide, color: 0x1A1D25, metalness: .75, roughness: .34, clearcoat: .4, clearcoatRoughness: .25, envMap: studio, envMapIntensity: 1.1 });
  stage.userData.mats = [shell, graphite];
  const dotS = canvasTex((x, s) => { const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); g.addColorStop(0, '#FFF6D8'); g.addColorStop(.25, 'rgba(240,193,75,.9)'); g.addColorStop(1, 'rgba(240,193,75,0)'); x.fillStyle = g; x.fillRect(0, 0, s, s); }, 64);
  heroJoints = [];
  const loadGroup = (m, gg) => {
    const q = new Int16Array(dec(gg.pos)), nq = new Int8Array(dec(gg.nor)), ix = new Uint32Array(dec(gg.idx));
    const p = new Float32Array(q.length), n = new Float32Array(q.length);
    for (let i = 0; i < q.length; i++) { const k = i % 3; p[i] = (q[i] + 32767) * m.scale[k] + m.min[k]; n[i] = nq[i] / 127; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setIndex(new THREE.BufferAttribute(ix, 1)); return g;
  };
  // Robot humanoide propio de Kintsu, sin marca: generado con Meshy (meshy-6-lite, CC BY 4.0)
  const tl = new THREE.TextureLoader();
  const tex = (f, srgb) => { const t = tl.load(f); t.flipY = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  fetch('/model/robot-kintsu.json').then(r => r.json()).then(m => {
    const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;
    const q = new Int16Array(b64(m.pos)), nr = new Int8Array(b64(m.nor)), uv = new Uint16Array(b64(m.uv)), ix = new Uint16Array(b64(m.idx));
    const P = new Float32Array(q.length), N = new Float32Array(nr.length), U = new Float32Array(uv.length);
    for (let i = 0; i < q.length; i++) { const a = i % 3; P[i] = m.min[a] + (q[i] + 32768) / 65535 * (m.max[a] - m.min[a]); N[i] = nr[i] / 127; }
    for (let i = 0; i < uv.length; i++) U[i] = uv[i] / 65535;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setIndex(new THREE.BufferAttribute(ix, 1));
    const mr = tex('/model/robot-kintsu-mr.jpg');
    const mat = new THREE.MeshPhysicalMaterial({ map: tex('/model/robot-kintsu-color.jpg', true), metalnessMap: mr, roughnessMap: mr, normalMap: tex('/model/robot-kintsu-normal.jpg'), metalness: 1, roughness: 1, clearcoat: .55, clearcoatRoughness: .18, envMap: studio, envMapIntensity: 1.05, side: THREE.DoubleSide });
    const bot = new THREE.Mesh(g, mat); robot.add(bot);
    // posiciones aproximadas de las articulaciones (lado izquierdo del robot), en unidades del modelo
    const J = { sh: [.16, .52, 0], el: [.21, .2, 0], hi: [.08, -.02, 0], kn: [.09, -.45, .02], an: [.09, -.84, 0] };
    Object.entries(J).forEach(([key, p]) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotS, transparent: true, depthTest: false, blending: THREE.AdditiveBlending }));
      sp.position.set(p[0], p[1], p[2] + .1); sp.scale.setScalar(.05); robot.add(sp);
      heroJoints.push({ sp, key });
    });
    stage.remove(robot); robot.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(bot), sz = box.getSize(new THREE.Vector3());
    const k = 4.5 / sz.y; robot.scale.setScalar(k); robot.updateMatrixWorld(true);
    const b2 = new THREE.Box3().setFromObject(bot), c2 = b2.getCenter(new THREE.Vector3());
    robot.position.set(-c2.x, -2.25 - b2.min.y, -c2.z); robot.rotation.y = .35; stage.add(robot);
    stage.userData.grow = 0;
    heroJoints.forEach(h => { const d = document.createElement('div'); d.className = 'lbl joint'; d.dataset.k = h.key; $('#labels').appendChild(d); h.el = d; });
    setLang(LANG);
  }).catch(e => console.error('robot', e));
  // luces de contra (azul y violeta) y luz dorada baja, solo para la portada
  const spot = (c, i, p) => { const l = new THREE.SpotLight(c, i, 18, .55, .6, 1.2); l.position.set(...p); l.target.position.set(0, .2, 0); groups[0].add(l, l.target); return l; };
  groups[0].userData.lights = [spot(0x5A7CFF, 34, [-4.5, 3.5, -3.5]), spot(0xA070FF, 28, [4.5, 3, -3]), spot(0xF0C14B, 5, [1.5, -1.8, 4])];
  // sombra de contacto bajo los pies
  const shadowT = canvasTex((x, s) => { const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); g.addColorStop(0, 'rgba(0,0,0,.85)'); g.addColorStop(.55, 'rgba(0,0,0,.35)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, s, s); }, 128);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), new THREE.MeshBasicMaterial({ map: shadowT, transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = -2.24; groups[0].add(shadow);
  const heroAct = new THREE.Group(); groups[0].add(heroAct); groups[0].userData.act = heroAct;
  const act = actuator(); act.rotation.set(.25, -.65, 0); groups[1].add(act); groups[1].userData.obj = act;
  act.traverse(o => { if (!o.material) return; (Array.isArray(o.material) ? o.material : [o.material]).forEach(mt => { mt.envMap = STUDIO; mt.envMapIntensity = 1.1; mt.needsUpdate = true; }); });
  famItems = famPieces(groups[2]);
  coverage(groups[3]);

  // polvo dorado a lo largo del recorrido
  const n = mobile ? 1400 : 2600, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  const cA = new THREE.Color(GOLD), cB = new THREE.Color(0x8E9CFF);
  for (let i = 0; i < n; i++) { pos[i * 3] = rnd(-14, 14); pos[i * 3 + 1] = rnd(-8, 8); pos[i * 3 + 2] = rnd(-175, 12); const c = Math.random() < .7 ? cA : cB; col.set([c.r, c.g, c.b], i * 3); }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); dg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const dotTex = canvasTex((x, s) => { const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); g.addColorStop(0, '#fff'); g.addColorStop(.35, 'rgba(255,255,255,.6)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, s, s); }, 64);
  dust = new THREE.Points(dg, new THREE.PointsMaterial({ map: dotTex, size: .06, vertexColors: true, transparent: true, opacity: .6, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(dust);

  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bloom = new UnrealBloomPass(new THREE.Vector2(W, H), .75, .5, .72); composer.addPass(bloom);
  composer.addPass(new OutputPass());
} else {
  canvas.style.display = 'none';
  document.body.style.background = 'radial-gradient(80% 60% at 70% 30%,#1E2748,#0B1022)';
}

// etiquetas de las piezas del actuador
ES_LB.forEach(t => { const d = document.createElement('div'); d.className = 'lbl'; d.textContent = t; $('#labels').appendChild(d); partLabels.push(d); });
{ const pl = document.documentElement.lang; if (pl === 'ca' || pl === 'en') setLang(pl); }

/* ---------------- Scroll y estaciones ---------------- */
const secs = $$('main section');
const navLinks = $$('nav.main a');
let S = 0, Starget = 0, lastIdx = -1, lastY = scrollY, vel = 0;
function measure() {
  const mid = scrollY + innerHeight / 2;
  const cs = secs.map(s => s.offsetTop + s.offsetHeight / 2);
  if (mid <= cs[0]) return 0;
  for (let i = 0; i < cs.length - 1; i++) if (mid < cs[i + 1]) return i + (mid - cs[i]) / (cs[i + 1] - cs[i]);
  return cs.length - 1;
}
function secProgress(i) { const s = secs[i]; return clamp((scrollY + innerHeight * .55 - s.offsetTop) / s.offsetHeight); }

const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), look = new THREE.Vector3(), camPos = new THREE.Vector3();
function pose(i, outPos, outTgt) {
  const st = ST[i], g = GP[st.g];
  outTgt.copy(g); if (st.tgt) outTgt.add(tmpA.set(...st.tgt));
  tmpB.set(...st.off); if (st.moff && innerWidth <= 760) tmpB.set(...st.moff); outPos.copy(outTgt).add(tmpB);
  return st;
}

/* ---------------- Veta de oro entre secciones ---------------- */
const crackP = $('#crackP');
function crack() {
  if (RM) return;
  let y = rnd(250, 750), x = -10, d = `M${x} ${y}`;
  while (x < 1010) { x += rnd(30, 90); y += rnd(-60, 60); y = clamp(y, 120, 880); d += ` L${x.toFixed(0)} ${y.toFixed(0)}`; if (Math.random() < .2) { const bx = x + rnd(-10, 20), by = y + rnd(-50, 50); d += ` M${x.toFixed(0)} ${y.toFixed(0)} L${bx.toFixed(0)} ${by.toFixed(0)} M${x.toFixed(0)} ${y.toFixed(0)}`; } }
  crackP.setAttribute('d', d);
  const L = crackP.getTotalLength();
  crackP.style.strokeDasharray = L; crackP.animate([{ strokeDashoffset: L, opacity: 1 }, { strokeDashoffset: 0, opacity: 1, offset: .55 }, { strokeDashoffset: 0, opacity: 0 }], { duration: 1500, easing: 'cubic-bezier(.22,.8,.24,1)', fill: 'forwards' });
}

function onSection(i, prev) {
  navLinks.forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + secs[i].id));
  if (prev < 0) return;
  snd.whoosh(i > prev); snd.bell(SCALE[i % SCALE.length], .4);
  crack();
  flash = 1;
}

/* ---------------- Interacción ---------------- */
const mouse = new THREE.Vector2(), mSm = new THREE.Vector2();
const ray = new THREE.Raycaster();
let hotFam = -1, flash = 0, heroKick = 0, spin = 0, dragging = false, dragX = 0, actYaw = 0;
const cur = $('#cursor');
addEventListener('pointermove', e => {
  mouse.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  cur.style.transform = `translate(${e.clientX}px,${e.clientY}px)`;
}, { passive: true });
const famCards = $$('.prod');
function setHot(i) {
  if (i === hotFam) return; hotFam = i;
  famCards.forEach(c => c.classList.toggle('hot', +c.dataset.p === i));
  if (i >= 0) snd.tick(900 + i * 220);
}
famCards.forEach(c => { c.addEventListener('mouseenter', () => setHot(+c.dataset.p)); c.addEventListener('mouseleave', () => setHot(-1)); });
$$('.svc,.princ .card,.steps li').forEach(c => c.addEventListener('mouseenter', () => snd.tick(1300)));
canvas.style.pointerEvents = 'none';
addEventListener('pointerdown', e => { if (e.target.closest('a,button,input,textarea,select,label,form,.card,header')) return; dragging = true; dragX = e.clientX; });
addEventListener('pointerup', () => dragging = false);
addEventListener('pointermove', e => { if (!dragging) return; spin += (e.clientX - dragX) * .12; actYaw += (e.clientX - dragX) * .012; dragX = e.clientX; snd.speed(Math.abs(spin) * 30); }, { passive: true });
addEventListener('click', e => {
  if (e.target.closest('a,button,input,textarea,select,label,form,.card')) return;
  heroKick = 1; snd.bell(SCALE[Math.floor(Math.random() * SCALE.length)] / 2, .5);
  if (hotFam >= 0) famCards[hotFam].scrollIntoView({ behavior: RM ? 'auto' : 'smooth', block: 'center' });
});

/* ---------------- Bucle ---------------- */
const steps = $$('#steps li');
const clock = new THREE.Clock();
let first = true;
function frame() {
  const dt = Math.min(clock.getDelta(), .05), t = clock.elapsedTime;
  Starget = measure();
  S = RM ? Starget : lerp(S, Starget, 1 - Math.pow(.0009, dt));
  const idx = Math.round(Starget);
  if (idx !== lastIdx) { onSection(idx, lastIdx); lastIdx = idx; }
  vel = lerp(vel, Math.abs(scrollY - lastY) / Math.max(dt, .001) / 10, .1); lastY = scrollY; snd.speed(vel);
  $('#prog').style.transform = `scaleX(${clamp(scrollY / (document.documentElement.scrollHeight - innerHeight))})`;
  $('#top').classList.toggle('solid', scrollY > 40);

  // pasos del método
  const mp = secProgress(2), active = clamp(Math.floor(mp * 4.2), 0, 3);
  steps.forEach((li, i) => li.classList.toggle('on', i === active && mp > 0.05 && mp < 1));

  if (!ok3d) { requestAnimationFrame(frame); return; }
  mSm.lerp(mouse, .05);
  flash = Math.max(0, flash - dt * 1.6); heroKick = Math.max(0, heroKick - dt * 1.2);

  // cámara entre estaciones
  const i0 = clamp(Math.floor(S), 0, ST.length - 1), i1 = Math.min(i0 + 1, ST.length - 1), f = smooth(clamp(S - i0));
  const pA = new THREE.Vector3(), tA = new THREE.Vector3(), pB = new THREE.Vector3(), tB = new THREE.Vector3();
  const sA = pose(i0, pA, tA), sB = pose(i1, pB, tB);
  camPos.lerpVectors(pA, pB, f); look.lerpVectors(tA, tB, f);
  // al cruzar entre grupos lejanos, la cámara se eleva un poco
  if (sA.g !== sB.g) camPos.y += Math.sin(f * Math.PI) * 2.2;
  camPos.x += mSm.x * .6; camPos.y += mSm.y * .4;
  camera.position.copy(camPos); camera.lookAt(look);
  const wide = W > 760;
  const sx = wide ? lerp(sA.sx, sB.sx, f) : 0, sy = wide ? lerp(sA.sy, sB.sy, f) : lerp(sA.msy ?? sA.sy * 1.6, sB.msy ?? sB.sy * 1.6, f);
  camera.setViewOffset(W, H, -sx * W, sy * H, W, H);

  // portada: actuador real girando (arrastrable)
  const hero = groups[0].userData.obj;
  if (hero.userData.grow !== undefined) hero.userData.grow = Math.min(1, hero.userData.grow + dt * .7);
  spin = lerp(spin, 0, dragging ? 0 : .04);
  hero.rotation.y += dt * (RM ? 0 : .16) + spin * dt + mSm.x * dt * .2;
  const g0 = hero.userData.grow ?? 0; hero.scale.setScalar(Math.max(.01, smooth(g0)));
  hero.userData.gold.opacity = .4 + .2 * Math.sin(t * 1.6) + flash * .4 + heroKick * .4;
  const G0 = groups[0].userData;
  G0.halo.scale.setScalar(1 + .04 * Math.sin(t * 2));
  G0.tubes.forEach((m, i) => m.scale.y = .92 + .08 * Math.sin(t * 1.3 + i * 2));
  const ha = G0.act; ha.rotation.y += dt * (RM ? 0 : .6); ha.position.y = 1.55 + Math.sin(t * 1.1) * .12; ha.scale.setScalar(Math.max(.01, smooth(g0)));
  const scanY = RM ? 0 : 2.1 - ((t * .45) % 1) * 4.4; G0.scan.position.y = scanY; G0.scan.material.opacity = .03 + .02 * Math.sin(t * 9);
  const jw = new THREE.Vector3();
  heroJoints.forEach(h => {
    h.sp.getWorldPosition(jw); const lit = Math.max(0, 1 - Math.abs(jw.y - (GP[0].y + scanY)) / .35);
    h.lit = Math.max(lit, (h.lit || 0) - dt * .5); h.sp.scale.setScalar(.03 + h.lit * .05); h.sp.material.opacity = .25 + h.lit * .75;
    h.wp = jw.clone();
  });
  const sph = groups[4].userData.obj;
  sph.rotation.y += dt * (RM ? 0 : .12); sph.userData.gold.emissiveIntensity = .55 + .35 * Math.sin(t * 1.6) + flash * 1.2;

  // actuador: despiece según el scroll
  const e = smooth(clamp(S - 1)) * (1 - smooth(clamp(S - 3.4)));
  const act = groups[1].userData.obj;
  act.rotation.y = -.65 + (RM ? 0 : t * .08) + mSm.x * .2 + actYaw;
  actParts.forEach((p, i) => {
    p.position.z = lerp(p.userData.za, p.userData.ze, e);
    if (i === 4 || i === 5) p.rotation.z += dt * (RM ? 0 : (i === 4 ? .9 : 1.6));
  });
  actParts[0].userData.mats.forEach(m => m.opacity = 1 - e * .82);
  // pieza resaltada según el paso
  const hl = [[1, 2], [1], [5, 6, 7], [8]][active];
  const near = 1 - clamp(Math.abs(S - 2));
  actParts.forEach((p, i) => { const on = hl.includes(i) ? near : 0; p.scale.setScalar(1 + on * .06 * (1 + Math.sin(t * 5)) / 2); });

  // familia en órbita
  const g2 = groups[2];
  g2.userData.core.rotation.y += dt * .3;
  g2.userData.core.userData.gold.emissiveIntensity = .7 + .3 * Math.sin(t * 2);
  famItems.forEach((it, i) => {
    it.userData.ang += dt * (RM ? 0 : (hotFam >= 0 ? .04 : .16));
    const ang = it.userData.ang;
    it.position.set(Math.cos(ang) * it.userData.R, Math.sin(t * .8 + i) * .2, Math.sin(ang) * it.userData.R);
    it.rotation.y += dt * .6; it.rotation.x = Math.sin(t * .5 + i) * .3;
    const target = i === hotFam ? 1.35 : 1; it.scale.setScalar(lerp(it.scale.x, target, .12));
  });
  if (scanPlane) scanPlane.position.y = Math.sin(t * 1.4) * .5;
  // raycast sobre la familia (solo si está cerca)
  if (Math.abs(S - 4.5) < 1 && matchMedia('(hover:hover)').matches) {
    ray.setFromCamera(mouse, camera);
    const hits = ray.intersectObjects(famItems.map(it => it.userData.hit), false);
    const overCard = document.querySelector('.prod:hover');
    if (!overCard) setHot(hits.length ? hits[0].object.userData.i : -1);
    document.body.style.cursor = hits.length && !overCard ? 'pointer' : '';
  }

  // mapa: arcos que se dibujan con el avance
  const cp = clamp((S - 5.2) / 1.0);
  arcs.forEach(l => { const k = l.userData.ph === 1 ? clamp(cp * 1.6) : clamp(cp * 1.6 - .6); l.geometry.setDrawRange(0, Math.floor(49 * k)); });
  if (pulseRing) { const k = (t * .6) % 1; pulseRing.scale.setScalar(1 + k * 4); pulseRing.material.opacity = 1 - k; }
  groups[3].userData.plane.rotation.z = mSm.x * .08;

  // luces y polvo
  scene.userData.rim.position.set(look.x - 4, look.y + 2, look.z - 3);
  scene.userData.warm.position.set(look.x + 3, look.y - 1, look.z + 4);
  scene.userData.warm.intensity = 18 + flash * 60;
  dust.rotation.z = t * .01; dust.position.y = Math.sin(t * .2) * .3;
  bloom.strength = .75 + flash * .6; bloom.threshold = S < 3.4 ? .93 : .72;

  composer.render();
  camera.updateMatrixWorld();

  // etiquetas en pantalla
  const showP = e > .55 && S > 1.55 && S < 2.55;
  const lb = labelsText();
  actParts.forEach((p, i) => {
    const el = partLabels[i];
    if (!showP || (W < 760 && i % 2)) { el.style.opacity = 0; return; }
    const an = p.userData.anchor; const v = new THREE.Vector3(an[0], an[1], 0); p.localToWorld(v); v.project(camera);
    const x = (v.x * .5 + .5) * W, y = (-v.y * .5 + .5) * H;
    el.style.transform = `translate(${x + 16}px,${y - 12}px)`; el.style.opacity = v.z < 1 ? (hl.includes(i) && near > .5 ? 1 : .82) : 0;
    el.style.borderColor = hl.includes(i) && near > .5 ? '#F0C14B' : '';
  });
  const showC = Math.abs(S - 6) < .6;
  cityLabels.forEach(c => {
    if (!showC) { c.el.style.opacity = 0; return; }
    const v = c.obj.getWorldPosition(new THREE.Vector3()).project(camera);
    c.el.style.transform = `translate(${(v.x * .5 + .5) * W + 10}px,${(-v.y * .5 + .5) * H - 10}px)`; c.el.style.opacity = W < 760 ? .7 : 1;
  });

  const showJ = S < .6;
  heroJoints.forEach(h => {
    if (!h.el) return;
    if (!showJ || !h.wp) { h.el.style.opacity = 0; return; }
    const v = h.wp.clone().project(camera);
    h.el.style.transform = `translate(${(v.x * .5 + .5) * W + 14}px,${(-v.y * .5 + .5) * H - 12}px)`;
    h.el.style.opacity = W < 760 ? 0 : Math.min(1, h.lit * 1.4);
  });
  if (first) { first = false; $('#loader').classList.add('off'); }
  requestAnimationFrame(frame);
}

addEventListener('resize', () => {
  W = innerWidth; H = innerHeight; mobile = W < 760;
  if (!ok3d) return;
  camera.aspect = W / H; camera.fov = mobile ? 50 : 40; camera.updateProjectionMatrix();
  renderer.setSize(W, H, false); composer.setSize(W, H);
});

/* ---------------- Aparición del texto ---------------- */
const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .15 });
$$('.reveal').forEach(el => io.observe(el));

/* ---------------- Menú móvil ---------------- */
const nav = $('#nav'), mb = $('#menuBtn');
mb.addEventListener('click', () => { const o = nav.classList.toggle('open'); mb.setAttribute('aria-expanded', String(o)); });
navLinks.forEach(a => a.addEventListener('click', () => { nav.classList.remove('open'); mb.setAttribute('aria-expanded', 'false'); }));

/* ---------------- Formulario de contacto ---------------- */
const MAIL = 'info@kintsucorporation.es';
$('#form').addEventListener('submit', ev => {
  ev.preventDefault();
  const f = ev.target, req = ['fName', 'fMail', 'fMsg'].map(id => $('#' + id));
  const bad = req.find(x => !x.value.trim() || (x.type === 'email' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x.value)));
  const ok = $('#fOk'); if (!bad && !ok.checked) { ok.focus(); ok.parentElement.style.color = '#FF7A70'; setTimeout(() => ok.parentElement.style.color = '', 1600); return; }
  if (bad) { bad.focus(); bad.style.borderColor = '#FF7A70'; setTimeout(() => bad.style.borderColor = '', 1600); return; }
  const svc = $('#fSvc');
  const body = [`${tr('k_n')}: ${$('#fName').value}`, `${tr('k_e')}: ${$('#fMail').value}`, `${tr('k_c')}: ${$('#fCo').value}`, `${tr('k_s')}: ${svc.options[svc.selectedIndex].textContent}`, `${tr('k_r')}: ${$('#fRobot').value}`, '', $('#fMsg').value].join('\n');
  $('#sentTxt').textContent = body;
  $('#sent').classList.add('on');
  snd.bell(659.25, .5); setTimeout(() => snd.bell(987.77, .4), 160);
  const subj = `Kintsu · ${svc.options[svc.selectedIndex].textContent}`;
  const a = document.createElement('a'); a.href = `mailto:${MAIL}?subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(body)}`; a.rel = 'noopener';
  try { a.click(); } catch (e) {}
});
$('#copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('#sentTxt').textContent); $('#copy').textContent = tr('k_copied') || 'Copiado'; } catch (e) {}
});


/* ---------------- Galería de capturas ---------------- */
const gal = $('#gal'), lb = $('#lb');
const step = d => { const w = gal.querySelector('.shot').offsetWidth + 16; gal.scrollBy({ left: d * w, behavior: RM ? 'auto' : 'smooth' }); snd.tick(1200); };
$('#gPrev').addEventListener('click', () => step(-1)); $('#gNext').addEventListener('click', () => step(1));
gal.addEventListener('keydown', e => { if (e.key === 'ArrowRight') { e.preventDefault(); step(1); } if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); } });
$$('.zoom').forEach(b => b.addEventListener('click', () => { lb.querySelector('img').src = b.dataset.src; lb.classList.add('on'); snd.bell(784, .3); }));
lb.addEventListener('click', () => lb.classList.remove('on'));
addEventListener('keydown', e => { if (e.key === 'Escape') lb.classList.remove('on'); });
$$('[data-maker]').forEach(a => a.addEventListener('click', () => { const s = $('#fSvc'); s.value = 'Piloto para fabricantes'; s.dispatchEvent(new Event('change', { bubbles: true })); }));
$$('[data-demo]').forEach(a => a.addEventListener('click', () => { const s = $('#fSvc'); s.value = 'Demo de la herramienta'; s.dispatchEvent(new Event('change', { bubbles: true })); }));

requestAnimationFrame(frame);
setTimeout(() => $('#loader').classList.add('off'), 6000);
