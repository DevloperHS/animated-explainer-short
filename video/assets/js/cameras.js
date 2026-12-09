// cameras.js — one framing per shot. Pure function of (t, state, anchors).
// shiftY moves the picture down (px) as a lens shift, leaving room for cards without changing perspective.
import * as THREE from 'three';
import { smooth, hash, SUBCUTS } from './director.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ramp = (t, a, b) => smooth((t - a) / (b - a));

const probe = new THREE.PerspectiveCamera(40, 720 / 1280, 0.05, 60);

// screen px (720x1280) <-> world, for fx that must stay clear of the cards
function lens(c) {
  probe.position.copy(c.pos); probe.up.copy(c.up || UP); probe.lookAt(c.target); if (c.roll) probe.rotateZ(c.roll);
  probe.fov = c.fov; probe.aspect = 720 / 1280; probe.updateProjectionMatrix(); probe.updateMatrixWorld(true);
  return probe;
}
export function toScreen(c, v) {
  const p = v.clone().project(lens(c));
  return [(p.x + 1) * 360, (1 - p.y) * 640 + c.shiftY, c.pos.distanceTo(v)];
}
export function toWorld(c, x, y, dist) {
  const v = V(x / 360 - 1, 1 - (y - c.shiftY) / 640, 0.5).unproject(lens(c));
  return v.sub(c.pos).normalize().multiplyScalar(dist).add(c.pos);
}

