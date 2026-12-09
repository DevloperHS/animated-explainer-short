// characters.js — Noor (developer) and Pip (agent robot).
// apply(P) writes every transform absolutely from P, so it is idempotent. No randomness, no clocks.
//
// Conventions: yaw 0 faces +z. "L" is the character's own left (+x). pos is the floor point.
// P.squash: signed, 0 = none, +0.1 = 10% squashed. P.treadPhase: metres travelled.
// P.seated 1 = perched on a stool with seat top at y 0.50. P.holding: 'none'|'report'|'clipboard'.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = k => k * k * (3 - 2 * k);
const TAU = Math.PI * 2;
export const CAST = {};   // the live rigs, so fx can carry a prop from one hand to the other
// optional accents riding on the gesture spec
const extras = g => Object.assign({ beat: 0, hold: 0, side: 1, lean: 0, roll: 0, pitch: 0, hop: 0, free: false, glance: null }, typeof g === 'object' ? g : null);
const FREE_HANDS = ['idle', 'palmUp', 'shrug', 'armsUp', 'wave', 'pointUp', 'countOne', 'countTwo', 'countThree', 'pointScreen', 'twirl', 'nod'];

// deep numeric lerp of plain objects / arrays; non-numbers switch at the midpoint
function mix(a, b, k) {
  if (typeof a === 'number') return lerp(a, b, k);
  if (Array.isArray(a)) return a.map((v, i) => mix(v, b[i], k));
  if (a && typeof a === 'object') { const o = {}; for (const key in a) o[key] = mix(a[key], b[key], k); return o; }
  return k < 0.5 ? a : b;
}
function blendSpec(spec, fallback, table) {
  if (typeof spec === 'string') spec = { a: spec, b: spec, k: 1 };
  const a = spec && table[spec.a] ? spec.a : (spec && table[spec.b] ? spec.b : fallback);
  const b = spec && table[spec.b] ? spec.b : a;
  const k = clamp(spec && spec.k != null ? spec.k : 1);
  return { a, b, k };
}

/* ---------------------------------------------------------------- rig: one skinned mesh per material */
class Rig {
  constructor() { this.root = new THREE.Group(); this.bones = []; this.parts = {}; }
  bone(parent = this.root, x = 0, y = 0, z = 0) {
    const b = new THREE.Bone(); b.position.set(x, y, z); parent.add(b);
    b.userData.i = this.bones.push(b) - 1; return b;
  }
  // geometry is given in bone-local space after (pos, rot, scale)
  add(bone, geo, color, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], layer = 'lit') {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(new THREE.Matrix4().compose(V(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), V(...scale)));
    let n = null;
    if (layer === 'skin') {               // weld by position -> smooth normals, no facets
      g.computeVertexNormals();
      const P = g.attributes.position, N = g.attributes.normal, acc = new Map(), key = i => `${Math.round(P.getX(i) * 4e4)},${Math.round(P.getY(i) * 4e4)},${Math.round(P.getZ(i) * 4e4)}`;
      for (let i = 0; i < P.count; i++) { const k = key(i), a = acc.get(k) || [0, 0, 0]; a[0] += N.getX(i); a[1] += N.getY(i); a[2] += N.getZ(i); acc.set(k, a); }
      n = new Float32Array(P.count * 3);
      for (let i = 0; i < P.count; i++) { const a = acc.get(key(i)), l = Math.hypot(a[0], a[1], a[2]) || 1; n.set([a[0] / l, a[1] / l, a[2] / l], i * 3); }
    }
    (this.parts[layer] ||= []).push({ g, bone: bone.userData.i, color: new THREE.Color(color), n });
  }
  build(materials) {
    const skeleton = new THREE.Skeleton(this.bones, this.bones.map(() => new THREE.Matrix4()));
    for (const layer in this.parts) {
      const list = this.parts[layer];
      const n = list.reduce((s, p) => s + p.g.attributes.position.count, 0);
      const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
      const nrm = list[0].n ? new Float32Array(n * 3) : null;
      let o = 0;
      for (const p of list) {
        if (nrm) nrm.set(p.n, o * 3);
        pos.set(p.g.attributes.position.array, o * 3);
        for (let i = 0; i < p.g.attributes.position.count; i++, o++) {
          col.set([p.color.r, p.color.g, p.color.b], o * 3); si[o * 4] = p.bone; sw[o * 4] = 1;
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
      if (nrm) g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); else g.computeVertexNormals();
      const m = new THREE.SkinnedMesh(g, materials[layer]);
      m.frustumCulled = false;
      this.root.add(m); m.bind(skeleton, new THREE.Matrix4());
    }
  }
  stats() {
    let tris = 0, draws = 0;
    this.root.traverse(o => {
      if (o.isSprite) { draws++; tris += 2; return; }
      if (!o.isMesh) return;
      const g = o.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3;
      draws++; tris += n * (o.isInstancedMesh ? o.instanceMatrix.count : 1);
    });
    return { tris: Math.round(tris), draws, bones: this.bones.length };
  }
}
// self-light a fraction of the surface colour so faces stay readable against the sunset back-light
function lifted(lift) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * ${lift.toFixed(3)};`);
  };
  m.customProgramCacheKey = () => 'lift' + lift;
  return m;
}
function smoothLifted(lift) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * ${lift.toFixed(3)};`);
  };
  m.customProgramCacheKey = () => 'skin' + lift;
  return m;
}
const mats = () => ({ skin: smoothLifted(0.58), lit: lifted(0.14), eye: lifted(0.45), flat: new THREE.MeshBasicMaterial({ vertexColors: true }) });

