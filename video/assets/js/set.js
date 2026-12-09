// Sunset greenhouse-workshop. Static geometry is merged into a few vertex-coloured meshes.
// update(t, s) depends only on its arguments (canvas redraws are cached by content key).
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp01 = v => Math.max(0, Math.min(1, +v || 0));
const LOOP_R = 0.95, F0 = -0.70;

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const tx = new THREE.CanvasTexture(c);
  tx.colorSpace = THREE.SRGBColorSpace;
  tx.anisotropy = 16; // clamped to the GPU maximum by three
  return tx;
}

// ---------- geometry batching ----------
class Batch {
  constructor(seed) { this.p = []; this.c = []; this.r = rng(seed); }
  add(geo, color, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], jitter = 0.05) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const m = new THREE.Matrix4().compose(
      V(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), V(...scale));
    const a = g.attributes.position, v = V(0, 0, 0), col = new THREE.Color(color);
    for (let i = 0; i < a.count; i += 3) {
      const k = 1 + (this.r() - 0.5) * 2 * jitter;
      for (let j = 0; j < 3; j++) {
        v.fromBufferAttribute(a, i + j).applyMatrix4(m);
        this.p.push(v.x, v.y, v.z);
        this.c.push(col.r * k, col.g * k, col.b * k);
      }
    }
    return this;
  }
  box(w, h, d, color, x, y, z, rot, jitter) { return this.add(new THREE.BoxGeometry(w, h, d), color, [x, y, z], rot, undefined, jitter); }
  cyl(rt, rb, h, seg, color, x, y, z, rot, open) { return this.add(new THREE.CylinderGeometry(rt, rb, h, seg, 1, !!open), color, [x, y, z], rot); }
  ball(r, color, x, y, z, scale, det = 0, rot) { return this.add(new THREE.IcosahedronGeometry(r, det), color, [x, y, z], rot, scale); }
  // thin rod between two points
  rod(a, b, r, color, seg = 5) {
    const d = V(...b).sub(V(...a)), len = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize());
    const e = new THREE.Euler().setFromQuaternion(q);
    return this.add(new THREE.CylinderGeometry(r, r, len, seg, 1, true), color,
      [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [e.x, e.y, e.z]);
  }
  // atmospheric depth, baked: mute every set colour a little, and wash the far walls toward a cool haze
  recede() {
    const haze = new THREE.Color('#7189A8'), p = this.p, c = this.c;
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i], z = p[i + 2];
      const k = Math.max(clamp01((-z - 2.3) / 0.65), clamp01((z - 4.5) / 1.5), 0.55 * clamp01((Math.abs(x) - 2.3) / 0.65));
      const lum = 0.2126 * c[i] + 0.7152 * c[i + 1] + 0.0722 * c[i + 2], d = 0.2 + 0.4 * k, h = 0.38 * k;
      [haze.r, haze.g, haze.b].forEach((hz, j) => { c[i + j] = (c[i + j] * (1 - d) + lum * d) * (1 - h) + hz * h; });
    }
    return this;
  }
  mesh(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeVertexNormals();
    return new THREE.Mesh(g, mat);
  }
}

const lambert = (o = {}) => new THREE.MeshLambertMaterial({ flatShading: true, ...o });

