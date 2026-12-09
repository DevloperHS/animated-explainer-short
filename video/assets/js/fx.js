// fx.js — flying coins, torn tickets, the "done" sign and the high-five burst. Pure function of t.
import * as THREE from 'three';
import { smooth, hash, CARD_FEEDS, HANDOFF } from './director.js';
import { CAST } from './characters.js';
import { toScreen, toWorld } from './cameras.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const UP = V(0, 1, 0);
const backOut = k => { k = clamp(k) - 1; return 1 + 2.7 * k * k * k + 1.7 * k * k; };

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createFx(scene, A, dir) {
  const o = new THREE.Object3D();
  const inst = (geo, mat, n) => {
    const m = new THREE.InstancedMesh(geo, mat, n);
    m.frustumCulled = false; m.count = 0; scene.add(m); return m;
  };
  // coins (each with two fading-size ghosts as a trail)
  const coinMat = new THREE.MeshLambertMaterial({ color: '#F5C542', emissive: '#9A6A00', flatShading: true });
  const coins = inst(new THREE.CylinderGeometry(0.05, 0.05, 0.016, 9), coinMat, 96);
  const glintTex = canvasTex(64, 64, g => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,250,220,1)'); r.addColorStop(0.35, 'rgba(255,200,80,.45)'); r.addColorStop(1, 'rgba(255,180,40,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  });
  const sprite = (map, additive = true) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: false, fog: false }));
    s.visible = false; scene.add(s); return s;
  };
  const glints = Array.from({ length: 16 }, () => sprite(glintTex));

  // torn tickets
  const tickets = inst(new THREE.BoxGeometry(0.062, 0.036, 0.003), new THREE.MeshBasicMaterial({ color: '#FFE7A6' }), 25);
  const stripes = inst(new THREE.BoxGeometry(0.044, 0.005, 0.005), new THREE.MeshBasicMaterial({ color: '#B53F1F' }), 25);

  // "done" sign above the monitor (the screen itself faces noor)
  const done = sprite(canvasTex(384, 224, g => {
    const rr = (x, y, w, h, r, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
    rr(10, 22, 364, 160, 38, 'rgba(43,26,18,.45)'); rr(10, 8, 364, 160, 38, '#2B1A12'); rr(18, 16, 348, 144, 31, '#2F8F6B');
    g.fillStyle = '#2F8F6B'; g.beginPath(); g.moveTo(165, 158); g.lineTo(192, 212); g.lineTo(219, 158); g.fill();
    g.strokeStyle = '#FFF6E6'; g.lineWidth = 20; g.lineCap = g.lineJoin = 'round';
    g.beginPath(); g.moveTo(48, 90); g.lineTo(78, 118); g.lineTo(128, 62); g.stroke();
    g.fillStyle = '#FFF6E6'; g.font = 'bold 70px "DejaVu Sans Mono", monospace'; g.textBaseline = 'middle'; g.fillText('done', 164, 92);
  }), false);

  const star = sprite(canvasTex(256, 256, g => {
    g.translate(128, 128); g.fillStyle = '#FFF1B8';
    for (let i = 0; i < 10; i++) {
      g.rotate(Math.PI / 5);
      g.beginPath(); g.moveTo(-7, 46); g.lineTo(0, i % 2 ? 100 : 124); g.lineTo(7, 46); g.fill();
    }
  }));

  // message cards: the history that gets re-sent. Older ones are beige, the newest is amber
  const cardTex = (i, fresh) => canvasTex(256, 148, g => {
    const rr = (x, y, w, h, r, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
    rr(0, 0, 256, 148, 22, '#2B1A12'); rr(7, 7, 242, 134, 17, fresh ? '#FFC845' : '#F3E3C3');
    rr(20, 18, 46, 40, 10, fresh ? '#E4572E' : '#2F5D50');
    g.fillStyle = '#FFF6E6'; g.font = 'bold 32px "DejaVu Sans Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i), 43, 39);
    rr(80, 28, 150, 18, 9, '#7A5A40'); rr(22, 76, 212, 16, 8, '#A9876A'); rr(22, 108, 150, 16, 8, '#A9876A');
  });
  const oldTex = [1, 2, 3, 4, 5].map(i => cardTex(i, false)), newTex = [1, 2, 3, 4, 5].map(i => cardTex(i, true));
  const cards = Array.from({ length: 5 }, (_, i) => { const s = sprite(oldTex[i], false); s.renderOrder = 10 + i; return s; });
  // n cards cascading upward from base, newest in front at the bottom
  const showStack = (n, base, size) => cards.forEach((s, i) => {
    s.visible = i < n; if (!s.visible) return;
    s.material.map = i === n - 1 ? newTex[i] : oldTex[i];
    s.position.copy(base).add(V(0, (n - 1 - i) * 0.083 * size, 0));
    s.scale.set(0.34 * size, 0.197 * size, 1);
  });
  // lowest the newest card may sit on screen so the whole stack stays under the overlay card (y 470)
  const CLEAR = 492;
  const below = (view, base, n, size) => {
    const [x, y, d] = toScreen(view, base);
    const top = toScreen(view, base.clone().add(V(0, ((n - 1) * 0.083 + 0.1) * size, 0)))[1];
    return top >= CLEAR ? base : toWorld(view, x, y + CLEAR - top, d);
  };

  // props in transit
  const q = new THREE.Quaternion(), qa = new THREE.Quaternion();
  const putWorld = (bone, pos, quat) => {
    bone.parent.updateWorldMatrix(true, false);
    bone.position.copy(bone.parent.worldToLocal(pos.clone()));
    bone.quaternion.copy(bone.parent.getWorldQuaternion(q).invert().multiply(quat));
  };
  const carry = (from, to, kind, k) => {      // the receiver's prop travels from the giver's hand into its own
    const a = from.props[kind], b = to.props[kind];
    from.props.socket.updateWorldMatrix(true, false); b.updateWorldMatrix(true, false);
    const p0 = from.props.socket.getWorldPosition(V()), q0 = from.props.socket.getWorldQuaternion(new THREE.Quaternion());
    const p1 = b.getWorldPosition(V()), q1 = b.getWorldQuaternion(new THREE.Quaternion());
    putWorld(b, p0.lerp(p1, k), q0.slerp(q1, k));
  };
  const DESK_CLIP = V(-1.52, 0.8, -1.6);
  function props(t) {
    const { noor, pip } = CAST;
    if (t >= HANDOFF.report - 1e-6 && t < HANDOFF.report + 0.32) carry(pip, noor, 'report', smooth((t - HANDOFF.report) / 0.32));
    const l13 = dir.line('L13').start;
    if (t >= l13 - 0.05 && t < HANDOFF.clipGrab) {            // waiting on the desk, then picked up
      const b = noor.props.clip, k = smooth((t - HANDOFF.clipGrab + 0.1) / 0.1);
      b.updateWorldMatrix(true, false);
      const p1 = b.getWorldPosition(V()), q1 = b.getWorldQuaternion(new THREE.Quaternion());
      qa.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0.3, 'YXZ'));
      putWorld(b, DESK_CLIP.clone().lerp(p1, k), qa.clone().slerp(q1, k));
    }
    if (t >= HANDOFF.clip - 1e-6 && t < HANDOFF.clip + 0.32) carry(noor, pip, 'clip', smooth((t - HANDOFF.clip) / 0.32));
    // the report comes out of the chest printer
    const s19 = dir.S('S19').start;
    if (t >= s19 && t < s19 + 0.42) {
      const k = smooth((t - s19 - 0.04) / 0.34), b = pip.props.report;
      const chest = pip.sockets.chest; chest.updateWorldMatrix(true, false); b.updateWorldMatrix(true, false);
      const p1 = b.getWorldPosition(V()), q1 = b.getWorldQuaternion(new THREE.Quaternion());
      putWorld(b, chest.getWorldPosition(V()).lerp(p1, k), q1);
      b.scale.multiplyScalar(0.15 + 0.85 * k);
    }
  }

  // arrows on the floor: the straight way out of the loop
  const arrowShape = new THREE.Shape([[-0.075, -0.05], [0, 0.07], [0.075, -0.05], [0, -0.005]].map(p => new THREE.Vector2(...p)));
  const arrowGeo = new THREE.ShapeGeometry(arrowShape).rotateX(Math.PI / 2);     // tip toward +z
  const arrows = inst(arrowGeo, new THREE.MeshBasicMaterial({ color: '#FFF6C8', side: THREE.DoubleSide, toneMapped: false }), 24);

  // step budget gauge on pip's chest
  const gc = document.createElement('canvas'); gc.width = 320; gc.height = 200;
  const gTex = new THREE.CanvasTexture(gc); gTex.colorSpace = THREE.SRGBColorSpace;
  const gauge = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.156), new THREE.MeshBasicMaterial({ map: gTex, transparent: true, toneMapped: false }));
  gauge.visible = false; scene.add(gauge);
  let gaugeN = -1;
  const drawGauge = n => {
    if (n === gaugeN) return; gaugeN = n;
    const g = gc.getContext('2d'), out = n === 0, c = out ? '#FF5A5A' : n <= 8 ? '#FFB347' : '#6FF2D4';
    g.clearRect(0, 0, 320, 200);
    g.fillStyle = '#2B1A12'; g.beginPath(); g.roundRect(0, 0, 320, 200, 28); g.fill();
    g.fillStyle = out ? '#7A1F1F' : '#13202B'; g.beginPath(); g.roundRect(10, 10, 300, 180, 20); g.fill();
    g.fillStyle = out ? '#FFF6E6' : c; g.font = 'bold 118px "DejaVu Sans Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(n), 160, 80);
    for (let i = 0; i < 25; i++) { g.fillStyle = i < n ? c : '#5A4A52'; g.fillRect(23 + i * 11, 148, 8, 28); }
    gTex.needsUpdate = true;
  };

  const jarAt = t => {
    const p = dir.pipBase(t);
    return V(-0.125, 0.55, -0.25).applyAxisAngle(UP, p.yaw).add(V(p.x, 0, p.z));
  };
  const bez = (a, b, c, u) => a.clone().multiplyScalar((1 - u) * (1 - u)).addScaledVector(b, 2 * u * (1 - u)).addScaledVector(c, u * u);

  function update(st) {
    const t = st.t;
    let n = 0, g = 0;
    const stoveShot = st.shot.id === 'S07' || st.shot.id === 'S08';
    for (const c of dir.coins) {
      if (stoveShot || t < c.t || t > c.land + 0.02) continue;     // at the stove the cards tell it
      const from = jarAt(c.t), to = A.stoveMouth.clone().add(V(0, -0.02, 0));
      const ctl = from.clone().lerp(to, 0.7);
      ctl.y = 2.05 + hash(c.seed) * 0.35; ctl.x += (hash(c.seed + 1) - 0.5) * 0.35; ctl.z += (hash(c.seed + 2) - 0.5) * 0.35;
      const u = clamp((t - c.t) / (c.land - c.t));
      for (let k = 0; k < 3 && n < 96; k++) {
        const v = u - k * 0.035; if (v < 0) break;
        const w = 1 - Math.pow(1 - v, 1.5);       // slows near the funnel so it can be seen
        o.position.copy(bez(from, ctl, to, w));
        o.rotation.set(t * 11 + c.seed, c.seed * 2.1, t * 7);
        o.scale.setScalar(k ? 0.62 - 0.17 * k : 1.15);
        o.updateMatrix(); coins.setMatrixAt(n++, o.matrix);
        if (!k && g < glints.length) {
          const s = glints[g++]; s.visible = true; s.position.copy(o.position); s.scale.setScalar(0.19); s.material.opacity = 0.75;
        }
      }
    }
    coins.count = n; coins.instanceMatrix.needsUpdate = true;
    for (; g < glints.length; g++) glints[g].visible = false;

    let m = 0;
    const p = st.pip, id = st.shot.id;
    const local = (x, y, z) => V(x, y, z).applyAxisAngle(UP, p.yaw).add(V(p.x, 0, p.z));

    // history stack
    let stackN = 0;
    if (stoveShot) {
      const feed = CARD_FEEDS.find(([land]) => t < land + 0.03);
      const since = feed && CARD_FEEDS[feed[1] - 2];
      if (feed && (!since || t > since[0] + 0.1) && !(id === 'S07' && feed[1] > 3)) {
        const [land, n] = feed, k = clamp((t - (land - 0.24)) / 0.24);
        const to = A.stoveMouth.clone().add(V(0, 0.02, 0));
        const born = since ? since[0] + 0.1 : st.shot.start - 0.2;
        const size = 0.65 + 0.5 * backOut((t - born) / 0.16);
        const from = below(st.view, V(p.x + 0.12, 0.92, p.z + 0.1), n, size);
        const pos = bez(from, from.clone().lerp(to, 0.5).add(V(0, 0.08, 0)), to, k * k * (2 - k));
        showStack(n, pos, size * (1 - 0.6 * smooth((k - 0.6) / 0.4)));
        stackN = n;
      }
    } else if (id === 'S05' || id === 'S12') {     // carried on its back, one card per lap
      stackN = id === 'S05' ? (t >= dir.events.bursts[0].t ? 2 : 1) : t < dir.events.bursts[4].t ? 4 : 5;
      // beside the head, never over it
      const [hx, , d] = toScreen(st.view, V(p.x, 0.6, p.z)), [, sy] = toScreen(st.view, local(-0.12, 0.92, -0.22));
      showStack(stackN, below(st.view, toWorld(st.view, hx - 185, sy, d), stackN, 0.8), 0.8);
    }
    if (!stackN) cards.forEach(s => { s.visible = false; });

    // floor arrows
    let na = 0;
    const arrow = (x, z, yaw, s) => { o.position.set(x, 0.03, z); o.rotation.set(0, yaw, 0); o.scale.setScalar(s); o.updateMatrix(); arrows.setMatrixAt(na++, o.matrix); };
    if (id === 'S23') {
      const ax = -1.35, az = -0.95, dx = 3.55, dz = 1.8, len = Math.hypot(dx, dz);
      for (let i = 0; i < 12; i++) {
        const d = ((i * 0.3 + t * 0.6) % 3.6) / len;
        if (d * len > Math.hypot(p.x - ax, p.z - az) + 0.35 && d < 0.93) arrow(ax + dx * d, az + dz * d, Math.atan2(dx, dz), 1.5);
      }
    }
    arrows.count = na; arrows.instanceMatrix.needsUpdate = true;

    gauge.visible = id === 'S17' || id === 'S18';
    if (gauge.visible) {
      drawGauge(p.tickets);
      gauge.position.copy(local(0, 0.185, 0.25)); gauge.rotation.set(0, p.yaw, 0);
      gauge.scale.setScalar(p.tickets === 0 ? 1.08 + 0.1 * Math.exp(-Math.max(0, t - dir.events.tickets.at(-1).t) * 6) : 1);
    }
    dir.events.tickets.forEach((k, i) => {
      const age = t - k.t;
      if (age < 0 || age > 0.7 || st.shot.id !== 'S17') return;
      const side = hash(i) < 0.5 ? -1 : 1;
      const lp = V(side * (0.05 + age * (0.4 + 0.35 * hash(i + 3))), 0.27 + age * (0.65 * hash(i + 5)) - 1.1 * age * age, 0.21 + age * (0.04 + 0.1 * hash(i + 7)));
      o.position.copy(lp.applyAxisAngle(UP, p.yaw).add(V(p.x, 0, p.z)));
      o.rotation.set(age * 5 * (hash(i + 9) - 0.5), p.yaw + age * 4 * side, side * age * 6);
      o.scale.setScalar(1); o.updateMatrix(); tickets.setMatrixAt(m, o.matrix); stripes.setMatrixAt(m, o.matrix); m++;
    });
    tickets.count = stripes.count = m; tickets.instanceMatrix.needsUpdate = stripes.instanceMatrix.needsUpdate = true;

    const dk = (t - dir.events.monitorDone) / 0.3;
    done.visible = dk > 0 && st.shot.id !== 'S25';     // in the two-shot the screen itself shows it
    if (dk > 0) {
      const s = backOut(dk);
      done.scale.set(0.74 * s, 0.432 * s, 1);
      done.position.set(A.monitorScreen.x + 1.62, 1.42 + 0.02 * Math.sin(t * 3), A.monitorScreen.z + 0.05);
    }

    props(t);

    const hit = t - (dir.word('L16', 5) + 0.2);
    star.visible = hit >= 0 && hit < 0.45;
    if (star.visible) {
      star.position.set(-1.5, 0.99, -1.4);
      star.scale.setScalar(0.18 + 0.45 * smooth(hit / 0.3));
      star.material.opacity = 1 - smooth((hit - 0.15) / 0.3); star.material.rotation = hit * 1.5;
    }
  }
  return { update };
}