/* ---------------------------------------------------------------- geometry helpers */
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt, rb, h, n = 8, open = false) => new THREE.CylinderGeometry(rt, rb, h, n, 1, open);
const sph = (r, w = 8, h = 6, ...a) => new THREE.SphereGeometry(r, w, h, ...a);
const ico = (r, d = 0) => new THREE.IcosahedronGeometry(r, d);
const torus = (r, t, a = 5, b = 16, arc = TAU) => new THREE.TorusGeometry(r, t, a, b, arc);
function chamfer(w, h, d, c) {
  const s = new THREE.Shape(), x = w / 2 - c, y = h / 2 - c, e = c * 0.8;
  s.moveTo(-x + e, -y); s.lineTo(x - e, -y); s.lineTo(x, -y + e); s.lineTo(x, y - e);
  s.lineTo(x - e, y); s.lineTo(-x + e, y); s.lineTo(-x, y - e); s.lineTo(-x, -y + e);
  const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * c, bevelEnabled: true, bevelThickness: c, bevelSize: c, bevelSegments: 1 });
  g.translate(0, 0, -(d - 2 * c) / 2);
  return g;
}
function canvasTex(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return { c, g: c.getContext('2d'), tex, key: null };
}
function radialTex(stops) {
  const t = canvasTex(64, 64), gr = t.g.createRadialGradient(32, 32, 0, 32, 32, 32);
  stops.forEach(([o, c]) => gr.addColorStop(o, c)); t.g.fillStyle = gr; t.g.fillRect(0, 0, 64, 64);
  return t.tex;
}
function blobShadow(w, d) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({
    map: radialTex([[0, 'rgba(40,16,8,0.55)'], [0.55, 'rgba(40,16,8,0.32)'], [1, 'rgba(40,16,8,0)']]),
    transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.012; m.renderOrder = 1;
  return m;
}

const UP = V(0, 1, 0);
const _m = new THREE.Matrix4();
// orient bone so local +y = yDir, local +z as close to zHint as possible
function aim(bone, yDir, zHint) {
  const y = yDir.clone().normalize();
  let z = zHint.clone().addScaledVector(y, -zHint.dot(y));
  if (z.lengthSq() < 1e-6) z = V(1, 0, 0).addScaledVector(y, -y.x);
  z.normalize();
  _m.makeBasis(y.clone().cross(z), y, z);
  bone.quaternion.setFromRotationMatrix(_m);
}
// two-bone IK; bones are siblings, geometry runs along -y from each bone origin
function ik(upper, lower, from, to, pole, l1, l2) {
  const d = to.clone().sub(from); let len = d.length(); d.normalize();
  len = clamp(len, Math.abs(l1 - l2) + 0.02, l1 + l2 - 0.002);
  const a = (l1 * l1 - l2 * l2 + len * len) / (2 * len), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const p = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
  const mid = from.clone().addScaledVector(d, a).addScaledVector(p, h);
  const end = from.clone().addScaledVector(d, len);
  upper.position.copy(from); aim(upper, from.clone().sub(mid), p);
  lower.position.copy(mid); aim(lower, mid.clone().sub(end), p);
  return { mid, end };
}

/* ================================================================ NOOR */
// expression: lid/low = upper/lower lid closure, brow: y offset, ang (+ = inner ends up), asym, mc = mouth corner curve
const NX = (o) => Object.assign({ lidL: 0.08, lidR: 0.08, low: 0.05, by: 0, bang: 0.05, basym: 0, mc: 0.25, mo: 0, mw: 1, mouth: 'smile', iris: 1, blush: 1, pitch: 0, roll: 0, lean: 0, shrug: 0 }, o);
export const NOOR_EXPR = {
  neutral: NX({}),
  exasperated: NX({ lidL: 0, lidR: 0, low: 0, by: 0.016, bang: 0.34, mc: -0.7, mo: 0.55, mouth: 'shout', iris: 0.82, pitch: -0.05, roll: 0.07, shrug: 0.02 }),
  deadpan: NX({ lidL: 0.48, lidR: 0.48, low: 0.12, by: -0.014, bang: 0, mc: -0.06, mouth: 'flat', pitch: 0.06, roll: -0.03, blush: 0.6 }),
  explaining: NX({ lidL: 0.05, lidR: 0.05, by: 0.012, bang: 0.1, basym: 0.012, mc: 0.55, mouth: 'smile', roll: 0.05 }),
  wince: NX({ lidL: 0.97, lidR: 0.68, low: 0.55, by: -0.004, bang: 0.42, basym: -0.008, mc: -0.55, mouth: 'grit', mw: 1.1, pitch: 0.1, roll: 0.14, shrug: 0.035, lean: -0.05 }),
  worried: NX({ lidL: 0.12, lidR: 0.12, by: 0.008, bang: 0.48, mc: -0.5, mouth: 'wobble', iris: 0.92, pitch: 0.09, roll: -0.07, shrug: 0.015 }),
  determined: NX({ lidL: 0.22, lidR: 0.22, low: 0.2, by: -0.008, bang: -0.38, mc: 0.35, mouth: 'smirk', pitch: 0.05, lean: 0.07 }),
  delighted: NX({ lidL: 0.02, lidR: 0.02, low: 0.46, by: 0.02, bang: 0.12, mc: 1, mo: 0.6, mouth: 'grin', iris: 1.08, blush: 1.35, pitch: -0.07, roll: 0.05 }),
};

// hand: p wrist target relative to shoulder centre, e elbow pole, f finger direction, n palm normal,
// c curl [thumb,index,middle,ring] 0 = straight 1 = curled, s finger spread
const H = (p, e, f, n, c, s = 0) => ({ p, e, f, n, c, s });
const RELAX = [0.25, 0.25, 0.35, 0.45], FIST = [0.85, 1, 1, 1], OPEN = [0, 0, 0, 0];
const POINT = [0.8, 0, 1, 1], ONE = [0.85, 0, 1, 1], TWO = [0.85, 0, 0, 1], THREE_ = [0.85, 0, 0, 0];
const mirrorX = v => [-v[0], v[1], v[2]];
const sideHand = (s, seated) => seated > 0.5
  ? H([s * 0.15, -0.34, 0.2], [s, -0.2, -0.5], [-s * 0.2, -0.3, 1], [0, -1, 0], RELAX)
  : H([s * 0.245, -0.43, 0.035], [s * 0.5, 0, -1], [s * 0.05, -1, 0.1], [-s, 0, 0], RELAX);
const NG = (o) => Object.assign({ lean: 0, twist: 0, pitch: 0, roll: 0, lid: 0 }, o);
const countPose = (c, t, s) => (seated) => NG({
  L: H([0.175, 0.02 + 0.006 * Math.sin(t * 5), 0.27], [0.5, -1, 0.1], [0.08, 1, 0], [-0.1, 0, 1], c, s),
  R: sideHand(-1, seated), roll: 0.03,
});
const NOOR_G = {
  idle: (t, se) => NG({ L: sideHand(1, se), R: sideHand(-1, se) }),
  typing: (t) => {
    const k = (ph) => 0.5 + 0.5 * Math.sin(t * 21 + ph);
    return NG({
      L: H([0.1, -0.21 + 0.014 * k(0), 0.3], [1, -0.5, -0.3], [-0.12, -0.15, 1], [0, -1, 0], [0.2, 0.15 + 0.4 * k(1), 0.15 + 0.4 * k(3), 0.2 + 0.3 * k(5)], 0.3),
      R: H([-0.1, -0.21 + 0.014 * k(Math.PI), 0.3], [-1, -0.5, -0.3], [0.12, -0.15, 1], [0, -1, 0], [0.2, 0.15 + 0.4 * k(4), 0.15 + 0.4 * k(0), 0.2 + 0.3 * k(2)], 0.3),
      lean: 0.12, pitch: 0.07,
    });
  },
  pointScreen: (t) => NG({
    R: H([-0.47, 0.05, 0.24], [-0.2, -1, 0], [-1, 0.08, 0.12], [0, -0.3, 1], POINT),
    L: H([0.23, -0.18, 0.22], [1, -0.6, -0.2], [0.8, 0.1, 0.55], [0, 0.65, 0.75], OPEN, 0.8), twist: -0.14, roll: 0.05,
  }),
  palmUp: (t, se) => NG({
    L: H([0.27, -0.14, 0.24], [0.8, -1, -0.2], [0.85, -0.05, 0.5], [0, 0.65, 0.75], OPEN, 1),
    R: H([-0.27, -0.14, 0.24], [-0.8, -1, -0.2], [-0.85, -0.05, 0.5], [0, 0.65, 0.75], OPEN, 1), roll: 0.06,
  }),
  twirl: (t, se) => NG({
    L: H([0.22 + 0.045 * Math.cos(t * 9), -0.05 + 0.045 * Math.sin(t * 9), 0.27], [0.7, -1, 0], [0.1, 1, 0.35], [-0.2, 0, 1], POINT),
    R: sideHand(-1, se), roll: 0.04,
  }),
  countOne: (t, se) => countPose(ONE, t, 0)(se),
  countTwo: (t, se) => countPose(TWO, t, 1)(se),
  countThree: (t, se) => countPose(THREE_, t, 0.8)(se),
  facepalm: (t, se) => NG({
    // palm over one brow and temple; the other eye and the mouth stay visible
    L: H([0.115, 0.15, 0.235], [0.8, -0.8, 0.4], [-0.72, 0.7, -0.05], [-0.1, 0, -1], [0.1, 0.06, 0.08, 0.15], 0.9),
    R: sideHand(-1, se), pitch: 0.2, roll: -0.1, lean: 0.04, lid: 0.92,
  }),
  takeCard: () => NG({
    L: H([0.15, -0.27, 0.4], [1, -0.7, -0.2], [-0.25, 0.2, 1], [-1, 0.2, 0], [0.3, 0.35, 0.45, 0.55]),
    R: H([-0.1, -0.2, 0.28], [-1, -0.6, -0.2], [0.5, 0.2, 1], [1, 0.3, 0], RELAX), lean: 0.36, pitch: 0.03,
  }),
  handOver: () => NG({
    L: H([0.14, -0.27, 0.43], [1, -0.8, -0.2], [-0.15, 0.05, 1], [-0.4, 1, 0], [0.2, 0.3, 0.4, 0.5]),
    R: H([-0.2, -0.3, 0.18], [-1, -0.4, -0.5], [0.1, -0.3, 1], [1, 0, 0], RELAX), lean: 0.36, pitch: 0.02,
  }),
  fistPump: (t, se) => {
    const p = Math.abs(Math.sin(t * 8));
    return NG({
      L: H([0.22, -0.1 + 0.09 * p, 0.22], [0.7, -1, 0], [0, 1, 0.15], [-1, 0, 0.2], FIST),
      R: H([-0.2, -0.22, 0.2], [-1, -0.5, -0.4], [0.1, 0.5, 1], [1, 0, 0], FIST), roll: 0.08, lean: 0.03 - 0.03 * p,
    });
  },
  reachDesk: () => NG({
    L: H([0.13, -0.43, 0.34], [1, -0.5, -0.2], [-0.2, -0.35, 1], [-0.2, -1, 0], [0.15, 0.2, 0.3, 0.4]),
    R: H([-0.22, -0.3, 0.14], [-1, -0.4, -0.5], [0.1, -0.5, 1], [1, 0, 0], RELAX), lean: 0.3, pitch: -0.14, roll: 0.06,
  }),
  highFive: (t, se) => NG({
    L: H([0.27, -0.2, 0.43], [0.9, -0.8, 0], [0.1, 0.75, 0.65], [-0.15, -0.65, 0.75], OPEN, 1),
    R: sideHand(-1, se), lean: 0.36, twist: -0.08, roll: 0.05,
  }),
};
export const NOOR_GESTURES = Object.keys(NOOR_G);

// head surface (head-local, centre origin)
const HR = [0.165, 0.178, 0.155];
const jaw = y => y < 0 ? 1 - 0.2 * Math.pow(Math.min(1, -y / HR[1]), 2) : 1;
const faceZ = (x, y) => HR[2] * Math.sqrt(Math.max(0, 1 - Math.pow(x / (HR[0] * jaw(y)), 2) - Math.pow(y / HR[1], 2)));

function drawMouth(M, s) {
  const key = JSON.stringify(s);
  if (M.key === key) return; M.key = key;
  const g = M.g, cx = 128, cy = 80;
  g.clearRect(0, 0, 256, 160);
  g.lineCap = g.lineJoin = 'round';
  const LIP = '#5A1418', DARK = '#2E080C', TEETH = '#FFF8EE', TONGUE = '#E4716A';
  const c = s.mc;
  // open mouth from half width, top height, bottom depth, corner lift
  const open = (w, top, bot, lift, teethTop = 0, teethBot = 0, tongue = 0) => {
    const path = () => {
      g.beginPath(); g.moveTo(cx - w, cy - lift);
      g.bezierCurveTo(cx - w * 0.5, cy - top, cx + w * 0.5, cy - top, cx + w, cy - lift);
      g.bezierCurveTo(cx + w * 0.8, cy + bot * 1.25, cx - w * 0.8, cy + bot * 1.25, cx - w, cy - lift);
      g.closePath();
    };
    path(); g.fillStyle = DARK; g.fill();
    g.save(); path(); g.clip();
    if (tongue) { g.fillStyle = TONGUE; g.beginPath(); g.ellipse(cx, cy + bot, w * 0.65, tongue, 0, 0, TAU); g.fill(); }
    g.fillStyle = TEETH;
    const yTop = cy - Math.max(top * 0.75, lift) - 6;
    if (teethTop) g.fillRect(cx - w, yTop, w * 2, (cy - top * 0.7 - yTop) + teethTop);
    if (teethBot) g.fillRect(cx - w, cy + bot * 0.9 - teethBot, w * 2, 60);
    g.restore();
    path(); g.strokeStyle = LIP; g.lineWidth = 9; g.stroke();
  };
  const line = (w, mid, lift, wd = 15) => {
    g.beginPath(); g.moveTo(cx - w, cy - lift);
    g.quadraticCurveTo(cx, cy + mid, cx + w, cy - lift);
    g.strokeStyle = LIP; g.lineWidth = wd; g.stroke();
  };
  const v = s.v;
  if (v === 'A') line(40, c * 14 + 2, c * 10, 15);
  else if (v === 'B') open(50, 12, 20, c * 12, 12, 10);
  else if (v === 'C') open(48, 20, 38, c * 12, 11, 0, 14);
  else if (v === 'D') open(58, 26, 62, c * 12, 15, 0, 24);
  else if (v === 'E') open(36, 30, 42, c * 5, 7, 0, 13);
  else if (v === 'F') { open(20, 22, 22, 0); g.strokeStyle = LIP; g.lineWidth = 13; g.beginPath(); g.ellipse(cx, cy, 23, 22, 0, 0, TAU); g.stroke(); }
  else if (v === 'G') { open(42, 10, 12, c * 8, 16); line(34, 28, -11, 12); }
  else if (v === 'H') { open(46, 20, 40, c * 10, 9, 0, 10); g.fillStyle = TONGUE; g.beginPath(); g.ellipse(cx, cy - 2, 20, 15, 0, 0, TAU); g.fill(); }
  else if (s.mouth === 'grin') open(66, 2, 54, 22, 24, 0, 18);
  else if (s.mouth === 'shout') open(44, 22, 28, -16, 11, 0, 12);
  else if (s.mouth === 'grit') {
    open(60, 18, 22, -10, 22, 22);
    g.strokeStyle = '#9A6A60'; g.lineWidth = 4; g.beginPath(); g.moveTo(cx - 52, cy + 5); g.lineTo(cx + 52, cy + 3); g.stroke();
  } else if (s.mouth === 'wobble') {
    g.beginPath(); g.moveTo(cx - 42, cy + 10);
    g.bezierCurveTo(cx - 20, cy - 24, cx - 6, cy + 12, cx + 10, cy - 4);
    g.bezierCurveTo(cx + 24, cy - 18, cx + 34, cy - 2, cx + 42, cy + 10);
    g.strokeStyle = LIP; g.lineWidth = 11; g.stroke();
  } else if (s.mouth === 'smirk') {
    g.beginPath(); g.moveTo(cx - 40, cy + 4); g.quadraticCurveTo(cx + 5, cy + 18, cx + 46, cy - 16);
    g.strokeStyle = LIP; g.lineWidth = 13; g.stroke();
  } else if (s.mouth === 'o') open(18, 24, 24, 0);
  else if (s.mouth === 'flat') line(38, 0, 0);
  else if (s.mouth === 'frown') line(38, -22, -10);
  else line(46, c * 34, c * 14);
  M.tex.needsUpdate = true;
}

export function createNoor() {
  const R = new Rig(), root = R.root;
  const SKIN = '#B26E4D', SKIN_D = '#B26E4D', HAIR = '#2A1B14', HOOD = '#E3A82B', HOOD_D = '#C48C1C', CORAL = '#FF7A59',
    TEE = '#2F8F83', PANT = '#3C4A6B', CREAM = '#F3E9D6', FRAME = '#2E4A52';

  const pivot = R.bone(root);                 // chair rotation
  const hips = R.bone(pivot);
  R.add(hips, cyl(0.135, 0.115, 0.15, 8), PANT, [0, 0.0, 0], [0, 0, 0], [1, 1, 0.8]);
  const legs = [1, -1].map(s => {
    const thigh = R.bone(pivot), shin = R.bone(pivot), foot = R.bone(pivot);
    R.add(thigh, cyl(0.075, 0.058, 0.35, 7), PANT, [0, -0.175, 0]);
    R.add(shin, ico(0.06), PANT);
    R.add(shin, cyl(0.057, 0.045, 0.34, 7), PANT, [0, -0.17, 0]);
    R.add(shin, cyl(0.05, 0.05, 0.035, 7), CREAM, [0, -0.32, 0]);
    R.add(foot, chamfer(0.105, 0.075, 0.19, 0.022), CORAL, [0, -0.012, 0.035]);
    R.add(foot, box(0.11, 0.022, 0.2), CREAM, [0, -0.05, 0.037]);
    return { s, thigh, shin, foot };
  });

  // torso: origin at the hips, shoulders at +0.46
  const torso = R.bone(pivot);
  R.add(torso, cyl(0.155, 0.135, 0.36, 10), HOOD, [0, 0.21, 0], [0, 0, 0], [1, 1, 0.74]);
  R.add(torso, cyl(0.085, 0.155, 0.11, 10), HOOD, [0, 0.445, 0], [0, 0, 0], [1.12, 1, 0.74]);
  R.add(torso, cyl(0.142, 0.142, 0.055, 10), HOOD_D, [0, 0.05, 0], [0, 0, 0], [1, 1, 0.76]);
  R.add(torso, cyl(0.001, 0.064, 0.14, 3), TEE, [0, 0.42, 0.093], [Math.PI - 0.12, 0, 0], [1, 1, 0.3]);
  R.add(torso, chamfer(0.17, 0.095, 0.03, 0.012), HOOD_D, [0, 0.14, 0.098]);
  for (const s of [1, -1]) {
    R.add(torso, cyl(0.005, 0.005, 0.12, 5), CREAM, [s * 0.04, 0.34, 0.122], [-0.1, 0, s * 0.05]);
    R.add(torso, cyl(0.009, 0.009, 0.025, 5), CREAM, [s * 0.043, 0.275, 0.128]);
  }
  R.add(torso, sph(0.115, 8, 5), HOOD_D, [0, 0.455, -0.075], [0.3, 0, 0], [1.15, 0.75, 0.65]);
  R.add(torso, cyl(0.048, 0.055, 0.11, 14), SKIN, [0, 0.52, 0], [0, 0, 0], [1, 1, 1], 'skin');
  // headphones round the neck
  R.add(torso, torus(0.098, 0.016, 5, 14, Math.PI * 1.35), CORAL, [0, 0.497, 0], [-Math.PI / 2 + 0.12, 0, -Math.PI * 0.175]);
  for (const s of [1, -1]) {
    R.add(torso, cyl(0.045, 0.045, 0.036, 10), CORAL, [s * 0.098, 0.465, 0.08], [Math.PI / 2 - 0.45, 0, s * 0.35]);
    R.add(torso, cyl(0.03, 0.03, 0.042, 10), '#3A3F47', [s * 0.098, 0.465, 0.08], [Math.PI / 2 - 0.45, 0, s * 0.35]);
  }

  // arms & hands (children of torso; IK in torso space)
  const arms = [1, -1].map(s => {
    const up = R.bone(torso), lo = R.bone(torso), hand = R.bone(torso);
    R.add(up, ico(0.062, 0), HOOD);
    R.add(up, cyl(0.058, 0.047, 0.23, 7), HOOD, [0, -0.115, 0]);
    R.add(lo, ico(0.048), HOOD);
    R.add(lo, cyl(0.047, 0.04, 0.19, 7), HOOD, [0, -0.095, 0]);
    R.add(lo, cyl(0.042, 0.042, 0.04, 7), HOOD_D, [0, -0.2, 0]);
    R.add(lo, cyl(0.027, 0.025, 0.05, 10), SKIN, [0, -0.225, 0], [0, 0, 0], [1, 1, 1], 'skin');
    R.add(hand, chamfer(0.072, 0.072, 0.034, 0.012), SKIN, [0, 0.036, 0], [0, 0, 0], [1, 1, 1], 'skin');
    const finger = (x, y, w, len) => {
      const b = R.bone(hand, x, y, 0);
      R.add(b, cyl(w * 0.82, w, len, 10), SKIN, [0, len / 2, 0], [0, 0, 0], [1, 1, 1], 'skin');
      R.add(b, ico(w * 0.84, 1), SKIN, [0, len, 0], [0, 0, 0], [1, 1, 1], 'skin');
      return b;
    };
    // thumb sits on the medial side
    const thumb = finger(-s * 0.03, 0.018, 0.0135, 0.045);
    const index = finger(-s * 0.025, 0.068, 0.0125, 0.062);
    const middle = finger(0, 0.071, 0.0125, 0.066);
    const ring = finger(s * 0.025, 0.067, 0.012, 0.055);
    hand.scale.setScalar(1.2);
    return { s, up, lo, hand, f: [thumb, index, middle, ring] };
  });

  // head: bone at neck top, head centre 0.14 above it
  const neck = R.bone(torso, 0, 0.55, 0);
  const head = R.bone(neck, 0, 0.14, 0);
  {
    const g = sph(1, 40, 28), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) * HR[1];
      p.setXYZ(i, p.getX(i) * HR[0] * jaw(y), y, p.getZ(i) * HR[2]);
    }
    R.add(head, g, SKIN, [0, 0, 0], [0, 0, 0], [1, 1, 1], 'skin');
  }
  R.add(head, sph(0.021, 16, 12), SKIN, [0, -0.03, faceZ(0, -0.03) + 0.002], [0, 0, 0], [1, 0.95, 0.9], 'skin');
  // hair: bob shell open at the face, crown, swept fringe, bun + pencil
  const gap = 1.08;
  R.add(head, sph(1, 14, 7, Math.PI / 2 + gap, TAU - 2 * gap, 0.55, 1.68), HAIR, [0, 0.008, -0.008], [0, 0, 0], [0.192, 0.2, 0.184]);
  R.add(head, sph(1, 14, 4, 0, TAU, 0, 0.72), HAIR, [0, 0.01, -0.006], [0.02, 0, 0], [0.19, 0.2, 0.182]);
  const lock = (x, y, z, rz, w, h, ry = 0) => R.add(head, cyl(w, 0.004, h, 4), HAIR, [x, y, z], [-0.38, ry, rz], [1, 1, 0.4]);
  lock(-0.085, 0.138, 0.128, -0.75, 0.05, 0.1, -0.4);
  lock(-0.03, 0.147, 0.142, -0.95, 0.055, 0.12);
  lock(0.04, 0.147, 0.14, -1.15, 0.05, 0.13);
  lock(0.105, 0.115, 0.115, 0.35, 0.036, 0.1, 0.5);
  for (const s of [1, -1]) R.add(head, cyl(0.036, 0.012, 0.17, 5), HAIR, [s * 0.158, -0.04, 0.045], [0, 0, s * 0.06], [0.7, 1, 1]);
  R.add(head, ico(0.085, 1), HAIR, [0.01, 0.2, -0.075]);
  R.add(head, torus(0.062, 0.012, 4, 10), CORAL, [0.008, 0.175, -0.062], [Math.PI / 2 - 0.5, 0, 0]);
  R.add(head, cyl(0.011, 0.011, 0.25, 6), '#F5C542', [0.01, 0.222, -0.07], [0, 0, -1.05]);
  R.add(head, cyl(0.012, 0.012, 0.025, 6), '#E86F7A', [-0.108, 0.154, -0.07], [0, 0, -1.05]);
  R.add(head, cyl(0.001, 0.011, 0.035, 6), '#E8C9A0', [0.133, 0.292, -0.07], [0, 0, -1.05]);
  // eyes
  const ER = 0.047, EX = 0.062, EY = 0.016, EZ = 0.128;
  const eyes = [1, -1].map(s => {
    const e = R.bone(head, s * EX, EY, EZ); e.scale.set(1, 1.08, 0.72);
    R.add(e, sph(ER, 14, 9), '#FFFDF8', [0, 0, 0], [0, 0, 0], [1, 1, 1], 'eye');
    const iris = R.bone(e);
    const cap = (r, ang, col, layer) => R.add(iris, sph(r, 14, 2, 0, TAU, 0, ang), col, [0, 0, 0], [Math.PI / 2, 0, 0], [1, 1, 1], layer);
    cap(ER * 1.015, 0.56, '#6B3F22', 'flat');
    cap(ER * 1.03, 0.34, '#140A06', 'flat');
    R.add(iris, new THREE.CircleGeometry(0.0085, 8), '#FFFFFF', [0.012, 0.014, ER * 1.0], [0, 0, 0], [1, 1, 1], 'flat');
    R.add(iris, new THREE.CircleGeometry(0.0038, 6), '#FFFFFF', [-0.011, -0.012, ER * 1.005], [0, 0, 0], [1, 1, 1], 'flat');
    const lidU = R.bone(e), lidD = R.bone(e);
    R.add(lidU, sph(ER * 1.13, 24, 10, 0, TAU, 0, Math.PI / 2), SKIN, [0, 0, 0], [0, 0, 0], [1, 1, 1], 'skin');
    R.add(lidU, torus(ER * 1.135, 0.0042, 4, 10, Math.PI), HAIR, [0, 0, 0], [Math.PI / 2, 0, 0]);
    R.add(lidD, sph(ER * 1.11, 24, 10, 0, TAU, Math.PI / 2, Math.PI / 2), SKIN, [0, 0, 0], [0, 0, 0], [1, 1, 1], 'skin');
    return { s, e, iris, lidU, lidD };
  });
  // brows & glasses
  const brows = [1, -1].map(s => {
    const b = R.bone(head);
    R.add(b, chamfer(0.062, 0.017, 0.016, 0.005), HAIR);
    return { s, b };
  });
  const glasses = R.bone(head);
  for (const s of [1, -1]) {
    R.add(glasses, torus(0.06, 0.0048, 4, 20), FRAME, [s * 0.067, EY - 0.003, 0.187], [0, s * 0.12, 0]);
    R.add(glasses, cyl(0.004, 0.004, 0.15, 4), FRAME, [s * 0.15, EY + 0.008, 0.108], [Math.PI / 2, 0, -s * 0.0]);
  }
  R.add(glasses, torus(0.014, 0.0042, 4, 6, Math.PI), FRAME, [0, EY + 0.006, 0.19]);

  // held props (scaled to zero when not held)
  const props = makeProps(R, torso);

  const M = canvasTex(256, 160);
  const mw = 0.168, mh = 0.105, my = -0.09;
  const mg = new THREE.PlaneGeometry(mw, mh, 8, 5), mp = mg.attributes.position;
  for (let i = 0; i < mp.count; i++) {
    const x = mp.getX(i), y = mp.getY(i) + my;
    mp.setXYZ(i, x, y, faceZ(x, y) + 0.0045);
  }
  const mouth = new THREE.Mesh(mg, new THREE.MeshBasicMaterial({ map: M.tex, transparent: true, depthWrite: false }));
  head.add(mouth);
  R.build(mats());
  const shadow = blobShadow(0.62, 0.62); root.add(shadow);

  const socket = (p, x = 0, y = 0, z = 0) => { const o = new THREE.Object3D(); o.position.set(x, y, z); p.add(o); return o; };
  const sockets = {
    head: socket(head), handL: socket(arms[0].hand, 0, 0.06, 0), handR: socket(arms[1].hand, 0, 0.06, 0),
    chest: socket(torso, 0, 0.3, 0.12), prop: props.socket,
  };
  sockets.screen = sockets.head; sockets.antennaTip = sockets.head; sockets.jarTop = sockets.head;

  function apply(P = {}) {
    const t = P.t || 0, seated = clamp(P.seated || 0), sq = P.squash || 0, holding = P.holding || 'none';
    const ex = blendSpec(P.expr, 'neutral', NOOR_EXPR), E = mix(NOOR_EXPR[ex.a], NOOR_EXPR[ex.b], smooth(ex.k));
    const mouthName = NOOR_EXPR[ex.k < 0.5 ? ex.a : ex.b].mouth;
    const gs = blendSpec(P.gesture, 'idle', NOOR_G), gk = smooth(gs.k);
    let G = mix(NOOR_G[gs.a](t, seated), NOOR_G[gs.b](t, seated), gk);
    const typing = clamp(P.typing || 0);
    if (typing > 0) G = mix(G, NOOR_G.typing(t), typing);
    const X = extras(P.gesture), bt = X.beat, hd = X.hold, sd = X.side;
    if (FREE_HANDS.includes(gs.b)) {
      if (gs.b === 'idle') {            // talking hand comes up on the word, one side at a time
        const w = hd * 0.9;
        const up = s => H([s * 0.27, -0.12 + 0.05 * bt, 0.28], [s * 0.8, -1, -0.1], [s * 0.45, 0.55, 0.7], [-s * 0.2, 0.5, 0.85], [0, 0.05, 0.15, 0.25], 0.9);
        const wl = w * clamp(0.5 + sd), wr = w * clamp(0.5 - sd);
        G.L = mix(G.L, up(1), wl); G.R = mix(G.R, up(-1), wr);
      } else {                          // beat the gesturing hand; keep the two arms unequal
        const lead = gs.b === 'pointScreen' ? G.R : G.L;
        lead.p[1] += 0.05 * bt; lead.p[2] += 0.06 * bt;
        if (gs.b === 'palmUp') { G.L.p[1] += 0.07 * sd * hd; G.R.p[1] -= 0.05 * sd * hd; G.R.p[0] += 0.03; }
      }
    }
    if (holding !== 'none' && !X.free) {
      const hold = H([0.17, -0.17, 0.3], [1, -0.7, -0.3], [-0.3, 0.3, 1], [-1, 0.3, 0], [0.3, 0.35, 0.45, 0.55]);
      const own = n => (n === 'takeCard' || n === 'handOver' || n === 'reachDesk') ? 1 : 0;
      G.L = mix(hold, G.L, lerp(own(gs.a), own(gs.b), gk));
    }
    // arc the hands outward mid-blend so they never cut through the face or torso
    const arc = gs.a === gs.b ? 0 : Math.sin(gk * Math.PI) * 0.07;
    G.L.p[2] += arc; G.R.p[2] += arc;

    const pos = P.pos || [0, 0, 0];
    root.position.set(pos[0], pos[1], pos[2]); root.rotation.set(0, P.yaw || 0, 0);
    root.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5);
    pivot.rotation.y = (P.chairYaw || 0) * seated;

    const rising = Math.sin(seated * Math.PI);
    const breathe = Math.sin(t * 2.1) * 0.004;
    const hipY = lerp(0.75, 0.585, seated);
    hips.position.set(0, hipY, 0);
    for (const L of legs) {
      const from = V(L.s * 0.075, hipY, 0), to = V(L.s * lerp(0.09, 0.12, seated), 0.065, lerp(0.005, 0.37, seated));
      const r = ik(L.thigh, L.shin, from, to, V(L.s * 0.1, 0.2, 1), 0.35, 0.34);
      L.foot.position.copy(r.end); L.foot.rotation.set(0, L.s * 0.1, 0);
    }
    torso.position.set(0, hipY + breathe * 0.4, 0);
    const lean = E.lean + G.lean + rising * 0.28 + 0.09 * bt + X.lean;
    torso.rotation.set(lean, G.twist + 0.09 * sd * hd, Math.sin(t * 1.3) * 0.008 - 0.045 * sd * hd);

    const SH = 0.455;
    for (const a of arms) {
      const h = a.s > 0 ? G.L : G.R;
      const shoulder = V(a.s * 0.165, SH - 0.015 + E.shrug + 0.025 * hd * clamp(a.s * sd) - 0.012 * Math.min(0, bt), 0);
      // targets stay level when the torso leans
      const rel = V(...h.p).applyAxisAngle(V(1, 0, 0), -lean * 0.8);
      const to = V(0, SH + breathe, 0).add(rel);
      const r = ik(a.up, a.lo, shoulder, to, V(...h.e), 0.23, 0.22);
      a.hand.position.copy(r.end);
      const fore = r.end.clone().sub(r.mid).normalize();
      const f = V(...h.f).normalize();
      const ang = fore.angleTo(f);
      if (ang > 1.7) f.lerp(fore, (ang - 1.7) / ang).normalize();
      aim(a.hand, f, V(...h.n));
      a.f.forEach((b, i) => {
        const c = h.c[i];
        if (i === 0) b.rotation.set(c * 0.55, 0, a.s * lerp(0.95, -0.35, c));
        else b.rotation.set(c * 2.35, 0, -a.s * (i === 1 ? -1 : i === 3 ? 1 : 0) * -h.s * 0.2);
        const len = i > 0 ? 1 - 0.3 * c : 1; b.scale.set(1, len, 1);
      });
    }

    // head: aim at look target
    const talk = clamp(P.talk || 0);
    let yaw = 0, pitch = 0, ey = 0, ep = 0;
    neck.rotation.set(0, 0, 0);
    if (P.look) {
      root.updateWorldMatrix(true, true);
      const tgt = P.look.clone(); if (X.glance) tgt.lerp(V(...X.glance.p), X.glance.w);
      const d = torso.worldToLocal(tgt).sub(V(0, 0.69, 0));
      const wy = Math.atan2(d.x, d.z), wp = -Math.atan2(d.y, Math.hypot(d.x, d.z));
      yaw = clamp(wy * 0.75, -0.75, 0.75); pitch = clamp(wp * 0.7, -0.4, 0.45);
      ey = clamp(wy - yaw, -0.38, 0.38); ep = clamp(wp - pitch, -0.25, 0.25);
    }
    neck.rotation.set(
      pitch + E.pitch + G.pitch - lean * 0.6 + talk * Math.sin(t * 9) * 0.025 + 0.15 * bt + X.pitch,
      yaw - G.twist * 0.7 - 0.07 * sd * hd,
      E.roll + G.roll + X.roll + 0.15 * sd * hd + Math.sin(t * 1.7) * 0.012 + talk * Math.sin(t * 4.3) * 0.02, 'YXZ');

    const blink = clamp(P.blink || 0);
    for (const e of eyes) {
      const lid = lerp(lerp(e.s > 0 ? E.lidL : E.lidR, 1, G.lid), 1, blink), low = E.low;
      // lid edge elevation (radians): upper falls, lower rises, they meet at -0.2
      const up = lerp(0.98, -0.22, lid);
      const dn = lerp(lerp(-1.05, -0.2, low), -0.14, clamp((lid - 0.6) / 0.3));
      e.lidU.rotation.set(-up, 0, e.s * E.bang * 0.12);
      e.lidD.rotation.set(-dn, 0, -e.s * E.low * 0.1);
      e.iris.rotation.set(ep, ey - e.s * 0.035, 0);
      e.iris.scale.setScalar(lid > 0.85 ? 0.9 : 1);  // tuck catchlights under closed lids
    }
    for (const b of brows) {
      const y = EY + 0.071 + E.by + b.s * E.basym - (b.s > 0 ? E.lidL : E.lidR) * 0.006 + hd * (0.012 + 0.012 * clamp(b.s * sd));
      b.b.position.set(b.s * 0.066, y, 0.178);
      b.b.rotation.set(0, b.s * 0.28, -b.s * (E.bang + (E.bang < 0 ? -0.12 : 0.1) * hd));
    }

    const v = P.viseme && P.viseme !== 'X' ? P.viseme : null;
    drawMouth(M, { v, mouth: mouthName, mc: Math.round(E.mc * 20) / 20 });

    props.set(holding, arms[0].hand, V(-0.045, 0.1, 0.02), V(-0.25, 0.55, 0));
    shadow.position.z = 0.1 * seated;
    root.updateWorldMatrix(true, true);
  }

  const api = {
    root, sockets, apply, props,
    headWorld: (v3 = V()) => { head.updateWorldMatrix(true, false); return v3.setFromMatrixPosition(head.matrixWorld); },
    stats: () => R.stats(),
  };
  apply({});
  CAST.noor = api;
  return api;
}