export function computeCamera(st, A, dir) {
  const { t, shot, pip, noor } = st;
  const u = clamp((t - shot.start) / (shot.end - shot.start)), eu = u * 0.5 + smooth(u) * 0.5;
  const amt = shot.move.amount;
  // pip-local to world
  const PL = (x, y, z) => V(x, y, z).applyAxisAngle(UP, pip.yaw).add(V(pip.x, 0, pip.z));
  // noor head, stable (not following gesture wobble)
  const H = V(A.noorSeat.x, 1.29 + (1.455 - 1.29) * (1 - noor.seated), A.noorSeat.z + 0.04);
  const at = (base, x, y, z) => base.clone().add(V(x, y, z));
  let pos, tg, fov = 40, shiftY = 0, near = 0.05, up = null, roll = 0, shake = 1;
  // face: [world point, screen y] -> lens shift that puts it there (faces sit between the cards and the captions)
  let face = null;
  const noorFace = y => face = [at(H, 0, -0.01, 0.13), y];
  const pipFace = (y, h = 0.6) => face = [PL(0, h, 0.13), y];
  const P = V(pip.x, 0, pip.z);
  const sub = dir.profile === 'agent-loops' ? (SUBCUTS[shot.id] || []).filter(c => t >= c).length : 0;

  // per-shot hand-fitted framings exist only for the sample film; every other topic uses the camera-name framings below
  switch (dir.profile === 'agent-loops' ? shot.id : '') {
    case 'S01': {      // widen as she points at the monitor
      const w = ramp(t, dir.word('L01', 4) - 0.1, dir.word('L01', 4) + 0.35);
      pos = at(H, 0.5, 0.04, 2.45); tg = at(H, -0.07, -0.05, 0); fov = 30 + 5 * w;
      pos.add(V(0.2, 0.1, 0.35).multiplyScalar(w)); tg.add(V(-0.13, -0.08, 0).multiplyScalar(w));
      noorFace(565); break;
    }
    case 'S02': {      // low 3/4 from the left, stove behind
      tg = V(pip.x * 0.75, 0.5, pip.z * 0.75 - 0.1); pos = tg.clone().add(V(-1.7, 0.95, 2.7)); fov = 46; face = [V(pip.x, 0.45, pip.z), 640]; break;
    }
    case 'S05': case 'S12': {   // low 3/4, tracking one lap
      const az = shot.id === 'S05' ? 0.38 - 0.3 * u : -0.7 + 0.3 * u;
      tg = V(pip.x, 0.42, pip.z); pos = tg.clone().add(V(Math.sin(az) * 2.35, shot.id === 'S05' ? 1.35 : 1.6, Math.cos(az) * 2.35)); fov = 44;
      roll = shot.id === 'S05' ? (u - 0.5) * 7 * Math.PI / 180 : 0; face = [V(pip.x, 0.52, pip.z), shot.id === 'S05' ? 770 : 790]; shake = 0.4; break;
    }
    case 'S23': {
      if (!sub) { tg = V(pip.x, 0.42, pip.z); pos = tg.clone().add(V(1.5, 1.15, 1.9)); fov = 44; face = [V(pip.x, 0.55, pip.z), 660]; }
      else {            // close on pip at the glowing scroll
        const k = smooth((t - SUBCUTS.S23[0]) / 1.2);
        pos = V(0.4, 1.25, 2.95).lerp(V(0.55, 1.18, 2.75), k); tg = V(2.05, 0.63, 0.92); fov = 37; face = [V(2.1, 0.66, 0.92), 640];
      }
      shake = 0.4; break;
    }
    case 'S07': {
      pos = V(0.3, 1.65, 2.6); tg = V(1.45, 0.8, -1.3); fov = 38; face = [A.stoveMouth, 610]; break;
    }
    case 'S08': {
      pos = V(-0.7, 1.3, 2.15); tg = V(1.45, 0.85, -1.35); fov = 37; face = [A.stoveMouth, 595]; break;
    }
    case 'S09': pos = at(H, 0.24, -0.01, 1.4); tg = at(H, 0, -0.02, 0); fov = 26; face = [at(H, 0, 0.02, 0.13), 425]; break;
    case 'S10': {      // medium two-shot: she stands and counts, pip pulls up
      tg = V(-1.15, 0.9, -1.55); pos = tg.clone().add(V(1.15, 0.8, 4.0)); fov = 40; noorFace(550); break;
    }
    case 'S03': {      // locked off: only a slow eased push
      const k = smooth(u), home = V(0.81, 0, 0.5), L = (x, y, z) => V(x, y, z).applyAxisAngle(UP, 0.12).add(home);
      pos = L(0.4, 0.74, 2.45).lerp(L(0.33, 0.72, 2.2), k); tg = L(0, 0.55, 0); fov = 34; near = 1.2; face = [L(0, 0.6, 0.13), 600]; shake = 0; break;
    }
    case 'S13': {      // the mark in the foreground, pip pulling up beyond it
      pos = V(0.1, 1.8, 4.25).lerp(V(0.15, 1.7, 3.95), smooth(u)); tg = V(0.24, 0.25, 0.8); fov = 42; face = [V(0, 0.01, 0.95), 815]; shake = 0.3; break;
    }
    case 'S11': pos = PL(0.2, 0.66, 2.45); tg = PL(0, 0.58, 0); fov = 34; pipFace(600); shake = 0.7; break;
    case 'S14': pos = PL(-0.2, 0.55, 2.35); tg = PL(0.03, 0.6, 0); fov = 34; pipFace(610); shake = 0.7; break;
    case 'S22': pos = PL(-0.3, 0.92, 2.2); tg = PL(0, 0.47, 0); fov = 34; pipFace(590); shake = 0.7; break;
    case 'S15': pos = at(H, 0.45, 0, 2.4); tg = at(H, 0.04, -0.05, 0); fov = 30; noorFace(575); break;
    case 'S20': pos = at(H, 0.3, 0.2, 2.9); tg = at(H, 0.05, -0.25, 0); fov = 33; noorFace(530); break;
    case 'S16': {      // side-on: robot left, barrier right, daylight between them
      const k = ramp(t, dir.events.gate.green + 0.2, shot.end);
      const mid = V(0.47, 0.45, -0.63).lerp(V(pip.x + 0.2, 0.45, pip.z), k);
      pos = mid.clone().add(V(-2.3, 1.45, 1.9)); tg = mid; fov = 49; face = [mid, 700]; break;
    }
    case 'S17': {
      if (sub === 0) { pos = PL(-1.35, 0.95, 1.9); tg = PL(0, 0.45, 0); fov = 36; pipFace(600); }
      else if (sub === 1) { pos = PL(0.95, 0.4, 1.8); tg = PL(0, 0.38, 0.1); fov = 33; pipFace(590); }
      else { const k = ramp(t, SUBCUTS.S17[1], shot.end); pos = PL(0.6, 0.85, 2.35).lerp(PL(0.3, 0.7, 2.0), k); tg = PL(0, 0.42, 0); fov = 34; pipFace(590); }
      shake = 0.4; break;
    }
    case 'S18': {      // the stopped pose
      pos = PL(-0.15, 0.42, 2.8); tg = PL(0, 0.45, 0); fov = 35; pipFace(600); shake = 0.3; break;
    }
    case 'S19': {      // side-on two-shot: the report goes from his hand to hers
      pos = V(1.75, 1.42, -0.2).lerp(V(1.55, 1.38, -0.28), smooth(u)); tg = V(-1.5, 0.9, -1.32); fov = 49; face = [V(pip.x, 0.6, pip.z), 820]; shake = 0.4; break;
    }
    case 'S24': {      // low push-in: pip rolls out of the circle, dead centre, noor beyond
      const k = smooth(u);
      pos = V(0.28, 0.76, 4.4).lerp(V(0.14, 0.84, 4.0), k); tg = V(-0.8, 0.74, -0.4); fov = 37; face = [V(-1.7, 1.46, -1.9), 530]; shake = 0.4; break;
    }
    case 'S21': {      // first the handover, then over pip's shoulder
      if (!sub) { pos = V(1.65, 1.45, -0.2); tg = V(-1.5, 0.9, -1.32); fov = 49; face = [V(pip.x, 0.6, pip.z), 830]; }
      else { pos = PL(0.46, 1.14, -0.18); tg = PL(0.045, 0.41, 0.33); fov = 38; shiftY = 140; }
      shake = 0.4; break;
    }
    default: switch (shot.cam) {
      case 'OTS_PIP': {
        const d = H.clone().sub(P).setY(0).normalize(), side = V(-d.z, 0, d.x);
        pos = P.clone().addScaledVector(d, -3.25).addScaledVector(side, -0.12).setY(1.2);
        tg = P.clone().lerp(H, 0.36).setY(0.74); fov = 37; noorFace(480);
        break;
      }
      case 'DOLLY': {
        const a = Math.atan2(pip.z, pip.x) + 0.55, r = 2.05;
        pos = V(Math.cos(a) * r, 1.3, Math.sin(a) * r); tg = V(pip.x, 0.4, pip.z); fov = 44; shake = 0.8;
        face = [V(pip.x, 0.55, pip.z), 620];
        break;
      }
      case 'NOTES': pos = PL(0.46, 1.14, -0.18); tg = PL(0.045, 0.41, 0.33); fov = 38; shiftY = 140; shake = 0.5; break;
      case 'NOOR_CU': pos = at(H, 0.45, 0, 2.4); tg = at(H, 0.04, -0.05, 0); fov = 30; noorFace(575); break;
      case 'NOOR_ECU': pos = at(H, 0.24, -0.01, 1.4); tg = at(H, 0, -0.02, 0); fov = 26; face = [at(H, 0, 0.02, 0.13), 425]; break;
      case 'PIP_CU': {   // camera always on the room side of pip (even while it drives away), never looking into a wall
        const cy = Math.atan2(0.9 - pip.x, 4.3 - pip.z), PC = (x, y, z) => V(x, y, z).applyAxisAngle(UP, cy).add(V(pip.x, 0, pip.z));
        pos = PC(0.2, 0.66, 2.45); tg = PC(0, 0.58, 0); fov = 34; face = [PC(0, 0.6, 0.13), 600]; shake = 0.7; break;
      }
      case 'OTS_NOOR': {   // side-on two-shot, Noor and Pip both in frame (same framing the sample film uses for the hand-over)
        pos = V(1.75, 1.42, -0.2).lerp(V(1.55, 1.38, -0.28), smooth(u)); tg = V(-1.5, 0.9, -1.32); fov = 49; face = [V(pip.x, 0.6, pip.z), 820]; shake = 0.4; break;
      }
      case 'WIDE': pos = V(0.9, 1.55, 4.3); tg = V(-0.3, 0.75, -1.0); fov = 50; break;
      case 'LOW': {      // low 3/4 tracking pip
        const az = 0.38 - 0.3 * u;
        tg = V(pip.x, 0.42, pip.z); pos = tg.clone().add(V(Math.sin(az) * 2.35, 1.35, Math.cos(az) * 2.35)); fov = 44;
        face = [V(pip.x, 0.52, pip.z), 770]; shake = 0.4; break;
      }
      case 'TWO_SHOT': pos = V(1.85, 1.48, -0.3); tg = V(-1.5, 0.92, -1.38); fov = 41; shiftY = 20; break;
      default: pos = V(0.3, 1.85, 5.1); tg = V(0, 0.75, -1); fov = 60;
    }
  }

  if (shot.move.type === 'push' && shot.id !== 'S21') pos.lerp(tg, amt * eu * 0.7);
  if (shot.move.type === 'drift') {
    const right = tg.clone().sub(pos).cross(up || UP).normalize();
    const off = right.multiplyScalar((eu - 0.5) * amt * pos.distanceTo(tg));
    pos.add(off); tg.addScaledVector(off, 0.4);
  }
  if (face) {
    probe.position.copy(pos); probe.up.copy(up || UP); probe.lookAt(tg);
    probe.fov = fov; probe.aspect = 720 / 1280; probe.updateProjectionMatrix(); probe.updateMatrixWorld(true);
    shiftY = face[1] - (1 - face[0].clone().project(probe).y) * 640;
  }
  // seeded handheld
  const d = pos.distanceTo(tg), ph = k => hash(shot.index * 13 + k) * 6.283;
  const n = k => Math.sin(t * 1.7 + ph(k)) * 0.65 + Math.sin(t * 3.9 + ph(k + 20)) * 0.35;
  const amp = 0.0022 * d * shake;
  pos.add(V(n(1) * amp, n(2) * amp, n(3) * amp * 0.5)); tg.add(V(n(4) * amp, n(5) * amp, 0));
  return (st.view = { pos, target: tg, fov, near, shiftY, up, roll });
}

export function applyCamera(cam, c, w, h) {
  cam.position.copy(c.pos);
  cam.up.copy(c.up || UP);
  cam.lookAt(c.target);
  if (c.roll) cam.rotateZ(c.roll);
  cam.fov = c.fov; cam.near = c.near; cam.aspect = w / h;
  if (c.shiftY) cam.setViewOffset(w, h, 0, -c.shiftY, w, h); else cam.clearViewOffset();
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
}
