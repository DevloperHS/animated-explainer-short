// director_generic.js — FILM data -> actor state at time t, for any topic. Pure: no clocks, no randomness.
// Unlike director.js (hand-fitted to the "agent-loops" sample film: coins, tickets, gate, hand-offs), this one
// follows only what topic.json says: acting cues, pip's path, the spoken words and the shot list.
import { smooth, hash } from './director.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, k) => a + (b - a) * k;
const ramp = (t, a, b) => smooth((t - a) / (b - a));

export function createGenericDirector(FILM) {
  const { edl, timing } = FILM, ev = edl.events, shots = edl.shots;
  const S = id => shots.find(s => s.id === id);
  const line = id => timing.lines.find(l => l.id === id);
  const word = (id, i) => line(id).words[i].start;
  const shotAt = t => { let k = 0; while (k + 1 < shots.length && t >= shots[k + 1].start - 1e-6) k++; return { ...shots[k], cam: shots[k].cam === 'TOPDOWN' ? 'LOW' : shots[k].cam, index: k }; };

  /* ---------- acting: per-key tracks, last cue wins ---------- */
  const acting = edl.acting.map(e => ({ ...e })).sort((a, b) => a.t - b.t);
  const tracks = {};
  for (const e of acting) for (const key of ['expr', 'gesture', 'look', 'seated', 'holding']) {
    if (!(key in e)) continue;
    const list = (tracks[e.who + '.' + key] ||= []);
    if (!list.length || list[list.length - 1].v !== e[key]) list.push({ t: e.t, v: e[key] });
  }
  function at(who, key, t, dur, def) {
    const l = tracks[who + '.' + key];
    if (!l) return { a: def, b: def, k: 1, since: 99, t0: 0 };
    let i = 0; while (i + 1 < l.length && t >= l[i + 1].t) i++;
    const cur = l[i], prev = i ? l[i - 1] : cur;
    return { a: prev.v, b: cur.v, k: i ? clamp((t - cur.t) / dur) : 1, since: i ? t - cur.t : 99, t0: cur.t };
  }

  /* ---------- pip's baked path ---------- */
  const F = edl.pipTrack.frames, fps = edl.pipTrack.fps;
  const dist = new Float64Array(F.length);
  for (let i = 1; i < F.length; i++) dist[i] = dist[i - 1] + (F[i][3] + F[i - 1][3]) / (2 * fps);
  function track(t) {
    const f = clamp(t * fps, 0, F.length - 1), i = Math.floor(f), j = Math.min(F.length - 1, i + 1), k = f - i;
    const a = F[i], b = F[j];
    return { x: lerp(a[0], b[0], k), z: lerp(a[1], b[1], k), yaw: lerp(a[2], b[2], k), speed: lerp(a[3], b[3], k),
      lap: lerp(a[4], b[4], k), mode: a[5], dist: lerp(dist[i], dist[j], k) };
  }
  const pipBase = t => { const p = track(t); p.near = 0; return p; };

  /* ---------- speech & blinks ---------- */
  function speech(who, t) {
    for (const l of timing.lines) {
      if (l.speaker !== who || t < l.start - 0.05 || t > l.end + 0.1) continue;
      let v = null; for (const m of l.visemes) { if (m.t > t) break; v = m.shape; }
      const talk = ramp(t, l.start - 0.05, l.start + 0.1) * (1 - ramp(t, l.end - 0.1, l.end + 0.1));
      return { viseme: t > l.end ? null : v, talk };
    }
    return { viseme: null, talk: 0 };
  }
  function blink(t, seed) {
    const P = 3.1, n = Math.floor(t / P);
    let b = 0;
    for (const i of [n - 1, n]) {
      const t0 = i * P + 0.4 + hash(i * 7 + seed) * 2.2;
      b = Math.max(b, 1 - Math.abs(t - t0 - 0.08) / 0.08);
    }
    return clamp(b);
  }
  const pulse = (since, amp) => since >= 0 && since < 0.8 ? amp * Math.exp(-since * 7) * Math.sin(since * 20) : 0;

  /* ---------- body accents on the emphasised words ---------- */
  const stresses = { noor: [], pip: [] };
  for (const l of timing.lines) for (const w of l.words) if (w.emph) stresses[l.speaker].push(w.start);
  function stress(who, t) {
    let beat = 0, hold = 0, sq = 0, sidew = 0;
    stresses[who].forEach((w, i) => {
      const u = t - w;
      if (u < -0.16 || u > 1) return;
      const dip = u < 0 ? Math.sin(Math.PI * (u + 0.16) / 0.16) : 0;
      const hit = u >= 0 ? ramp(u, 0, 0.1) * Math.exp(-Math.max(0, u - 0.1) * 5) : 0;
      const h = ramp(u, -0.04, 0.14) * (1 - ramp(u, 0.45, 0.85));
      beat += hit - 0.4 * dip;
      sq += 0.7 * dip - (u >= 0 ? ramp(u, 0, 0.05) * Math.exp(-u * 6) * Math.cos(u * 17) : 0);
      hold = Math.max(hold, h);
      sidew += (i % 2 ? -1 : 1) * h;
    });
    return { beat: clamp(beat, -0.5, 1), hold, side: clamp(sidew * 2, -1, 1), sq: clamp(sq, -1, 1) };
  }

  function state(t) {
    const shot = shotAt(t);
    const pip = pipBase(t);
    // a stationary pip turns to face the camera for its close-up (the cut hides the turn)
    if (shot.cam === 'PIP_CU' && pip.mode === 0) pip.yaw = Math.atan2(0.9 - pip.x, 4.3 - pip.z);
    pip.pos = [pip.x, 0, pip.z];

    const nExpr = at('noor', 'expr', t, 0.25, 'neutral'), nG = at('noor', 'gesture', t, 0.28, 'idle');
    const nSeat = at('noor', 'seated', t, 0.6, 1);
    const noor = {
      expr: nExpr, gesture: nG, look: at('noor', 'look', t, 0.3, 'other'),
      seated: lerp(nSeat.a, nSeat.b, smooth(nSeat.k)), holding: at('noor', 'holding', t, 0.01, 'none').b,
      squash: pulse(nExpr.since, 0.025), blink: blink(t, 3), ...speech('noor', t),
    };
    const pExpr = at('pip', 'expr', t, 0.2, 'happy'), pG = at('pip', 'gesture', t, 0.25, 'idle');
    Object.assign(pip, {
      expr: pExpr, gesture: pG, look: at('pip', 'look', t, 0.3, 'other'),
      holding: at('pip', 'holding', t, 0.01, 'none').b, squash: pulse(pExpr.since, 0.08), blink: blink(t, 11), ...speech('pip', t),
      gt: t,
    });
    if (pExpr.b === 'sheepish' && 'CDH'.includes(pip.viseme || '-')) pip.viseme = 'B';   // a sheepish mouth stays small
    const v0 = track(t - 0.16).speed, yr = (track(t).yaw - track(t - 0.1).yaw) / 0.1;
    pip.antennaSwing = clamp((track(t).speed - v0) * 0.35 + yr * 0.06, -0.6, 0.6) + pulse(pExpr.since, 0.5);
    pip.antennaGlow = pExpr.b === 'idea' ? 1 : 0.25;
    pip.jar = 1; pip.tickets = 25;

    const ns = stress('noor', t), ps = stress('pip', t);
    noor.gesture = { ...noor.gesture, beat: ns.beat, hold: ns.hold, side: ns.side, glance: null, free: false, lean: 0, roll: 0 };
    noor.squash += 0.012 * ns.sq;
    pip.gesture = { ...pip.gesture, beat: ps.beat, hold: ps.hold, side: ps.side, glance: null, lean: 0, pitch: 0, hop: 0 };
    pip.squash += 0.085 * ps.sq;
    pip.antennaSwing += 0.35 * ps.side * ps.beat;

    const set = {
      stoveGlow: 0.62, burnPulse: 0,
      monitor: { mode: t >= ev.monitorDone ? 'done' : 'log', step: 1 + Math.floor(t * 0.6) },
      gate: { show: 0, lamp: 'red' }, chalkScuff: 0,
      bellRing: t >= ev.bell ? clamp(Math.exp(-(t - ev.bell) * 2.2)) : 0, errorLogGlow: 0,
    };
    return { t, shot, noor, pip, set };
  }

  return { profile: edl.profile, shotAt, state, pipBase, coins: [], line, word, S, events: ev, FLIGHT: 0.45 };
}