/* report card and clipboard, shared by both characters */
function makeProps(R, parent, size = 1) {
  const report = R.bone(parent), clip = R.bone(parent);
  const PAPER = '#FFF6E6', INK = '#6B5446';
  const paper = (b, w, h, z, headCol) => {
    for (const s of [1, -1]) {
      R.add(b, box(w * 0.75, h * 0.1, 0.002), headCol, [0, h * 0.32, s * z], [0, 0, 0], [1, 1, 1], 'eye');
      [0.14, 0.0, -0.14, -0.28].forEach((y, i) =>
        R.add(b, box(w * (i % 2 ? 0.55 : 0.72), h * 0.035, 0.002), INK, [i % 2 ? -w * 0.085 : 0, h * y, s * z]));
    }
  };
  R.add(report, box(0.15, 0.19, 0.006), PAPER, [0, 0, 0], [0, 0, 0], [1, 1, 1], 'eye');
  paper(report, 0.15, 0.19, 0.0045, '#E4572E');
  R.add(clip, chamfer(0.19, 0.24, 0.014, 0.005), '#8A5A2E');
  R.add(clip, box(0.162, 0.205, 0.004), PAPER, [0, -0.008, 0.009], [0, 0, 0], [1, 1, 1], 'eye');
  [0.045, 0.012, -0.022, -0.056].forEach((y, i) =>
    R.add(clip, box(i % 2 ? 0.09 : 0.12, 0.009, 0.002), INK, [i % 2 ? -0.015 : 0, y, 0.012]));
  R.add(clip, box(0.1, 0.014, 0.002), '#2F5D50', [0, 0.073, 0.012]);
  R.add(clip, chamfer(0.075, 0.032, 0.022, 0.006), '#8C95A0', [0, 0.112, 0.01]);
  const socket = new THREE.Object3D(); parent.add(socket);
  return {
    socket, report, clip,
    // anchor = bone to follow, off = offset in parent space, rot = euler
    set(holding, anchor, off, rot) {
      report.scale.setScalar(holding === 'report' ? size : 0);
      clip.scale.setScalar(holding === 'clipboard' ? size : 0);
      for (const b of [report, clip, socket]) {
        b.position.copy(anchor.position).add(off); b.rotation.set(rot.x, rot.y, rot.z);
      }
    },
  };
}