export function buildSet(scene) {
  const SET_CFG = (window.FILM && window.FILM.edl && window.FILM.edl.set) || {};   // topic.json "set": chalk text, monitor lines
  const root = new THREE.Group(); root.name = 'set'; scene.add(root);
  const R = rng(7);
  const rr = (a, b) => a + (b - a) * R();
  const pick = a => a[Math.floor(R() * a.length)];

  scene.fog = new THREE.Fog('#8795AE', 5.5, 15);
  scene.background = new THREE.Color('#8795AE');

  const room = new Batch(1), props = new Batch(2), plants = new Batch(3), glowB = new Batch(4);
  const glows = [], blobs = [];
  const WOOD = '#A87C55', DWOOD = '#694934', TEAL = '#2F5D50', IRON = '#34302F', BRASS = '#D9A441';
  const LEAF = ['#3F6B3A', '#5E8C4A', '#7FAE5A'], TERRA = ['#A9644C', '#975844', '#B37259', '#8C5242'];

  // ---------- floor ----------
  const brickTex = canvasTex(1024, 1024, (g, w) => {
    const r = rng(11);
    g.fillStyle = '#2E2E3A'; g.fillRect(0, 0, w, w);
    const bw = 73, bh = 36.5;
    const cols = ['#464756', '#424352', '#3F404E', '#4A4B5A', '#444553', '#414252'];
    for (let row = 0; row * bh < w; row++) {
      const off = (row % 2) * bw / 2;
      for (let x = -off; x < w; x += bw) {
        g.fillStyle = cols[Math.floor(r() * cols.length)];
        g.fillRect(x + 2, row * bh + 2, bw - 4, bh - 4);
        for (let i = 0; i < 6; i++) {
          g.fillStyle = r() < 0.5 ? 'rgba(190,210,240,.06)' : 'rgba(8,12,22,.12)';
          g.fillRect(x + 4 + r() * (bw - 14), row * bh + 4 + r() * (bh - 12), 2 + r() * 8, 2 + r() * 4);
        }
      }
    }
  });
  brickTex.wrapS = brickTex.wrapT = THREE.RepeatWrapping;
  brickTex.repeat.set(10 / 3.5, 11 / 3.5);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 11), lambert({ map: brickTex, color: '#D4DCEA' }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 1.8); floor.receiveShadow = true; root.add(floor);

  // ---------- rug ----------
  // Calm dark field so that the only strong shape is the loop: a pale worn ring with tread trails and arrows.
  // Canvas angle == world atan2(z, x), so arrows pointing to increasing angle follow pip's direction of travel.
  const rugTex = canvasTex(1024, 1024, (g, w) => {
    const r = rng(23), c = w / 2, px = m => m / 1.2 * c, TAU = Math.PI * 2;
    const disc = (rad, col) => { g.fillStyle = col; g.beginPath(); g.arc(c, c, px(rad), 0, TAU); g.fill(); };
    const circle = (rad, col, width, a0 = 0, a1 = TAU) => { g.strokeStyle = col; g.lineWidth = width; g.beginPath(); g.arc(c, c, px(rad), a0, a1); g.stroke(); };
    disc(1.2, '#1B2A3A'); disc(1.17, '#35546A'); disc(1.135, '#1F3042');
    disc(0.76, '#233749'); circle(0.5, '#2C455A', px(0.03)); circle(0.24, '#2C455A', px(0.025));
    for (let rad = 0.04; rad < 1.18; rad += 0.034) { // faint weave
      const n = Math.floor(rad * 110);
      for (let i = 0; i < n; i++) { const a = i / n * TAU + rad * 31; circle(rad, i % 2 ? 'rgba(180,210,235,.07)' : 'rgba(0,0,0,.1)', 5, a, a + 2.6 / n); }
    }
    // the worn ring
    circle(LOOP_R, '#0B121C', px(0.35));
    circle(LOOP_R, '#F1E3C2', px(0.29));
    for (let i = 0; i < 900; i++) { // scuffed wear
      const a = r() * TAU, rad = LOOP_R + (r() - 0.5) * 0.24;
      circle(rad, r() < 0.7 ? 'rgba(150,112,76,.2)' : 'rgba(255,250,235,.45)', 2 + r() * 5, a, a + 0.015 + r() * 0.06);
    }
    // two tread trails: cleat prints
    for (const off of [-0.108, 0.108]) {
      circle(LOOP_R + off, 'rgba(96,66,48,.45)', px(0.044));
      for (let i = 0; i < 112; i++) { const a = i / 112 * TAU; circle(LOOP_R + off, '#4A3228', px(0.044), a, a + 0.026); }
    }
    // direction arrows
    for (let i = 0; i < 12; i++) {
      const a = (i + 0.5) / 12 * TAU;
      g.save(); g.translate(c + Math.cos(a) * px(LOOP_R), c + Math.sin(a) * px(LOOP_R)); g.rotate(a + Math.PI / 2); // +x = travel
      g.fillStyle = '#D9381E'; g.beginPath();
      [[0.105, 0], [-0.025, 0.082], [-0.085, 0.082], [0.035, 0], [-0.085, -0.082], [-0.025, -0.082]]
        .forEach(([x, y], k) => g[k ? 'lineTo' : 'moveTo'](px(x), px(y)));
      g.closePath(); g.fill(); g.restore();
    }
  });
  const rug = new THREE.Mesh(new THREE.CircleGeometry(1.2, 56), lambert({ map: rugTex, color: '#E6E6E6' }));
  rug.rotation.x = -Math.PI / 2; rug.position.y = 0.008; rug.receiveShadow = true; root.add(rug);
  for (let i = 0; i < 72; i++) { // fringe tassels
    const a = i / 72 * Math.PI * 2;
    room.box(0.07, 0.006, 0.018, '#8FA3B5', Math.cos(a) * 1.225, 0.006, Math.sin(a) * 1.225, [0, -a, 0]);
  }

  // ---------- chalk note (one crisp decal on a slate patch; wipes away with chalkScuff) ----------
  const chalkTex = canvasTex(1024, 288, (g, w, h) => {
    g.fillStyle = '#F6EDD8'; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 70); g.fill();
    g.fillStyle = '#101B28'; g.beginPath(); g.roundRect(18, 18, w - 36, h - 36, 58); g.fill();
    g.font = 'bold 112px "DejaVu Sans Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#FFFFFF'; g.fillText(SET_CFG.chalk || '', w / 2, h / 2 + 4);
  });
  const chalk = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.281),
    new THREE.MeshBasicMaterial({ map: chalkTex, transparent: true, depthWrite: false, color: '#EDEDED' }));
  chalk.rotation.x = -Math.PI / 2; chalk.position.set(0, 0.013, LOOP_R); chalk.renderOrder = 1; chalk.visible = !!SET_CFG.chalk; root.add(chalk);

  // ---------- walls ----------
  const brickRow = (axis, at, from, to, rows, y0 = 0) => {
    for (let j = 0; j < rows; j++) {
      for (let u = from - (j % 2) * 0.16; u < to; u += 0.32) {
        const a = Math.max(u, from), b = Math.min(u + 0.305, to); if (b - a < 0.05) continue;
        const col = pick(['#6F5A5C', '#615055', '#695659', '#776163']);
        if (axis === 'x') room.box(b - a, 0.105, 0.16, col, (a + b) / 2, y0 + 0.058 + j * 0.118, at);
        else room.box(0.16, 0.105, b - a, col, at, y0 + 0.058 + j * 0.118, (a + b) / 2);
      }
    }
  };
  const BZ = -3.1, RX = 3.1, LX = -3.0;
  brickRow('x', BZ, -3.0, 3.1, 5); room.box(6.2, 0.07, 0.26, WOOD, 0.05, 0.63, BZ + 0.03);
  brickRow('z', RX, -3.1, 3.4, 4); room.box(0.26, 0.07, 6.5, WOOD, RX - 0.03, 0.51, 0.15);
  brickRow('x', 6.6, -3.2, 3.2, 5);
  // teal iron mullions (instanced)
  const bars = [];
  const bar = (x, y, z, w, h, d, rz = 0) => bars.push([x, y, z, w, h, d, rz]);
  for (let x = -3.0; x <= 3.11; x += 0.61) bar(x, 2.25, BZ, 0.055, 3.2, 0.07);
  for (const y of [0.69, 1.93, 2.85, 3.85]) bar(0.05, y, BZ, 6.15, y > 3.5 ? 0.12 : 0.05, 0.08);
  for (let x = -2.69; x < 3; x += 0.61) { bar(x - 0.13, 2.99, BZ, 0.025, 0.4, 0.04, -0.75); bar(x + 0.13, 2.99, BZ, 0.025, 0.4, 0.04, 0.75); }
  for (let z = -3.1; z <= 3.5; z += 0.65) bar(RX, 2.18, z, 0.07, 3.35, 0.055);
  for (const y of [0.58, 1.93, 2.85, 3.85]) bar(RX, y, 0.15, 0.08, 0.05, 6.55);
  for (let x = -3.0; x <= 3.1; x += 0.76) bar(x, 2.0, 6.6, 0.06, 2.9, 0.06);
  for (const y of [0.66, 2.1, 3.45]) bar(0, y, 6.6, 6.2, 0.06, 0.06);
  const mull = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), lambert({ color: '#34505A' }), bars.length);
  bars.forEach((b, i) => mull.setMatrixAt(i, new THREE.Matrix4().compose(V(b[0], b[1], b[2]),
    new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), b[6]), V(b[3], b[4], b[5]))));
  mull.frustumCulled = false; root.add(mull);
  // faint panes
  const paneB = new Batch(5);
  for (const [x, y] of [[-2.69, 1.31], [-0.86, 2.39], [0.36, 1.31], [1.58, 2.39], [2.8, 1.31]])
    paneB.add(new THREE.PlaneGeometry(0.56, y > 2 ? 0.87 : 1.19), '#CFE0F5', [x, y, BZ - 0.01]);
  root.add(paneB.mesh(new THREE.MeshBasicMaterial({ color: '#ffffff', vertexColors: true, transparent: true, opacity: 0.1, depthWrite: false })));
  // roof beams
  for (const z of [-3.05, -1.9]) {
    room.rod([-3.0, 3.35, z], [0.05, 4.35, z], 0.05, DWOOD, 4).rod([0.05, 4.35, z], [3.1, 3.35, z], 0.05, DWOOD, 4);
    room.box(6.2, 0.08, 0.09, DWOOD, 0.05, 3.38, z);
  }

  // left wall: plank wall, corkboard, pegboard
  for (let z = -3.1; z < 3.4; z += 0.26) room.box(0.1, 2.9, 0.25, pick(['#7A5446', '#62453C', '#8A6252']), LX - 0.05, 1.45, z + 0.13);
  room.box(0.06, 0.09, 6.5, DWOOD, LX + 0.01, 2.93, 0.15);
  room.box(0.04, 0.92, 1.28, DWOOD, LX + 0.02, 1.55, -2.0); room.box(0.04, 0.82, 1.18, '#A89076', LX + 0.04, 1.55, -2.0, undefined, 0.02);
  const paper = ['#FFF6E6', '#FFC845', '#FF9C7A', '#9FD8C8', '#FFF6E6'];
  for (let i = 0; i < 14; i++) {
    const z = -2.5 + (i % 5) * 0.25 + rr(-0.03, 0.03), y = 1.25 + Math.floor(i / 5) * 0.28 + rr(-0.03, 0.03), tilt = rr(-0.18, 0.18);
    room.box(0.01, 0.2, 0.17, pick(paper), LX + 0.065 + i * 0.0004, y, z, [tilt, 0, 0], 0.01);
    for (let k = 0; k < 3; k++) room.box(0.004, 0.012, 0.11, '#6B4A3A', LX + 0.076 + i * 0.0004, y + 0.035 - k * 0.04, z, [tilt, 0, 0]);
    room.ball(0.016, '#E4572E', LX + 0.085, y + 0.085, z);
  }
  room.box(0.04, 0.9, 1.2, '#A99C8C', LX + 0.03, 1.45, -0.45);
  for (let y = 1.1; y < 1.9; y += 0.16) for (let z = -0.95; z < 0.1; z += 0.16) room.box(0.006, 0.022, 0.022, '#5A3B22', LX + 0.055, y, z);
  const tool = (z, y, headW, headH, col) => { room.box(0.035, 0.32, 0.045, WOOD, LX + 0.08, y - 0.16, z); room.box(0.05, headH, headW, col, LX + 0.085, y, z); };
  tool(-0.85, 1.75, 0.17, 0.07, IRON); tool(-0.6, 1.72, 0.07, 0.14, '#8E9AA0'); tool(-0.38, 1.76, 0.13, 0.1, TEAL); tool(-0.12, 1.7, 0.09, 0.18, '#E4572E');
  room.add(new THREE.TorusGeometry(0.13, 0.025, 5, 12), '#7FAE5A', [LX + 0.09, 1.2, -0.65], [0, Math.PI / 2, 0]);

  // ---------- plants ----------
  function leafCluster(x, y, z, r, n, style) {
    if (style === 'cactus') {
      plants.cyl(r * 0.32, r * 0.36, r * 1.5, 7, '#5E8C4A', x, y + r * 0.7, z).ball(r * 0.32, '#5E8C4A', x, y + r * 1.45, z);
      plants.cyl(r * 0.16, r * 0.16, r * 0.6, 6, '#7FAE5A', x + r * 0.45, y + r * 0.9, z, [0, 0, -0.7]).ball(r * 0.11, '#FF7A59', x, y + r * 1.8, z);
      return;
    }
    if (style === 'blade') {
      for (let i = 0; i < n; i++) {
        const a = rr(0, 7), tilt = rr(0.1, 0.6), h = r * rr(1.5, 2.5);
        plants.add(new THREE.ConeGeometry(r * 0.17, h, 4), pick(LEAF),
          [x + Math.cos(a) * Math.sin(tilt) * h * 0.45, y + h * 0.42, z + Math.sin(a) * Math.sin(tilt) * h * 0.45],
          [Math.sin(a) * tilt, 0, -Math.cos(a) * tilt], [1, 1, 0.35]);
      }
      return;
    }
    for (let i = 0; i < n; i++) {
      const a = rr(0, 7), u = rr(0, 1), rad = r * Math.sqrt(rr(0.05, 1));
      plants.add(new THREE.OctahedronGeometry(r * rr(0.36, 0.56), 0), pick(LEAF),
        [x + Math.cos(a) * rad, y + r * (0.25 + u * 1.05), z + Math.sin(a) * rad], [rr(-0.7, 0.7), rr(0, 3), rr(-0.7, 0.7)], [1, 0.3, 0.7]);
    }
    if (R() < 0.35) for (let i = 0; i < 4; i++) plants.ball(r * 0.13, pick(['#FF7A59', '#FFD166', '#FFF1DC']), x + rr(-r, r) * 0.7, y + r * rr(0.9, 1.4), z + rr(-r, r) * 0.7);
  }
  let potCount = 0;
  function pot(x, y, z, r, style = 'bush', n = 16, shadow = false) {
    const h = r * 1.55, col = pick(TERRA); potCount++;
    plants.cyl(r, r * 0.68, h, 8, col, x, y + h / 2, z, undefined, true).cyl(r * 1.14, r * 1.14, r * 0.3, 8, col, x, y + h, z, undefined, true)
      ;
    plants.add(new THREE.CircleGeometry(r * 1.14, 8), '#4A2E20', [x, y + h + r * 0.158, z], [-Math.PI / 2, 0, 0]);
    leafCluster(x, y + h, z, r * 1.45, n, style);
    if (shadow) blobs.push([x, z, r * 3, r * 3]);
  }

  // potting shelves on the back wall (frame the desk side)
  const wallShelf = (x0, x1, y) => {
    room.box(x1 - x0, 0.045, 0.24, WOOD, (x0 + x1) / 2, y, BZ + 0.17);
    for (const x of [x0 + 0.1, x1 - 0.1]) room.rod([x, y - 0.2, BZ + 0.05], [x, y - 0.02, BZ + 0.24], 0.016, IRON, 4);
    for (let x = x0 + 0.14; x < x1 - 0.08; x += rr(0.22, 0.3)) {
      if (R() < 0.2) {
        const col = pick(['#2F8F83', '#E4572E', '#EFE6D2', '#F5C542']);
        room.cyl(0.055, 0.055, 0.15, 8, col, x, y + 0.1, BZ + 0.17).cyl(0.035, 0.035, 0.035, 8, DWOOD, x, y + 0.195, BZ + 0.17);
      } else pot(x, y + 0.022, BZ + 0.17, rr(0.055, 0.08), pick(['bush', 'bush', 'blade', 'cactus']), 9);
    }
  };
  wallShelf(-2.95, -0.75, 0.93); wallShelf(-2.95, -2.05, 1.62); wallShelf(-1.2, -0.45, 1.68);
  wallShelf(-2.6, -2.02, 1.27); wallShelf(-1.64, -0.8, 1.27); wallShelf(-0.35, 0.95, 1.05); wallShelf(1.0, 2.5, 1.55);

  // back-wall floor row
  for (const [x, z, r, st] of [[-0.75, -2.75, 0.17, 'bush'], [-0.3, -2.55, 0.12, 'blade'], [0.12, -2.8, 0.2, 'bush'],
    [0.55, -2.5, 0.11, 'cactus'], [0.95, -2.75, 0.18, 'blade'], [2.75, -2.65, 0.19, 'bush'], [-2.65, -2.7, 0.18, 'blade']])
    pot(x, 0, z, r, st, 18, true);
  // big plant, back centre-right
  room.box(0.55, 0.28, 0.55, DWOOD, 0.62, 0.14, -2.85);
  plants.cyl(0.25, 0.18, 0.36, 9, '#C4643F', 0.62, 0.46, -2.85);
  for (let i = 0; i < 17; i++) {
    const a = i * 2.4, h = rr(0.45, 1.55), lx = 0.62 + Math.cos(a) * rr(0.15, 0.5), ly = 0.65 + h, lz = -2.82 + Math.sin(a) * rr(0.05, 0.25);
    plants.rod([0.62, 0.62, -2.85], [lx, ly, lz], 0.013, '#3F6B3A', 4);
    plants.add(new THREE.IcosahedronGeometry(0.19, 0), pick(LEAF), [lx, ly, lz], [rr(0.5, 1.2), rr(-0.6, 0.6), a], [1, 0.14, 0.65]);
  }
  blobs.push([0.62, -2.85, 1.0, 0.9]);
  // sides and foreground
  for (const [x, z, r, st] of [[-2.7, -0.95, 0.2, 'bush'], [-2.65, -0.35, 0.13, 'cactus'], [-2.55, 0.45, 0.22, 'blade'], [-2.75, 1.25, 0.17, 'bush'], [-2.4, 1.9, 0.13, 'bush'],
    [2.7, -0.55, 0.2, 'blade'], [2.65, 0.1, 0.13, 'bush'], [2.7, 1.85, 0.21, 'bush'], [2.3, 2.3, 0.13, 'cactus'],
    [-1.0, 2.05, 0.13, 'bush'], [-1.35, 2.35, 0.1, 'cactus'], [1.05, 2.15, 0.11, 'blade'], [1.45, 1.95, 0.14, 'bush'], [-1.9, 2.7, 0.18, 'bush'], [1.9, 3.0, 0.18, 'blade'], [0.4, 3.5, 0.15, 'bush'], [-0.9, 4.9, 0.2, 'blade'],
    [-2.8, 5.8, 0.25, 'bush'], [2.7, 5.7, 0.24, 'blade'], [1.0, 6.2, 0.2, 'bush']])
    pot(x, 0, z, r, st, 14, true);
  // hanging baskets and vines
  function vine(x, y, z, len) {
    let px = x, pz = z;
    for (let d = 0; d < len; d += 0.098) {
      const nx = x + Math.sin(d * 7 + x * 9) * 0.045, nz = z + Math.cos(d * 5 + z * 3) * 0.03;
      plants.add(new THREE.OctahedronGeometry(rr(0.04, 0.065), 0), pick(LEAF), [nx + rr(-0.035, 0.035), y - d, nz], [rr(-1, 1), rr(0, 3), rr(-1, 1)], [1, 0.3, 0.75]);
      if (d % 0.34 < 0.085) plants.rod([px, y - d + 0.34 > y ? y : y - d + 0.34, pz], [nx, y - d, nz], 0.006, '#3F6B3A', 3), px = nx, pz = nz;
    }
  }
  for (const [x, y, z, l] of [[-2.9, 3.3, -2.9, 1.3], [-2.55, 3.35, -2.95, 0.8], [-1.35, 3.35, -2.98, 0.95], [-0.2, 3.38, -2.95, 0.55], [1.25, 3.35, -2.95, 1.1], [1.55, 3.35, -2.98, 0.65],
    [2.9, 3.3, -2.8, 1.5], [3.0, 2.85, -1.2, 0.9], [3.0, 2.85, 0.5, 1.2], [-2.9, 2.9, -1.1, 0.75], [-2.9, 2.9, 0.6, 1.0]]) vine(x, y, z, l);
  for (const [x, y, z] of [[-2.35, 2.42, -2.6], [-0.65, 2.55, -2.65], [1.95, 2.35, -2.5]]) {
    pot(x, y, z, 0.11, 'bush', 15);
    for (const dx of [-0.11, 0.11]) plants.rod([x + dx, y + 0.17, z], [x, 3.38, z], 0.005, IRON, 3);
    vine(x - 0.1, y + 0.12, z + 0.06, 0.5); vine(x + 0.1, y + 0.12, z + 0.05, 0.3);
  }

  // small hanging planter + trailing vines framing noor's head
  pot(-2.08, 1.4, -2.78, 0.08, 'bush', 12);
  for (const dx of [-0.075, 0.075]) plants.rod([-2.08 + dx, 1.52, -2.78], [-2.08, 3.38, -2.78], 0.004, IRON, 3);
  vine(-2.14, 1.48, -2.7, 0.34); vine(-1.62, 2.1, -2.9, 0.56);

  // ---------- desk ----------
  const DX = -1.7, DZ = -1.6, TOP = 0.76;
  for (let i = 0; i < 4; i++) props.box(1.22, 0.055, 0.1525, i % 2 ? WOOD : '#BF8043', DX, TOP - 0.0275, DZ - 0.229 + i * 0.1525);
  for (const x of [-0.56, 0.56]) for (const z of [-0.25, 0.25]) props.box(0.07, 0.71, 0.07, DWOOD, DX + x, 0.355, DZ + z);
  for (let i = 0; i < 6; i++) props.box(0.17, 0.52, 0.025, i % 2 ? '#9A6636' : '#8A5A2E', DX - 0.44 + i * 0.176, 0.43, DZ + 0.265);
  props.box(1.12, 0.05, 0.035, TEAL, DX, 0.66, DZ + 0.285);
  blobs.push([DX, DZ, 1.7, 1.0]);
  // keyboard
  props.box(0.4, 0.022, 0.15, '#EFE6D2', DX, TOP + 0.011, -1.76);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 10; c++)
    props.box(0.029, 0.012, 0.032, (r === 2 && c > 7) ? '#E4572E' : '#4A505C', DX - 0.164 + c * 0.0365, TOP + 0.027, -1.80 + r * 0.04);
  // lamp (right end)
  props.cyl(0.075, 0.085, 0.025, 10, TEAL, -1.19, TOP + 0.012, -1.78)
    .rod([-1.19, TOP, -1.78], [-1.13, 1.02, -1.82], 0.012, IRON).rod([-1.13, 1.02, -1.82], [-1.2, 1.15, -1.75], 0.012, IRON)
    .add(new THREE.ConeGeometry(0.09, 0.12, 10, 1, true), TEAL, [-1.23, 1.13, -1.73], [-0.3, 0, -0.55]);
  glowB.ball(0.035, '#FFE2A8', -1.245, 1.095, -1.72); glows.push([-1.25, 1.09, -1.7, 0.28]);
  // mug, sticky note, cactus, books, papers
  props.cyl(0.045, 0.04, 0.1, 10, '#E4572E', -1.44, TOP + 0.05, -1.5).cyl(0.036, 0.036, 0.005, 10, '#4A2A18', -1.44, TOP + 0.101, -1.5)
    .add(new THREE.TorusGeometry(0.028, 0.009, 5, 10), '#E4572E', [-1.388, TOP + 0.052, -1.5]);
  props.box(0.09, 0.003, 0.09, '#FFC845', -1.95, TOP + 0.003, -1.46, [0, 0.3, 0]).box(0.085, 0.003, 0.085, '#FF9C7A', -1.85, TOP + 0.003, -1.41, [0, -0.2, 0]);
  pot(-2.22, TOP, -1.4, 0.045, 'cactus');
  props.box(0.2, 0.035, 0.15, TEAL, -2.14, TOP + 0.018, -1.9, [0, 0.2, 0]).box(0.18, 0.03, 0.14, '#E4572E', -2.14, TOP + 0.05, -1.9, [0, -0.1, 0]).box(0.17, 0.03, 0.13, '#F5C542', -2.14, TOP + 0.08, -1.9, [0, 0.1, 0]);
  for (let i = 0; i < 3; i++) props.box(0.17, 0.003, 0.22, '#FFF6E6', -1.3, TOP + 0.002 + i * 0.004, -1.63, [0, -0.25 + i * 0.14, 0]);
  // desk bell
  const BELL = V(-1.28, TOP + 0.07, -1.38);
  props.cyl(0.07, 0.078, 0.022, 12, IRON, BELL.x, TOP + 0.011, BELL.z);
  const bellB = new Batch(8);
  bellB.add(new THREE.SphereGeometry(0.062, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2), '#FFCF55', [0, 0, 0])
    .cyl(0.008, 0.008, 0.03, 6, '#C99430', 0, 0.072, 0).ball(0.017, '#FFE08A', 0, 0.09, 0);
  const bell = bellB.mesh(lambert({ vertexColors: true, emissive: '#5A3A00' })); bell.position.set(BELL.x, TOP + 0.022, BELL.z); root.add(bell);
  // stool
  const SX = -1.7, SZ = -2.12;
  props.cyl(0.18, 0.17, 0.06, 12, '#2F8F83', SX, 0.47, SZ).cyl(0.17, 0.17, 0.025, 12, DWOOD, SX, 0.43, SZ);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.78; props.rod([SX + Math.cos(a) * 0.18, 0, SZ + Math.sin(a) * 0.18], [SX + Math.cos(a) * 0.1, 0.43, SZ + Math.sin(a) * 0.1], 0.022, DWOOD, 6); }
  props.add(new THREE.TorusGeometry(0.14, 0.01, 4, 12), IRON, [SX, 0.17, SZ], [Math.PI / 2, 0, 0]);
  blobs.push([SX, SZ, 0.55, 0.55]);

  // monitor, angled toward noor but still glimpsed from camera side
  const MON = V(-2.15, 1.04, -1.68), MYAW = 1.75;
  const mg = new THREE.Group(); mg.position.copy(MON); mg.rotation.y = MYAW; root.add(mg);
  const monB = new Batch(9);
  monB.box(0.46, 0.32, 0.035, '#3A3F47', 0, 0, -0.022).box(0.3, 0.2, 0.04, '#2C3038', 0, 0, -0.055)
    .box(0.05, 0.14, 0.03, IRON, 0, -0.2, -0.05).box(0.2, 0.018, 0.13, IRON, 0, -0.271, -0.03)
    .box(0.09, 0.07, 0.004, '#FFC845', -0.07, 0.03, -0.077, [0, 0, 0.12]).box(0.08, 0.06, 0.004, '#9FD8C8', 0.07, -0.03, -0.077, [0, 0, -0.1]);
  mg.add(monB.mesh(lambert({ vertexColors: true })));
  const monCanvas = document.createElement('canvas'); monCanvas.width = 384; monCanvas.height = 256;
  const monTex = new THREE.CanvasTexture(monCanvas); monTex.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.28), new THREE.MeshBasicMaterial({ map: monTex, toneMapped: false, fog: false }));
  screen.position.z = -0.003; mg.add(screen);
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.016, 0.01), new THREE.MeshBasicMaterial({ color: '#FFB347' }));
  led.position.set(0, 0.125, -0.044); mg.add(led);
  let monKey = '';
  function drawMonitor(mode, step) {
    const key = mode + ':' + step; if (key === monKey) return; monKey = key;
    const g = monCanvas.getContext('2d');
    g.fillStyle = mode === 'done' ? '#12403A' : '#13202B'; g.fillRect(0, 0, 384, 256);
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    if (mode === 'done') {
      g.strokeStyle = '#6FF2D4'; g.lineWidth = 22; g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(125, 100); g.lineTo(172, 145); g.lineTo(265, 55); g.stroke();
      g.fillStyle = '#EFFFF9'; g.textAlign = 'center'; g.font = 'bold 62px "DejaVu Sans Mono", monospace'; g.fillText('done', 192, 226);
    } else if (mode !== 'off') {
      g.fillStyle = '#26394A'; g.fillRect(0, 0, 384, 36);
      ['#FF5A5A', '#FFB347', '#6FF2D4'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(20 + i * 24, 18, 7, 0, 7); g.fill(); });
      const acts = (SET_CFG.monitorActions && SET_CFG.monitorActions.length === 4) ? SET_CFG.monitorActions : ['read file', 'run step', 'check result', 'write note'];
      g.font = 'bold 22px "DejaVu Sans Mono", monospace';
      for (let i = 0; i < 5; i++) {
        const n = step - 4 + i;
        g.fillStyle = i === 4 ? '#FFB347' : '#6FF2D4';
        g.fillText(`${n} ${acts[((n % 4) + 4) % 4]}`, 14, 70 + i * 34);
      }
      g.fillStyle = '#EFE6D2'; g.fillText(`step ${step} ...`, 14, 242);
    }
    monTex.needsUpdate = true;
  }

  // ---------- stove ----------
  const STOVE = V(1.9, 0, -1.6);
  const face = Math.atan2(-0.65, 0.76); // front of stove, toward the rug
  const fx = Math.sin(face), fz = Math.cos(face), sx = Math.cos(face), sz = -Math.sin(face);
  const at = (f, s, y) => [STOVE.x + fx * f + sx * s, y, STOVE.z + fz * f + sz * s];
  room.cyl(0.56, 0.58, 0.05, 10, '#6E5C55', STOVE.x, 0.025, STOVE.z);
  const belly = [[0.02, 0.16], [0.26, 0.17], [0.36, 0.28], [0.4, 0.46], [0.37, 0.64], [0.27, 0.78], [0.2, 0.86], [0.02, 0.87]].map(p => new THREE.Vector2(...p));
  props.add(new THREE.LatheGeometry(belly, 14), '#3B3436', [STOVE.x, 0, STOVE.z], [0, face, 0]);
  for (const y of [0.29, 0.68]) props.add(new THREE.TorusGeometry(y < 0.5 ? 0.37 : 0.355, 0.022, 5, 18), BRASS, [STOVE.x, y, STOVE.z], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + face + 0.78; props.rod([STOVE.x + Math.sin(a) * 0.34, 0.03, STOVE.z + Math.cos(a) * 0.34], [STOVE.x + Math.sin(a) * 0.22, 0.24, STOVE.z + Math.cos(a) * 0.22], 0.04, IRON, 6); }
  // door frame and grate
  props.add(new THREE.BoxGeometry(0.36, 0.28, 0.08), IRON, at(0.375, 0, 0.47), [0, face, 0]);
  const fireMat = new THREE.MeshBasicMaterial({ color: '#FF8A2A', fog: false, toneMapped: false });
  const fire = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.2), fireMat);
  fire.position.set(...at(0.417, 0, 0.47)); fire.rotation.y = face; root.add(fire);
  const flameB = new Batch(10);
  for (let i = 0; i < 6; i++) flameB.add(new THREE.ConeGeometry(0.035, 0.1 + (i % 3) * 0.035, 4), i % 2 ? '#FFE27A' : '#FFC040', [(i - 2.5) * 0.045, 0.05 + (i % 3) * 0.015, 0], [0, 0, 0], [1, 1, 0.15]);
  const flames = flameB.mesh(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false }));
  flames.position.set(...at(0.423, 0, 0.37)); flames.rotation.y = face; root.add(flames);
  for (let i = -2; i <= 2; i++) props.add(new THREE.BoxGeometry(0.016, 0.22, 0.014), IRON, at(0.436, i * 0.056, 0.47), [0, face, 0]);
  props.add(new THREE.SphereGeometry(0.022, 6, 4), BRASS, at(0.43, 0.165, 0.47));
  // funnel hopper on top
  const MOUTH = V(...at(0.07, 0, 1.12));
  props.cyl(0.09, 0.11, 0.12, 10, IRON, ...at(0.07, 0, 0.9));
  props.add(new THREE.CylinderGeometry(0.2, 0.08, 0.2, 12, 1, true), BRASS, at(0.07, 0, 1.02));
  props.add(new THREE.CylinderGeometry(0.075, 0.185, 0.19, 12, 1, true).scale(-1, 1, 1), '#5A3A20', at(0.07, 0, 1.025));
  props.add(new THREE.TorusGeometry(0.2, 0.022, 5, 18), '#D9A441', at(0.07, 0, 1.12), [Math.PI / 2, 0, 0]);
  // chimney out of the back
  const cb = at(-0.2, 0.12, 0.76);
  props.rod(cb, at(-0.26, 0.27, 1.1), 0.07, '#4A4244', 8).rod(at(-0.26, 0.27, 1.07), at(-0.26, 0.27, 3.8), 0.07, '#4A4244', 8);
  for (const y of [1.15, 1.9, 2.8]) props.add(new THREE.TorusGeometry(0.078, 0.016, 4, 10), BRASS, at(-0.26, 0.27, y), [Math.PI / 2, 0, 0]);
  blobs.push([STOVE.x, STOVE.z, 1.25, 1.25]);
  // coal bucket + firewood
  props.cyl(0.14, 0.11, 0.2, 9, TEAL, 2.55, 0.1, -1.25);
  for (let i = 0; i < 7; i++) props.ball(0.05, '#2A2426', 2.55 + rr(-0.08, 0.08), 0.21 + rr(0, 0.03), -1.25 + rr(-0.08, 0.08));
  for (let i = 0; i < 6; i++) {
    const row = i < 3 ? 0 : i < 5 ? 1 : 2, col = i - [0, 3, 5][row];
    const x = 2.5 + col * 0.14 + row * 0.07, y = 0.07 + row * 0.115;
    props.cyl(0.065, 0.065, 0.42, 7, DWOOD, x, y, -2.2, [Math.PI / 2, 0, 0]).cyl(0.052, 0.052, 0.43, 7, '#E0AE72', x, y, -2.2, [Math.PI / 2, 0, 0]);
  }

  // ---------- right shelf with jars and the error log ----------
  const HX = 2.62, HZ = 0.92;
  for (const z of [-0.43, 0.43]) props.box(0.3, 1.34, 0.045, DWOOD, HX, 0.67, HZ + z);
  for (const y of [0.1, 0.5, 0.9, 1.3]) props.box(0.32, 0.04, 0.9, WOOD, HX, y, HZ);
  for (const y of [0.12, 0.52, 0.92, 1.32]) for (let z = -0.31; z < 0.35; z += 0.2) {
    if (y === 0.52 && Math.abs(z) < 0.2) continue;
    const col = pick(['#2F8F83', '#E4572E', '#F5C542', '#9FD8C8', '#EFE6D2', '#7A4C8C']), h = rr(0.11, 0.2);
    if (y > 1.2 && R() < 0.6) pot(HX, y, HZ + z, 0.065, 'bush', 10);
    else props.cyl(0.07, 0.07, h, 9, col, HX, y + h / 2, HZ + z + rr(-0.02, 0.02)).cyl(0.045, 0.05, 0.035, 9, DWOOD, HX, y + h + 0.015, HZ + z);
  }
  vine(HX - 0.14, 1.3, HZ + 0.4, 0.8);
  blobs.push([HX, HZ, 0.7, 1.3]);
  const LOG = V(2.42, 0.69, HZ);
  const logTex = canvasTex(256, 320, (g, w, h) => {
    g.fillStyle = '#FFF1D2'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#C23B30'; g.fillRect(0, 0, w, 96);
    g.fillStyle = '#FFF6E6'; g.font = 'bold 40px "DejaVu Sans", sans-serif'; g.textAlign = 'center';
    g.fillText('error', w / 2, 43); g.fillText('log', w / 2, 84);
    const r = rng(41);
    for (let i = 0; i < 8; i++) { g.fillStyle = i === 3 ? '#E4572E' : '#8A6A55'; g.fillRect(24, 122 + i * 23, 90 + r() * 120, 9); }
  });
  const logMat = lambert({ map: logTex, emissive: '#FFD27A', emissiveMap: logTex, emissiveIntensity: 0 });
  const scrollG = new THREE.Group(); scrollG.position.copy(LOG); scrollG.rotation.y = -Math.PI / 2 + 0.22; root.add(scrollG);
  scrollG.add(new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.37), logMat));
  for (const y of [-0.195, 0.195]) {
    const c = Math.cos(-Math.PI / 2 + 0.22), s = Math.sin(-Math.PI / 2 + 0.22);
    props.rod([LOG.x - c * 0.175, LOG.y + y, LOG.z + s * 0.175], [LOG.x + c * 0.175, LOG.y + y, LOG.z - s * 0.175], 0.024, DWOOD, 7);
  }

  // ---------- crates, watering can, sacks ----------
  function crate(x, y, z, s, ry) {
    const c = Math.cos(ry), n = Math.sin(ry);
    props.box(s * 0.9, s * 0.9, s * 0.9, DWOOD, x, y + s / 2, z, [0, ry, 0]);
    for (const [px, pz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) props.box(s * 0.12, s, s * 0.12, WOOD, x + (c * px + n * pz) * s * 0.45, y + s / 2, z + (-n * px + c * pz) * s * 0.45, [0, ry, 0]);
    for (const h of [0.06, 0.5, 0.94]) props.box(s * 0.99, s * 0.12, s * 0.99, WOOD, x, y + s * h, z, [0, ry, 0], 0.1);
    if (y === 0) blobs.push([x, z, s * 1.8, s * 1.8]);
  }
  crate(-2.65, 0, -2.15, 0.42, 0.15); crate(-2.65, 0.42, -2.18, 0.3, -0.3); pot(-2.65, 0.72, -2.18, 0.09, 'bush', 14);
  crate(1.35, 0, -2.65, 0.38, -0.35); pot(1.35, 0.38, -2.65, 0.11, 'blade', 12);
  crate(-2.35, 0, 1.05, 0.3, 0.4); crate(2.35, 0, -0.95, 0.24, 0.5);
  const WX = 1.55, WZ = 1.5;
  props.cyl(0.12, 0.13, 0.2, 10, '#2F8F83', WX, 0.1, WZ).rod([WX - 0.1, 0.08, WZ], [WX - 0.3, 0.25, WZ], 0.024, '#2F8F83', 7)
    .cyl(0.05, 0.025, 0.045, 8, BRASS, WX - 0.32, 0.265, WZ, [0, 0, 0.87]).add(new THREE.TorusGeometry(0.095, 0.014, 5, 12, Math.PI), BRASS, [WX + 0.02, 0.2, WZ]);
  blobs.push([WX, WZ, 0.5, 0.4]);
  for (const [x, z, r] of [[-2.2, -2.8, 0.17], [2.15, -2.8, 0.2]]) { props.ball(r, '#D8B47E', x, r * 0.8, z, [1, 0.95, 0.85], 1).cyl(r * 0.28, r * 0.45, r * 0.4, 7, '#C79F68', x, r * 1.75, z); }
  // loose leaves and soil crumbs on the floor
  for (let i = 0; i < 40; i++) {
    const a = rr(0, 7), d = rr(1.35, 2.9);
    plants.add(new THREE.OctahedronGeometry(0.035, 0), pick(['#7FAE5A', '#D9A441', '#C4643F', '#5E8C4A']), [Math.cos(a) * d, 0.007, Math.sin(a) * d], [0, rr(0, 3), 0], [1, 0.12, 0.55]);
  }

  // camera-side wall (seen by low reverse angles)
  for (const [x0, x1, y] of [[-3.0, -1.2, 1.05], [-0.6, 0.9, 1.4], [1.5, 3.0, 0.95]]) {
    room.box(x1 - x0, 0.05, 0.24, WOOD, (x0 + x1) / 2, y, 6.42);
    for (let x = x0 + 0.2; x < x1 - 0.1; x += 0.42) pot(x, y + 0.025, 6.42, 0.1, pick(['bush', 'blade']), 6);
  }
  for (const [x, y, l] of [[-2.5, 3.4, 1.4], [-0.9, 3.4, 0.9], [0.5, 3.4, 1.2], [2.2, 3.4, 1.6]]) vine(x, y, 6.45, l);
  crate(-1.5, 0, 5.9, 0.45, 0.3); crate(1.7, 0, 6.0, 0.55, -0.2);

  // low clutter round the rug: crumpled attempts, chalk, papers, seedlings
  for (const [x, z] of [[-0.98, 1.28], [-0.82, 1.43], [-1.12, 1.55], [1.0, -1.38], [0.82, -1.55]]) props.ball(0.045, '#FFF1DC', x, 0.04, z, [1, 0.85, 1], 0, [x * 7, z * 3, 1]);
  for (const [x, z, a, col] of [[0.88, 1.38, 0.4, '#FFF6E6'], [1.02, 1.55, -0.3, '#FFF6E6'], [-0.55, -1.45, 0.2, '#9FD8C8'], [-0.92, 1.72, 0.9, '#FFC845']]) {
    props.box(0.19, 0.004, 0.25, col, x, 0.012 + a * 0.004, z, [0, a, 0], 0.02);
    for (let k = -2; k < 3; k++) props.box(0.13, 0.002, 0.012, '#6B4A3A', x + Math.sin(a) * k * 0.036, 0.018 + a * 0.004, z + Math.cos(a) * k * 0.036, [0, a, 0]);
  }
  for (const [x, z, a, col] of [[0.55, 1.4, 0.5, '#FFF8EA'], [0.64, 1.47, 1.3, '#FF9C7A'], [0.47, 1.5, -0.4, '#9FD8C8']]) props.cyl(0.014, 0.014, 0.11, 6, col, x, 0.016, z, [Math.PI / 2, 0, a]);
  for (const [x, z] of [[-0.5, 1.68], [0.3, -1.72], [1.2, 1.28]]) pot(x, 0, z, 0.065, 'bush', 10, true);
  props.box(0.34, 0.02, 0.045, '#8E9AA0', -1.35, 0.012, 1.2, [0, 0.8, 0]).add(new THREE.TorusGeometry(0.045, 0.017, 4, 8, 4.8), '#8E9AA0', [-1.22, 0.015, 1.06], [Math.PI / 2, 0, 0]);

  // ---------- hanging bulbs ----------
  const bulbs = [[-2.55, 2.35, -2.2], [-2.0, 1.98, -2.75], [-1.32, 2.2, -2.5], [-0.72, 1.92, -2.35], [-0.15, 2.28, -2.0], [-2.16, 1.6, -2.82], [-1.5, 1.7, -2.85], [0.42, 2.02, -2.4],
    [0.95, 2.45, -1.7], [1.42, 2.12, -2.55], [2.45, 2.0, -1.9], [2.55, 2.3, -0.2], [-2.45, 2.25, -0.5], [-0.75, 2.75, -1.45]];
  for (const [x, y, z] of bulbs) {
    props.rod([x, y + 0.07, z], [x, 3.6, z], 0.004, IRON, 3).cyl(0.022, 0.03, 0.05, 6, IRON, x, y + 0.055, z);
    glowB.ball(0.045, '#FFE2A8', x, y, z, [1, 1.2, 1], 1);
    glows.push([x, y, z, 0.34]);
  }
  const swag = bulbs.filter(b => b[2] < -1.6 && b[1] > 1.8).sort((a, b) => a[0] - b[0]);
  for (let i = 0; i < swag.length - 1; i++) { // swag wire
    const a = swag[i], b = swag[i + 1];
    props.rod([a[0], a[1] + 0.55, a[2]], [(a[0] + b[0]) / 2, Math.min(a[1], b[1]) + 0.4, (a[2] + b[2]) / 2], 0.004, IRON, 3);
    props.rod([(a[0] + b[0]) / 2, Math.min(a[1], b[1]) + 0.4, (a[2] + b[2]) / 2], [b[0], b[1] + 0.55, b[2]], 0.004, IRON, 3);
  }

  const roomMesh = room.recede().mesh(lambert({ vertexColors: true })), propMesh = props.recede().mesh(lambert({ vertexColors: true }));
  const plantMesh = plants.recede().mesh(lambert({ vertexColors: true, side: THREE.DoubleSide, emissive: '#0A140C' }));
  roomMesh.receiveShadow = propMesh.receiveShadow = true; propMesh.castShadow = plantMesh.castShadow = true;
  root.add(roomMesh, propMesh, plantMesh);
  root.add(glowB.mesh(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })));

  // ---------- glows & blob shadows ----------
  const dotTex = canvasTex(128, 128, g => {
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  });
  {
    const pos = [], uv = [], corner = [];
    for (const [x, y, z, s] of glows) for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      pos.push(x, y, z); uv.push(u, v); corner.push((u - 0.5) * s, (v - 0.5) * s);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('corner', new THREE.Float32BufferAttribute(corner, 2));
    const m = new THREE.ShaderMaterial({
      uniforms: { map: { value: dotTex } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute vec2 corner; varying vec2 vUv; void main(){ vUv=uv; vec4 p=modelViewMatrix*vec4(position,1.0); p.xy+=corner; p.z+=0.06; gl_Position=projectionMatrix*p; }',
      fragmentShader: 'uniform sampler2D map; varying vec2 vUv; void main(){ float a=texture2D(map,vUv).a; gl_FragColor=vec4(1.0,0.72,0.4,a*0.5); }',
    });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; root.add(mesh);
  }
  {
    const bb = new THREE.BufferGeometry(), pos = [], uv = [];
    blobs.forEach(([x, z, w, d], i) => {
      const y = 0.003 + (i % 7) * 0.0001;
      for (const [u, v] of [[0, 0], [1, 1], [1, 0], [0, 0], [0, 1], [1, 1]]) { pos.push(x + (u - 0.5) * w, y, z + (v - 0.5) * d); uv.push(u, v); }
    });
    bb.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    bb.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    root.add(new THREE.Mesh(bb, new THREE.MeshBasicMaterial({ map: dotTex, color: '#05080F', transparent: true, opacity: 0.8, depthWrite: false })));
  }
  const sprite = (color, size, pos) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    s.position.set(...pos); s.scale.setScalar(size); root.add(s); return s;
  };
  const stoveHalo = sprite('#FF7A22', 0.9, at(0.52, 0, 0.47));
  const mouthHalo = sprite('#FFA030', 0.55, [MOUTH.x, MOUTH.y + 0.03, MOUTH.z]);
  const logHalo = sprite('#FFC845', 0.75, [LOG.x - 0.08, LOG.y, LOG.z]);
  const bellHalo = sprite('#FFE08A', 0.32, [BELL.x, BELL.y + 0.02, BELL.z]);
  // sparks above the funnel (burnPulse)
  const SPARKS = 22, sparkPos = new Float32Array(SPARKS * 3);
  const sparkGeo = new THREE.BufferGeometry(); sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ map: dotTex, color: '#FFC04A', size: 0.06, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  sparks.frustumCulled = false; root.add(sparks);

  // ---------- outside: sky, sun, hills, trees ----------
  const skyTex = canvasTex(64, 512, (g, w, h) => {
    // cylinder spans y -4..12 ; v = (y+4)/16
    const gr = g.createLinearGradient(0, h, 0, 0), s = y => (y + 4) / 16;
    gr.addColorStop(0, '#D9B6B0'); gr.addColorStop(s(0.6), '#EFC4A8'); gr.addColorStop(s(1.8), '#DDB5B6');
    gr.addColorStop(s(3.2), '#ABA3C2'); gr.addColorStop(s(5.8), '#7476A4'); gr.addColorStop(s(8), '#525686'); gr.addColorStop(1, '#3B3F6A');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  const sky = new THREE.Mesh(new THREE.CylinderGeometry(13, 13, 16, 32, 1, true),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, toneMapped: false }));
  sky.position.y = 4; root.add(sky);
  const out = new Batch(12);
  out.add(new THREE.CircleGeometry(0.85, 24), '#FFF0CE', [-2.6, 2.55, -11.9], undefined, undefined, 0);
  out.add(new THREE.RingGeometry(0.85, 1.12, 24), '#EBDAC8', [-2.6, 2.55, -11.92], undefined, undefined, 0);
  for (const [x, y, z, w] of [[1.8, 3.6, -11.6, 2.6], [-5, 4.2, -11.5, 2.2], [4.8, 2.9, -11.4, 1.8], [-0.8, 4.9, -11.6, 1.7]]) {
    out.add(new THREE.CircleGeometry(0.5, 10), '#CDBFD0', [x, y, z], undefined, [w, 0.28, 1], 0);
    out.add(new THREE.CircleGeometry(0.5, 10), '#DCD0DA', [x + 0.4, y + 0.1, z + 0.02], undefined, [w * 0.6, 0.3, 1], 0);
  }
  const hill = (x, z, r, h, col) => out.add(new THREE.SphereGeometry(r, 12, 4, 0, Math.PI * 2, 0, Math.PI / 2), col, [x, -0.8, z], undefined, [1, h / r, 0.3], 0.03);
  hill(-6, -11, 4.5, 2.8, '#A2A6C2'); hill(0.5, -11.3, 4.2, 2.35, '#9DA2C0'); hill(6.5, -10.8, 4.5, 3.0, '#A2A6C2');
  hill(-3, -9.6, 3.4, 1.9, '#8C9CB2'); hill(3.2, -9.4, 3.6, 2.1, '#8696AC'); hill(-8, -8.5, 3, 2.3, '#8696AC'); hill(8, -8.5, 3, 2.3, '#8C9CB2');
  const tree = (x, y, z, s) => {
    const col = pick(['#6A8590', '#728D95', '#647F8C']);
    out.cyl(0.05 * s, 0.07 * s, 0.4 * s, 5, '#6B7385', x, y + 0.2 * s, z);
    for (let i = 0; i < 3; i++) out.add(new THREE.ConeGeometry((0.34 - i * 0.07) * s, 0.55 * s, 6), col, [x, y + (0.55 + i * 0.28) * s, z]);
  };
  for (let i = 0; i < 34; i++) { const x = -8 + i * 0.49 + rr(-0.2, 0.2); tree(x, rr(-0.25, 0.35), rr(-8.8, -7.6), rr(0.7, 1.25)); }
  for (const side of [-1, 1]) for (let i = 0; i < 14; i++) tree(side * rr(6.5, 8.5), -0.2, -6 + i * 0.95, rr(0.9, 1.5));
  for (let i = 0; i < 20; i++) tree(-6 + i * 0.63, -0.2, rr(8.6, 10), rr(0.9, 1.5));
  out.add(new THREE.PlaneGeometry(30, 30), '#6E7890', [0, -0.12, 0], [-Math.PI / 2, 0, 0], undefined, 0);
  const outMesh = out.mesh(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false, side: THREE.DoubleSide }));
  root.add(outMesh);

  // ---------- sun shafts ----------
  const shaftTex = canvasTex(128, 256, (g, w, h) => {
    for (let x = 0; x < w; x++) {
      const a = Math.pow(Math.sin(Math.PI * (x + 0.5) / w), 2);
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.25, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(x, 0, 1, h);
    }
  });
  const SHAFT = 0.14;
  const shaftMat = new THREE.MeshBasicMaterial({ map: shaftTex, color: '#FFB060', transparent: true, opacity: SHAFT, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  {
    const pos = [], uv = [];
    for (const [x, z, w] of [[-2.5, -3.0, 0.55], [-1.05, -3.0, 0.22], [-0.45, -3.0, 0.6]]) {
      const top = [x, 3.2, z], bot = [x + 1.55, 0.02, z + 2.4];
      const q = [[top[0] - w / 2, top[1], top[2], 0, 1], [top[0] + w / 2, top[1], top[2], 1, 1], [bot[0] + w, bot[1], bot[2], 1, 0], [bot[0] - w, bot[1], bot[2], 0, 0]];
      for (const i of [0, 3, 2, 0, 2, 1]) { pos.push(q[i][0], q[i][1], q[i][2]); uv.push(q[i][3], q[i][4]); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    root.add(new THREE.Mesh(g, shaftMat));
  }

  // warm window-shaped pool where the sun lands (follows the shafts across the floor and rug)
  {
    const poolTex = canvasTex(256, 256, (g, w) => {
      g.filter = 'blur(5px)'; g.fillStyle = '#FFFFFF';
      for (const [x, ww] of [[34, 74], [122, 28], [164, 56]]) for (const [y, hh] of [[16, 66], [92, 78], [180, 56]]) g.fillRect(x, y, ww, hh);
      g.filter = 'none'; g.globalCompositeOperation = 'destination-in';
      const gr = g.createRadialGradient(w / 2, w / 2, 20, w / 2, w / 2, w / 2);
      gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, w);
    });
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 3.6), new THREE.MeshBasicMaterial({
      map: poolTex, color: '#FF9A45', transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    pool.rotation.set(-Math.PI / 2, 0, 0.57); pool.position.set(-0.25, 0.016, -0.25); pool.renderOrder = 2; root.add(pool);
  }

  // ---------- dust motes ----------
  const N = 300, dust = [], dustPos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) dust.push([rr(-2.8, 2.8), rr(0.1, 2.8), rr(-2.9, 2.2), rr(0, 6.28), rr(0.3, 1)]);
  const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const motes = new THREE.Points(dustGeo, new THREE.PointsMaterial({ map: dotTex, color: '#FFE2B0', size: 0.022, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }));
  motes.frustumCulled = false; root.add(motes);

  // ---------- gate ----------
  const ga = F0 + 0.40; // just ahead of where pip stops (lap 16)
  const radial = [Math.cos(ga), Math.sin(ga)];
  const gp = r => [radial[0] * r, radial[1] * r];
  const gate = new THREE.Group(); root.add(gate);
  const gateB = new Batch(13);
  const INNER = 0.63, OUTER = 1.29;
  for (const r of [INNER, OUTER]) {
    const [x, z] = gp(r);
    gateB.box(0.13, 0.05, 0.13, IRON, x, 0.025, z, [0, -ga, 0]).box(0.075, 0.6, 0.075, TEAL, x, 0.34, z, [0, -ga, 0]).ball(0.052, BRASS, x, 0.66, z);
  }
  for (let i = 0; i < 6; i++) { // striped barrier bar
    const r = INNER + (i + 0.5) * (OUTER - INNER) / 6, [x, z] = gp(r);
    gateB.box((OUTER - INNER) / 6, 0.085, 0.045, i % 2 ? '#FFF1DC' : '#E4572E', x, 0.37, z, [0, -ga, 0], 0.01);
  }
  const [lx, lz] = gp(OUTER);
  gateB.cyl(0.075, 0.09, 0.05, 10, IRON, lx, 0.71, lz).cyl(0.025, 0.08, 0.05, 10, IRON, lx, 0.885, lz);
  const gateMesh = gateB.mesh(lambert({ vertexColors: true })); gateMesh.castShadow = true; gate.add(gateMesh);
  const LAMP = V(lx, 0.8, lz);
  const lampMat = new THREE.MeshBasicMaterial({ color: '#554444', fog: false, toneMapped: false });
  const lamp = new THREE.Mesh(new THREE.IcosahedronGeometry(0.075, 1), lampMat); lamp.position.copy(LAMP); gate.add(lamp);
  const lampHalo = sprite('#FF4040', 0.5, [LAMP.x, LAMP.y, LAMP.z]); gate.add(lampHalo);

  // ---------- lights ----------
  // shaped light: strong warm sun from high left, weak cool fill, hard cool rim from behind right
  const hemi = new THREE.HemisphereLight('#D2C6E4', '#5A3A3C', 0.95); root.add(hemi);
  const key = new THREE.DirectionalLight('#FFB06A', 3.2); key.position.set(-3.6, 4.2, 1.5); root.add(key);
  key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0008; key.shadow.normalBias = 0.012;
  key.shadow.radius = 2.5; key.shadow.intensity = 0.9;
  Object.assign(key.shadow.camera, { left: -3.6, right: 3.6, top: 3.6, bottom: -3.6, near: 0.5, far: 12 });
  const fill = new THREE.DirectionalLight('#E4DEF0', 0.7); fill.position.set(1.5, 2.2, 4); root.add(fill);
  // rim: low, from behind-right, so it catches the silhouette edges of whoever faces the camera side
  const rim = new THREE.DirectionalLight('#8CCBFF', 2.9); rim.position.set(3.5, 1.6, -3); root.add(rim);
  const stoveLight = new THREE.PointLight('#FF7A2A', 3, 4.5, 2); stoveLight.position.set(...at(0.85, 0, 0.45)); root.add(stoveLight);
  const monLight = new THREE.PointLight('#6FF2D4', 0.25, 1.6, 2); monLight.position.set(MON.x + 0.22, MON.y, MON.z - 0.05); root.add(monLight);

  const anchors = {
    rugCenter: V(0, 0, 0), loopRadius: LOOP_R,
    deskTop: V(DX, TOP, DZ), noorSeat: V(SX, 0, SZ), seatHeight: 0.5,
    monitorScreen: MON.clone(), bell: BELL.clone(), stoveMouth: MOUTH.clone(), shelfLog: LOG.clone(),
    gatePos: LAMP.clone(), gateBase: V(...[gp(LOOP_R)[0], 0, gp(LOOP_R)[1]]), chalk: V(0, 0.012, LOOP_R),
  };

  function update(t, s = {}) {
    const glow = clamp01(s.stoveGlow ?? 0.7), burn = clamp01(s.burnPulse);
    const flick = 1 + 0.09 * Math.sin(t * 13.1) + 0.06 * Math.sin(t * 23.7 + 1.3);
    const heat = Math.min(1.6, glow * flick + burn * 0.8);
    fireMat.color.set('#35120C').lerp(new THREE.Color('#FF7A1E'), Math.min(1, heat)).lerp(new THREE.Color('#FFC860'), clamp01(heat - 0.9));
    flames.visible = heat > 0.12;
    flames.scale.set(1, Math.max(0.1, heat) * (1 + 0.18 * Math.sin(t * 17)), 1);
    stoveHalo.material.opacity = 0.42 * Math.min(1.3, heat); stoveHalo.scale.setScalar(0.8 + 0.4 * burn);
    mouthHalo.material.opacity = Math.min(1, 0.06 * glow + 0.55 * burn); mouthHalo.scale.setScalar(0.4 + 0.5 * burn);
    stoveLight.intensity = 0.1 + 2.2 * heat;
    sparks.visible = burn > 0.02;
    for (let i = 0; i < SPARKS; i++) {
      const u = (t * (0.9 + (i % 5) * 0.13) + i * 0.618) % 1, a = i * 2.4;
      sparkPos[i * 3] = MOUTH.x + Math.cos(a) * (0.04 + u * 0.2);
      sparkPos[i * 3 + 1] = MOUTH.y + u * 0.55;
      sparkPos[i * 3 + 2] = MOUTH.z + Math.sin(a) * (0.04 + u * 0.2);
    }
    sparkGeo.attributes.position.needsUpdate = true; sparks.material.opacity = burn;

    const mode = s.monitor?.mode ?? 'log';
    drawMonitor(mode, Math.floor(s.monitor?.step ?? 31));
    led.material.color.set(mode === 'done' ? '#4DFFB0' : mode === 'off' ? '#333333' : '#FFB347');
    monLight.color.set(mode === 'done' ? '#7CFFB8' : '#6FF2D4'); monLight.intensity = mode === 'off' ? 0 : 0.25;

    const show = clamp01(s.gate?.show);
    gate.visible = show > 0.001;
    const k = show - 1, e = 1 + 2.4 * k * k * k + 1.4 * k * k; // back-out rise
    gate.scale.y = Math.max(0.001, e);
    const lm = s.gate?.lamp ?? 'off';
    lampMat.color.set(lm === 'red' ? '#FF3B30' : lm === 'green' ? '#3DF58A' : '#5A4A48');
    lampHalo.material.color.set(lm === 'green' ? '#35E87C' : '#FF3B30');
    lampHalo.material.opacity = lm === 'off' ? 0 : 0.7 + 0.12 * Math.sin(t * 6);

    const sc = clamp01(s.chalkScuff);
    chalk.material.opacity = 1 - 0.84 * sc * sc * (3 - 2 * sc);

    const ring = clamp01(s.bellRing);
    bell.rotation.z = Math.sin(t * 55) * 0.16 * ring;
    bell.scale.setScalar(1 + 0.12 * ring);
    bellHalo.material.opacity = 0.8 * ring; bellHalo.visible = ring > 0.001; bellHalo.scale.setScalar(0.22 + 0.2 * ring);

    const lg = clamp01(s.errorLogGlow);
    logMat.emissiveIntensity = 0.45 * lg * (1 + 0.15 * Math.sin(t * 5));
    logHalo.material.opacity = 0.55 * lg; logHalo.visible = lg > 0.001;

    for (let i = 0; i < N; i++) {
      const [x, y, z, p, v] = dust[i];
      dustPos[i * 3] = x + Math.sin(t * 0.23 * v + p) * 0.18;
      dustPos[i * 3 + 1] = y + Math.sin(t * 0.31 * v + p * 2) * 0.12;
      dustPos[i * 3 + 2] = z + Math.cos(t * 0.19 * v + p) * 0.16;
    }
    dustGeo.attributes.position.needsUpdate = true;
    shaftMat.opacity = SHAFT + 0.015 * Math.sin(t * 0.7);
  }

  // totals for the whole set (worst case: gate and effects visible, no culling)
  function stats() {
    let tris = 0, draws = 0;
    root.traverse(o => {
      if (!(o.isMesh || o.isPoints || o.isSprite)) return;
      draws++;
      if (o.isPoints) return;
      const g = o.geometry, n = g.index ? g.index.count / 3 : g.attributes.position.count / 3;
      tris += n * (o.isInstancedMesh ? o.count : 1);
    });
    return { tris: Math.round(tris), draws, pots: potCount };
  }

  update(0, {});
  return { anchors, update, stats };
}