/* ================================================================ PIP */
const MINT = '#6FF2D4', AMBER = '#FFB347', CORAL_S = '#FF5A5A';
// eyes: screen eye style; open: eye height; mc: mouth curve; tilt: head roll; pitch: head pitch; droop: antenna
const PX = (o) => Object.assign({ color: MINT, eyes: 'normal', mouth: 'smile', open: 1, mc: 0.6, tilt: 0, pitch: 0, droop: 0, lift: 0 }, o);
export const PIP_EXPR = {
  happy: PX({}),
  eager: PX({ eyes: 'wide', mouth: 'grin', open: 1.05, mc: 1, pitch: -0.1, tilt: 0.1, lift: 0.015 }),
  dizzy: PX({ eyes: 'spiral', mouth: 'wavy', mc: -0.2, tilt: 0.16, droop: 0.5 }),
  sheepish: PX({ color: AMBER, eyes: 'normal', open: 0.55, mouth: 'wavy', mc: -0.3, tilt: -0.17, pitch: 0.2, droop: 0.9, lift: -0.02 }),
  shocked: PX({ color: CORAL_S, eyes: 'wide', open: 1.2, mouth: 'o', mc: -0.4, pitch: -0.16, droop: -0.4, lift: 0.045 }),
  proud: PX({ eyes: 'happy', mouth: 'grin', mc: 1, pitch: -0.18, tilt: 0.05, lift: 0.025 }),
  idea: PX({ eyes: 'sparkle', mouth: 'grin', mc: 1, pitch: -0.1, tilt: 0.12, lift: 0.04, droop: -0.5 }),
  focused: PX({ eyes: 'squint', mouth: 'flat', mc: 0, pitch: 0.08 }),
  relieved: PX({ eyes: 'happy', mouth: 'smile', mc: 0.8, tilt: -0.1, pitch: 0.04, droop: 0.2 }),
};
// hand: p position in torso space (torso origin = floor under pip), e elbow bulge, f finger direction, n palm, c curl [thumb,index,other]
const PH = (p, e, f, n, c, b = 0.085) => ({ p, e, f, n, c, b });
const PG = (o) => Object.assign({ pitch: 0, roll: 0, yaw: 0, lean: 0, hop: 0 }, o);
const prest = s => PH([s * 0.245, 0.2, 0.06], [s, 0, -0.2], [0, -1, 0.25], [-s, 0, 0], [0.3, 0.3, 0.3]);
const PIP_G = {
  idle: (t) => PG({ L: prest(1), R: prest(-1) }),
  armsUp: (t) => {
    const w = Math.sin(t * 11) * 0.018;
    return PG({
      L: PH([0.29, 0.6 + w, 0.07], [1, -0.4, 0], [0.25, 1, 0], [0, 0, 1], [0, 0, 0]),
      R: PH([-0.29, 0.6 - w, 0.07], [-1, -0.4, 0], [-0.25, 1, 0], [0, 0, 1], [0, 0, 0]), pitch: -0.08, hop: 0.012 * Math.abs(Math.sin(t * 11)),
    });
  },
  wave: (t) => {
    const w = Math.sin(t * 13);
    return PG({
      L: PH([0.29 + 0.045 * w, 0.52, 0.1], [1, -0.7, 0], [0.55 * w, 1, 0], [0, 0, 1], [0, 0, 0]),
      R: prest(-1), roll: 0.08,
    });
  },
  toss: (t) => {
    // wind up over the jar, fling forward (period 0.5 s)
    const u = ((t / 0.5) % 1 + 1) % 1;
    const k = u < 0.55 ? smooth(u / 0.55) : smooth(1 - (u - 0.55) / 0.45);
    return PG({
      R: PH([-0.27, lerp(0.35, 0.62, 1 - Math.abs(k - 0.5) * 0.8), lerp(0.27, -0.18, k)], [-1, -0.2, 0], [0, k, 1 - k], [0, 1, 0.3], [0.3 * k, 0.4 * k, 0.4 * k]),
      L: prest(1), yaw: -0.16 * k, pitch: 0.05, lean: lerp(0.1, -0.08, k),
    });
  },
  shrug: () => PG({
    L: PH([0.3, 0.33, 0.1], [0.5, -1, 0], [1, 0.15, 0.3], [0, 1, 0], [0, 0, 0]),
    R: PH([-0.3, 0.33, 0.1], [-0.5, -1, 0], [-1, 0.15, 0.3], [0, 1, 0], [0, 0, 0]), roll: 0.14,
  }),
  pointUp: () => PG({
    L: PH([0.26, 0.66, 0.11], [1, -0.3, 0], [0, 1, 0], [-0.2, 0, 1], [1, 0, 1]),
    R: PH([-0.21, 0.24, 0.14], [-1, -0.2, 0], [0.4, -0.2, 1], [1, 0, 0], [1, 1, 1]), roll: 0.07, pitch: -0.08,
  }),
  // one-handed, held up above desk height and off to the side so the face stays clear
  handOver: () => PG({
    L: PH([0.31, 0.84, 0.38], [1, -0.2, 0], [-0.1, 0.3, 1], [-0.3, 1, 0], [0.3, 0.3, 0.3], 0.13),
    R: prest(-1), pitch: -0.16, roll: -0.05,
  }),
  read: () => PG({
    L: PH([0.125, 0.31, 0.27], [1, -0.4, 0], [-0.3, 0.3, 1], [-1, 0, 0], [0.4, 0.45, 0.45]),
    R: PH([-0.125, 0.31, 0.27], [-1, -0.4, 0], [0.3, 0.3, 1], [1, 0, 0], [0.4, 0.45, 0.45]), pitch: 0.3,
  }),
  ringBell: (t) => {
    const u = ((t / 0.55) % 1 + 1) % 1, k = u < 0.3 ? 1 - smooth(u / 0.3) : smooth((u - 0.3) / 0.7); // 0 = down
    return PG({
      R: PH([-0.08, lerp(0.9, 1.02, k), 0.35], [-1, -0.1, 0.4], [0, -0.5, 1], [0, -1, 0], [0.1, 0.1, 0.1], 0.2),
      L: prest(1), pitch: -0.06, yaw: 0.12, lean: 0.03,
    });
  },
  highFive: () => PG({
    L: PH([0.17, 0.87, 0.43], [1, -0.1, 0.3], [0, 1, 0.25], [-0.1, -0.2, 1], [0, 0, 0], 0.2),
    R: prest(-1), pitch: -0.14, yaw: -0.08, roll: -0.08, hop: 0.02,
  }),
  pullChest: () => PG({
    L: PH([0.1, 0.27, 0.27], [1, -0.3, 0], [-0.5, 0, 1], [-1, 0, 0], [0.5, 0.5, 0.5]),
    R: PH([-0.1, 0.27, 0.27], [-1, -0.3, 0], [0.5, 0, 1], [1, 0, 0], [0.5, 0.5, 0.5]), pitch: 0.26, lean: -0.04,
  }),
  receive: () => PG({
    L: PH([0.24, 0.84, 0.38], [1, -0.3, 0], [-0.2, 0.4, 1], [-1, 0, 0], [0.2, 0.25, 0.3], 0.13),
    R: PH([-0.02, 0.74, 0.38], [-1, -0.2, 0.3], [0.3, 0.4, 1], [1, 0, 0], [0.2, 0.25, 0.3], 0.15), pitch: -0.14, lean: 0.1,
  }),
  nod: (t) => PG({ L: prest(1), R: prest(-1), pitch: 0.06 + 0.17 * Math.sin(t * 10) }),
  palmUp: () => PG({
    L: PH([0.29, 0.35, 0.17], [0.8, -1, 0], [0.9, 0.05, 0.5], [0, 0.75, 0.65], [0, 0, 0]),
    R: prest(-1), roll: 0.08,
  }),
};
export const PIP_GESTURES = Object.keys(PIP_G);

function drawFace(F, s) {
  const key = JSON.stringify(s);
  if (F.key === key) return; F.key = key;
  const g = F.g, W = 256, Hh = 192;
  g.shadowBlur = 0; g.globalAlpha = 1;
  g.fillStyle = '#13202B'; g.fillRect(0, 0, W, Hh);
  g.strokeStyle = g.fillStyle = s.color; g.shadowColor = s.color; g.shadowBlur = 14;
  g.lineCap = g.lineJoin = 'round';
  const ex = [74, 182], ey = 72, dx = s.lx * 16, dy = s.ly * 12;
  ex.forEach((x0, i) => {
    const x = x0 + dx, y = ey + dy, open = s.open * (1 - s.blink);
    g.lineWidth = 13;
    if (open < 0.16) { g.beginPath(); g.moveTo(x - 24, y); g.lineTo(x + 24, y); g.stroke(); return; }
    if (s.eyes === 'happy') { g.beginPath(); g.arc(x, y + 14, 28, Math.PI * 1.12, Math.PI * 1.88); g.stroke(); }
    else if (s.eyes === 'spiral') {
      g.lineWidth = 8; g.beginPath();
      for (let a = 0; a < 15.7; a += 0.25) {
        const r = a * 2.1, an = a * (i ? -1 : 1) + s.spin;
        const px = x + Math.cos(an) * r, py = y + Math.sin(an) * r;
        a ? g.lineTo(px, py) : g.moveTo(px, py);
      }
      g.stroke();
    } else if (s.eyes === 'squint') {
      g.beginPath(); g.roundRect(x - 27, y - 12 * open, 54, 24 * open, 8); g.fill();
      g.lineWidth = 9; g.beginPath(); g.moveTo(x - 30, y - 30 + (i ? 10 : 0)); g.lineTo(x + 30, y - 30 + (i ? 0 : 10)); g.stroke();
    } else if (s.eyes === 'sparkle') {
      const r = 38;
      g.beginPath(); g.moveTo(x, y - r);
      g.quadraticCurveTo(x + 6, y - 6, x + r * 0.85, y); g.quadraticCurveTo(x + 6, y + 6, x, y + r);
      g.quadraticCurveTo(x - 6, y + 6, x - r * 0.85, y); g.quadraticCurveTo(x - 6, y - 6, x, y - r); g.fill();
      g.beginPath(); g.arc(x + 27, y - 27, 6, 0, TAU); g.fill();
    } else if (s.eyes === 'wide') {
      g.beginPath(); g.ellipse(x, y, 29, 33 * open, 0, 0, TAU); g.fill();
      g.shadowBlur = 0; g.fillStyle = '#13202B';
      g.beginPath(); g.ellipse(x + dx * 0.4, y + dy * 0.4, 12, 14 * open, 0, 0, TAU); g.fill();
      g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(x + 10, y - 13 * open, 7, 0, TAU); g.fill();
      g.fillStyle = s.color; g.shadowBlur = 14;
    } else {
      g.beginPath(); g.roundRect(x - 19, y - 29 * open, 38, 58 * open, Math.min(19, 28 * open)); g.fill();
      g.shadowBlur = 0; g.fillStyle = '#E9FFFA'; g.beginPath(); g.arc(x + 7, y - 15 * open, 6 * Math.min(1, open), 0, TAU); g.fill();
      g.fillStyle = s.color; g.shadowBlur = 14;
    }
  });
  // cheeks
  g.globalAlpha = 0.28; g.shadowBlur = 0; g.fillStyle = '#FF7A59';
  for (const x of [36, 220]) { g.beginPath(); g.ellipse(x, 128, 18, 10, 0, 0, TAU); g.fill(); }
  g.globalAlpha = 1; g.fillStyle = s.color; g.shadowBlur = 12;
  const cx = 128 + dx * 0.5, cy = 142 + dy * 0.4;
  const blob = (w, h) => { g.beginPath(); g.ellipse(cx, cy, w, h, 0, 0, TAU); g.fill(); };
  const dee = (w, h) => {
    g.beginPath(); g.moveTo(cx - w, cy - h * 0.4); g.lineTo(cx + w, cy - h * 0.4);
    g.bezierCurveTo(cx + w * 0.8, cy + h * 1.1, cx - w * 0.8, cy + h * 1.1, cx - w, cy - h * 0.4); g.fill();
  };
  const line = (w, c) => { g.lineWidth = 10; g.beginPath(); g.moveTo(cx - w, cy - c * 8); g.quadraticCurveTo(cx, cy + c * 20, cx + w, cy - c * 8); g.stroke(); };
  const v = s.v;
  if (v === 'A') line(24, 0.1);
  else if (v === 'B') { g.beginPath(); g.roundRect(cx - 28, cy - 8, 56, 17, 8); g.fill(); }
  else if (v === 'C') dee(32, 24);
  else if (v === 'D') dee(40, 38);
  else if (v === 'E') blob(23, 22);
  else if (v === 'F') blob(13, 13);
  else if (v === 'G') { line(30, 0); g.fillRect(cx - 18, cy - 14, 36, 9); }
  else if (v === 'H') { dee(30, 28); g.shadowBlur = 0; g.fillStyle = '#13202B'; g.beginPath(); g.ellipse(cx, cy + 10, 13, 6, 0, 0, TAU); g.fill(); }
  else if (s.mouth === 'grin') dee(38, 30);
  else if (s.mouth === 'o') { g.lineWidth = 10; g.beginPath(); g.ellipse(cx, cy + 3, 18, 23, 0, 0, TAU); g.stroke(); }
  else if (s.mouth === 'wavy') {
    g.lineWidth = 9; g.beginPath();
    for (let i = 0; i <= 24; i++) { const x = cx - 36 + i * 3, y = cy + Math.sin(i * 0.8) * 7; i ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
  } else if (s.mouth === 'flat') line(24, 0);
  else line(32, s.mc);
  // scanlines
  g.shadowBlur = 0; g.fillStyle = 'rgba(0,0,0,0.16)';
  for (let y = 0; y < Hh; y += 6) g.fillRect(0, y, W, 2);
  F.tex.needsUpdate = true;
}

export function createPip() {
  const R = new Rig(), root = R.root;
  const CREAM = '#EFE6D2', CREAM_D = '#CFC3AA', TOM = '#E4572E', TOM_D = '#B53F1F', DARK = '#3A3F47', DARKER = '#262A31', GOLD = '#F5C542';

  // treads
  const TL = 0.11, TR = 0.065, PERIM = 4 * TL + TAU * TR, NL = 16, TY = 0.078;
  const base = R.bone(root);
  const treads = [1, -1].map(s => {
    const x = s * 0.145;
    R.add(base, chamfer(0.06, 0.092, 0.3, 0.02), DARKER, [x, TY, 0]);
    const wheels = [-1, 0, 1].map(i => {
      const w = R.bone(base, x + s * 0.032, i ? TY : TY - 0.012, i * TL);
      const r = i ? 0.05 : 0.036;
      R.add(w, cyl(r, r, 0.018, 10), i ? TOM : CREAM_D, [0, 0, 0], [0, 0, Math.PI / 2]);
      R.add(w, box(0.022, r * 1.5, 0.012), CREAM);
      return { w, r };
    });
    const links = Array.from({ length: NL }, () => {
      const l = R.bone(base);
      R.add(l, box(0.08, 0.016, 0.034), DARK);
      R.add(l, box(0.084, 0.01, 0.012), '#555C66', [0, 0.01, 0]);
      return l;
    });
    return { s, x, wheels, links };
  });
  R.add(base, box(0.22, 0.06, 0.18), DARK, [0, 0.11, 0]);

  const torso = R.bone(root);
  R.add(torso, chamfer(0.3, 0.235, 0.22, 0.035), CREAM, [0, 0.25, 0]);
  R.add(torso, chamfer(0.215, 0.165, 0.03, 0.012), TOM, [0, 0.245, 0.108]);
  R.add(torso, box(0.26, 0.022, 0.23), CREAM_D, [0, 0.15, 0]);
  for (const s of [1, -1]) {
    R.add(torso, ico(0.042, 0), DARK, [s * 0.155, 0.325, 0]);
    R.add(torso, ico(0.009), CREAM, [s * 0.087, 0.305, 0.126]);
  }
  // ticket spool on the chest
  for (const s of [1, -1]) R.add(torso, cyl(0.045, 0.045, 0.012, 10), DARK, [s * 0.062, 0.255, 0.155], [0, 0, Math.PI / 2]);
  R.add(torso, box(0.136, 0.016, 0.03), DARK, [0, 0.255, 0.132]);
  const spool = R.bone(torso, 0, 0.255, 0.155);
  R.add(spool, cyl(0.042, 0.042, 0.108, 12), '#FFE7A6', [0, 0, 0], [0, 0, Math.PI / 2], [1, 1, 1], 'eye');
  const tail = R.bone(torso);
  R.add(tail, box(0.09, 0.07, 0.003), '#FFE7A6', [0, -0.035, 0], [0, 0, 0], [1, 1, 1], 'eye');
  for (const y of [-0.025, -0.052]) R.add(tail, box(0.07, 0.004, 0.002), TOM_D, [0, y, 0.003]);
  // jar backpack, set off-centre so it peeks out in front views
  const JX = -0.125, JY = 0.045, JZ = -0.25;
  R.add(torso, cyl(0.105, 0.105, 0.025, 10), DARK, [JX, 0.19 + JY, JZ]);
  R.add(torso, box(0.12, 0.05, 0.1), DARK, [JX * 0.7, 0.21 + JY, -0.14]);
  R.add(torso, cyl(0.085, 0.092, 0.03, 10), TOM, [JX, 0.455 + JY, JZ]);
  R.add(torso, torus(0.098, 0.008, 4, 14), CREAM_D, [JX, 0.428 + JY, JZ], [Math.PI / 2, 0, 0]);

  // accordion neck
  const neckRings = Array.from({ length: 5 }, (_, i) => {
    const b = R.bone(torso);
    R.add(b, cyl(i % 2 ? 0.045 : 0.058, i % 2 ? 0.045 : 0.058, 0.019, 9), i % 2 ? DARKER : DARK);
    return b;
  });
  // head (origin = head centre)
  const head = R.bone(torso);
  R.add(head, chamfer(0.36, 0.28, 0.22, 0.045), CREAM);
  R.add(head, chamfer(0.22, 0.18, 0.08, 0.03), CREAM_D, [0, 0, -0.13]);
  R.add(head, chamfer(0.31, 0.232, 0.03, 0.012), DARK, [0, 0, 0.104]);
  for (const s of [1, -1]) {
    R.add(head, cyl(0.048, 0.048, 0.03, 10), TOM, [s * 0.188, 0, -0.01], [0, 0, Math.PI / 2]);
    R.add(head, cyl(0.022, 0.022, 0.02, 8), GOLD, [s * 0.208, 0, -0.01], [0, 0, Math.PI / 2]);
  }
  for (const z of [-0.05, 0, 0.05]) R.add(head, box(0.11, 0.008, 0.018), DARK, [0, 0.14, z - 0.01]);
  R.add(head, cyl(0.025, 0.032, 0.02, 8), TOM, [0.08, 0.146, -0.02]);
  // springy antenna
  const a1 = R.bone(head, 0.08, 0.15, -0.02), a2 = R.bone(a1, 0, 0.045, 0), a3 = R.bone(a2, 0, 0.045, 0);
  for (const b of [a1, a2]) R.add(b, cyl(0.0065, 0.0065, 0.048, 5), DARK, [0, 0.023, 0]);
  R.add(a3, cyl(0.012, 0.012, 0.012, 6), DARK, [0, 0.004, 0]);

  // arms: accordion rings along a bezier curve, so joints can never break
  const NR = 8;
  const arms = [1, -1].map(s => {
    const rings = Array.from({ length: NR }, (_, i) => {
      const b = R.bone(torso), r = i % 2 ? 0.022 : 0.031;
      R.add(b, cyl(r, r, 0.03, 7), i % 2 ? DARKER : DARK);
      return b;
    });
    const hand = R.bone(torso);
    R.add(hand, cyl(0.038, 0.033, 0.032, 9), CREAM, [0, 0.004, 0]);
    R.add(hand, box(0.074, 0.06, 0.042), TOM, [0, 0.048, 0]);
    const finger = (x, y, w, len) => {
      const b = R.bone(hand, x, y, 0);
      R.add(b, cyl(w * 0.55, w * 0.62, len, 6), TOM, [0, len / 2, 0]);
      R.add(b, cyl(w * 0.58, w * 0.58, 0.012, 6), CREAM, [0, len * 0.9, 0]);
      return b;
    };
    return { s, rings, hand, f: [finger(-s * 0.036, 0.035, 0.024, 0.05), finger(-s * 0.021, 0.072, 0.025, 0.062), finger(s * 0.018, 0.072, 0.032, 0.054)] };
  });
  const props = makeProps(R, torso, 1.15);

  const F = canvasTex(256, 192);
  const sg = new THREE.PlaneGeometry(0.28, 0.206, 10, 8), sp = sg.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const u = sp.getX(i) / 0.14, v = sp.getY(i) / 0.103;
    sp.setZ(i, 0.012 * (1 - u * u * 0.6) * (1 - v * v * 0.6));
  }
  const screenMat = new THREE.MeshBasicMaterial({ map: F.tex, toneMapped: false });
  const screen = new THREE.Mesh(sg, screenMat); screen.position.z = 0.1205; head.add(screen);

  const bulbMat = new THREE.MeshBasicMaterial({ color: '#FFD166', toneMapped: false });
  const bulb = new THREE.Mesh(ico(0.028, 1), bulbMat); bulb.position.y = 0.028; a3.add(bulb);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialTex([[0, 'rgba(255,240,190,1)'], [0.3, 'rgba(255,205,100,0.55)'], [1, 'rgba(255,180,60,0)']]),
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  glow.position.y = 0.028; a3.add(glow);

  // coins in the jar
  const NC = 36;
  const coins = new THREE.InstancedMesh(cyl(0.032, 0.032, 0.011, 7), new THREE.MeshLambertMaterial({ color: GOLD, emissive: '#5A3C00', flatShading: true }), NC);
  {
    const o = new THREE.Object3D();
    const frac = v => v - Math.floor(v);
    for (let i = 0; i < NC; i++) {
      const layer = Math.floor(i / 4), j = i % 4, a = j * TAU / 4 + layer * 0.7;
      o.position.set(JX + Math.cos(a) * 0.05, 0.21 + JY + layer * 0.023 + j * 0.002, JZ + Math.sin(a) * 0.05);
      o.rotation.set((frac(i * 0.618) - 0.5) * 0.7, i * 2.4, (frac(i * 0.382) - 0.5) * 0.7);
      o.updateMatrix(); coins.setMatrixAt(i, o.matrix);
    }
  }
  coins.frustumCulled = false; torso.add(coins);
  const glass = new THREE.Mesh(cyl(0.096, 0.096, 0.235, 14, true), new THREE.MeshLambertMaterial({
    color: '#BFE8E4', emissive: '#27403F', transparent: true, opacity: 0.28, depthWrite: false }));
  glass.position.set(JX, 0.32 + JY, JZ); glass.renderOrder = 2; torso.add(glass);

  R.build(mats());
  const shadow = blobShadow(0.62, 0.62); root.add(shadow);

  const socket = (p, x = 0, y = 0, z = 0) => { const o = new THREE.Object3D(); o.position.set(x, y, z); p.add(o); return o; };
  const sockets = {
    head: socket(head), screen: socket(head, 0, 0, 0.14), antennaTip: socket(a3, 0, 0.028, 0),
    chest: socket(torso, 0, 0.255, 0.2), jarTop: socket(torso, JX, 0.48 + JY, JZ),
    handL: socket(arms[0].hand, 0, 0.07, 0), handR: socket(arms[1].hand, 0, 0.07, 0), prop: props.socket,
  };

  function apply(P = {}) {
    const t = P.t || 0, sq = P.squash || 0, holding = P.holding || 'none';
    const ex = blendSpec(P.expr, 'happy', PIP_EXPR), E = mix(PIP_EXPR[ex.a], PIP_EXPR[ex.b], smooth(ex.k));
    const face = PIP_EXPR[ex.k < 0.5 ? ex.a : ex.b];
    const gs = blendSpec(P.gesture, 'idle', PIP_G), gk = smooth(gs.k);
    const G = mix(PIP_G[gs.a](t), PIP_G[gs.b](t), gk);
    const X = extras(P.gesture), bt = X.beat, hd = X.hold, sd = X.side;
    if (holding === 'none' && FREE_HANDS.includes(gs.b)) {
      if (gs.b === 'idle') {            // one arm flicks out, the other tucks back
        const up = s => PH([s * 0.33, 0.47 + 0.07 * bt, 0.15], [s, -0.7, 0], [s * 0.4, 1, 0.2], [0, 0, 1], [0, 0, 0]);
        const back = s => PH([s * 0.23, 0.23, -0.02], [s, 0, -0.4], [0, -1, 0], [-s, 0, 0], [0.5, 0.5, 0.5]);
        const wl = clamp(0.5 + sd), wr = clamp(0.5 - sd);
        G.L = mix(G.L, mix(back(1), up(1), wl), hd); G.R = mix(G.R, mix(back(-1), up(-1), wr), hd);
      } else { G.L.p[1] += 0.07 * bt + 0.03 * sd * hd; G.R.p[1] += 0.02 * bt - 0.04 * sd * hd; }
    }
    if (holding !== 'none') {
      const own = n => (n === 'handOver' || n === 'read' || n === 'receive' || n === 'pullChest') ? 1 : 0;
      const w = lerp(own(gs.a), own(gs.b), gk), hold = PIP_G.read(t);
      G.L = mix(hold.L, G.L, w); G.R = mix(hold.R, G.R, w);
    }
    const speed = P.moveSpeed || 0, mv = clamp(speed / 1.2);

    const pos = P.pos || [0, 0, 0];
    root.position.set(pos[0], pos[1], pos[2]); root.rotation.set(0, P.yaw || 0, 0);
    root.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5);

    const phase = P.treadPhase || 0;
    for (const tr of treads) {
      for (let i = 0; i < NL; i++) {
        let d = ((i / NL * PERIM - phase) % PERIM + PERIM) % PERIM, y, z, a;
        // top run goes forward (+z) as the robot drives forward
        d = (PERIM - d) % PERIM;
        if (d < 2 * TL) { z = -TL + d; y = TR; a = 0; }
        else if (d < 2 * TL + Math.PI * TR) { const q = (d - 2 * TL) / TR; z = TL + Math.sin(q) * TR; y = Math.cos(q) * TR; a = q; }
        else if (d < 4 * TL + Math.PI * TR) { z = TL - (d - 2 * TL - Math.PI * TR); y = -TR; a = Math.PI; }
        else { const q = (d - 4 * TL - Math.PI * TR) / TR; z = -TL - Math.sin(q) * TR; y = -Math.cos(q) * TR; a = Math.PI + q; }
        tr.links[i].position.set(tr.x, TY + y, z); tr.links[i].rotation.set(a, 0, 0);
      }
      for (const w of tr.wheels) w.w.rotation.x = phase / w.r;
    }

    const talk = clamp(P.talk || 0);
    const bob = Math.sin(t * 2.4) * 0.004 + mv * Math.sin(t * 27) * 0.004 + G.hop;
    torso.position.set(0, bob + X.hop, 0);
    torso.rotation.set(G.lean + mv * 0.09 + 0.13 * bt + X.lean, 0.1 * sd * hd, Math.sin(t * 1.9) * 0.01 - 0.09 * sd * hd);

    let yaw = 0, pitch = 0, lx = 0, ly = 0;
    head.position.set(0, 0.575 + E.lift + talk * 0.008 * Math.abs(Math.sin(t * 11)), 0.01);
    head.rotation.set(0, 0, 0);
    if (P.look) {
      root.updateWorldMatrix(true, true);
      const tgt = P.look.clone(); if (X.glance) tgt.lerp(V(...X.glance.p), X.glance.w);
      const d = torso.worldToLocal(tgt).sub(head.position);
      const wy = Math.atan2(d.x, d.z), wp = -Math.atan2(d.y, Math.hypot(d.x, d.z));
      yaw = clamp(wy * 0.8, -0.9, 0.9); pitch = clamp(wp * 0.65, -0.42, 0.35);
      lx = clamp((wy - yaw) * 2, -1, 1); ly = clamp((wp - pitch) * 2, -1, 1);
    }
    const dizzy = (ex.a === 'dizzy' ? 1 - smooth(ex.k) : 0) + (ex.b === 'dizzy' ? smooth(ex.k) : 0);
    head.rotation.set(
      pitch + E.pitch + G.pitch + X.pitch + 0.14 * bt + dizzy * Math.sin(t * 7) * 0.1 + talk * Math.sin(t * 8) * 0.03,
      yaw + G.yaw + 0.12 * sd * hd,
      E.tilt + G.roll + 0.2 * sd * hd + dizzy * Math.cos(t * 7) * 0.14, 'YXZ');

    // neck rings between torso top and head underside
    head.updateMatrix();
    const n0 = V(0, 0.37, 0), n1 = V(0, -0.14, 0).applyMatrix4(head.matrix);
    const nd = n1.clone().sub(n0);
    neckRings.forEach((b, i) => {
      b.position.copy(n0).addScaledVector(nd, (i + 0.5) / neckRings.length);
      aim(b, nd, V(0, 0, 1)); b.scale.y = Math.max(0.6, nd.length() / 0.085);
    });

    const arc = gs.a === gs.b ? 0 : Math.sin(gk * Math.PI) * 0.07;
    for (const a of arms) {
      const h = a.s > 0 ? G.L : G.R;
      const p0 = V(a.s * 0.165, 0.325, 0), p2 = V(...h.p); p2.z += arc;
      const fdir = V(...h.f).normalize();
      const mid = p0.clone().lerp(p2, 0.5).addScaledVector(V(...h.e).normalize(), h.b);
      const c1 = mid, c2 = p2.clone().addScaledVector(fdir, -0.09).lerp(mid, 0.35);
      const curve = new THREE.CubicBezierCurve3(p0, c1, c2, p2);
      const len = curve.getLength();
      a.rings.forEach((b, i) => {
        const u = (i + 0.5) / NR;
        b.position.copy(curve.getPointAt(u)); aim(b, curve.getTangentAt(u), V(0, 0, 1));
        b.scale.y = Math.max(0.8, len / NR / 0.028);
      });
      a.hand.position.copy(p2); aim(a.hand, fdir, V(...h.n));
      a.f[0].rotation.set(h.c[0] * 0.7, 0, a.s * lerp(0.85, -0.2, h.c[0]));
      a.f[1].rotation.set(h.c[1] * 2.2, 0, 0); a.f[1].scale.y = 1 - h.c[1] * 0.25;
      a.f[2].rotation.set(h.c[2] * 2.2, 0, 0); a.f[2].scale.y = 1 - h.c[2] * 0.25;
    }

    const swing = (P.antennaSwing || 0) + Math.sin(t * 3.7) * 0.05;
    const droop = E.droop;
    a1.rotation.set(-mv * 0.3 + droop * 0.3, 0, -swing * 0.5 - droop * 0.15);
    a2.rotation.set(-mv * 0.2 + droop * 0.5, 0, -swing * 0.7 - droop * 0.2);
    a3.rotation.set(droop * 0.4, 0, -swing * 0.5);
    const gl = clamp(P.antennaGlow == null ? 0.25 : P.antennaGlow);
    bulbMat.color.set('#E9A93C').lerp(new THREE.Color('#FFF6C8'), gl);
    bulb.scale.setScalar(1 + gl * 0.35);
    glow.scale.setScalar(0.07 + gl * 0.3); glow.material.opacity = 0.25 + 0.75 * gl;

    const tk = clamp(P.tickets == null ? 25 : P.tickets, 0, 25);
    const sr = 0.35 + 0.65 * tk / 25;
    spool.scale.set(1, sr, sr); spool.rotation.x = -tk * 0.9;
    tail.position.set(0, 0.255, 0.155 + 0.043 * sr);
    tail.scale.set(1, tk > 0 ? 1 : 0, 1); tail.rotation.set(-0.06 - mv * 0.2 + Math.sin(t * 3.1) * 0.03, 0, 0);
    coins.count = Math.round(NC * clamp(P.jar == null ? 1 : P.jar));
    coins.visible = coins.count > 0;

    const open = face.open * (ex.a === ex.b ? 1 : 1 - 0.85 * (1 - Math.abs(2 * ex.k - 1)));
    drawFace(F, {
      color: face.color, eyes: face.eyes, mouth: face.mouth, mc: face.mc,
      open: Math.round(open * 20) / 20, blink: Math.round(clamp(P.blink || 0) * 8) / 8,
      lx: Math.round(lx * 10) / 10, ly: Math.round(ly * 10) / 10,
      v: P.viseme && P.viseme !== 'X' ? P.viseme : null,
      spin: face.eyes === 'spiral' ? Math.round((t * 9 % TAU) * 20) / 20 : 0,
    });

    // held card sits between the two hands, below the face
    const mid = arms[0].hand.position.clone().add(arms[1].hand.position).multiplyScalar(0.5);
    const give = lerp(gs.a === 'handOver' ? 1 : 0, gs.b === 'handOver' ? 1 : 0, gk);
    // reading: tilted back toward pip's eyes; handing over: upright, facing the receiver
    mid.lerp(arms[0].hand.position, give);
    props.set(holding, { position: mid },
      V(-0.02 * give, lerp(0.045, 0.11, give), lerp(0.075, 0.06, give)),
      V(lerp(0.95, -0.15, give), lerp(Math.PI, -0.8, give), 0));
    root.updateWorldMatrix(true, true);
  }

  const api = {
    root, sockets, apply, props,
    headWorld: (v3 = V()) => { head.updateWorldMatrix(true, false); return v3.setFromMatrixPosition(head.matrixWorld); },
    stats: () => R.stats(),
  };
  apply({});
  CAST.pip = api;
  return api;
}
