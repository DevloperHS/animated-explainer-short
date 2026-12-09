// director.js — turns FILM data into the state of every actor at time t. Pure: no clocks, no randomness.
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = k => { k = clamp(k); return k * k * (3 - 2 * k); };
const lerp = (a, b, k) => a + (b - a) * k;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const ramp = (t, a, b) => smooth((t - a) / (b - a));
export const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

export const DESK = [-1.35, -0.95];
const FLIGHT = 0.45;
// coin throws added for the picture only (no entry in events.coins): [time, count]
export const VISUAL_THROWS = [[13.02, 3], [13.77, 4], [15.12, 3], [15.5, 4]];
// history stacks fed to the stove, one per step: [landing time, cards]
export const CARD_FEEDS = [[12.74, 1], [13.5, 2], [14.32, 3], [15.24, 4], [15.84, 5]];
// shots whose picture is split into several angles: seconds at which the angle changes
export const SUBCUTS = { S17: [35.9, 36.8], S21: [44.85], S23: [48.94] };
// props change hands at these times (fx carries them across); the clipboard lies on the desk until grabbed
export const HANDOFF = { report: 40.6, clipGrab: 43.06, clip: 44.45 };

export function createDirector(FILM) {
  const { edl, timing } = FILM, ev = edl.events, shots = edl.shots;
  const S = id => shots.find(s => s.id === id);
  const line = id => timing.lines.find(l => l.id === id);
  const word = (id, i) => line(id).words[i].start;

  const shotAt = t => { let k = 0; while (k + 1 < shots.length && t >= shots[k + 1].start - 1e-6) k++; return { ...shots[k], cam: shots[k].cam === 'TOPDOWN' ? 'LOW' : shots[k].cam, index: k }; };   // top-downs are shot low now

  /* ---------- acting, with the picture fixes applied ---------- */
  const acting = edl.acting.map(e => ({ ...e }));
  const find = (who, t, key) => acting.find(e => e.who === who && Math.abs(e.t - t) < 0.002 && key in e);
  const add = (who, t, o) => acting.push({ who, t, ...o });
  // dizzy needs to be readable inside S04: start on "ninth"
  const l3e = line('L03').end, d0 = word('L03', 2) + 0.04;
  for (const t of [l3e, l3e + 0.8]) { const e = find('pip', t, 'expr'); if (e) delete e.expr; }
  add('pip', d0, { expr: 'dizzy' }); add('pip', d0 + 0.6, { expr: 'sheepish' });
  // eager wave to camera
  const w = find('pip', line('L02').start, 'gesture'); if (w) { w.gesture = 'wave'; w.look = 'camera'; }
  add('pip', line('L03').start, { look: 'other' });
  // props are reached for and handed over, never switched on
  for (const e of acting) {
    if (e.holding === 'clipboard' || (e.holding === 'report' && e.who === 'noor') || (e.who === 'noor' && Math.abs(e.t - word('L13', 6)) < 0.002)) { delete e.holding; delete e.gesture; }
    if (e.who === 'pip' && Math.abs(e.t - word('L12', 3)) < 0.002) { delete e.holding; delete e.gesture; }
    if (e.holding === 'none' && e.t > S('S19').start && e.t < S('S22').start) delete e.holding;
  }
  const notes = S('S21').start;
  add('pip', S('S19').start, { gesture: 'pullChest' });
  add('pip', 39.98, { gesture: 'handOver' });
  add('pip', HANDOFF.report, { holding: 'none' }); add('noor', HANDOFF.report, { holding: 'report' });
  add('noor', S('S20').start, { holding: 'clipboard' });
  add('noor', word('L13', 2), { gesture: 'reachDesk' });
  add('noor', HANDOFF.clipGrab, { gesture: 'idle' });
  add('noor', notes - 0.34, { gesture: 'handOver' });
  add('pip', notes - 0.05, { gesture: 'receive' });
  add('noor', HANDOFF.clip, { holding: 'none' }); add('pip', HANDOFF.clip, { holding: 'clipboard' });
  add('noor', HANDOFF.clip + 0.25, { gesture: 'idle' });
  add('pip', SUBCUTS.S21[0], { gesture: 'idle' });
  // leaving the loop: hands free, then both arms up on "laps"
  add('pip', S('S24').start, { holding: 'none', gesture: 'idle', expr: 'happy' });
  add('pip', word('L15', 6), { gesture: 'armsUp', expr: 'proud' });
  // bell hand must already be there when the bell rings
  const rb = find('pip', ev.bell, 'gesture'); if (rb) delete rb.gesture;
  add('pip', ev.bell - 0.27, { gesture: 'ringBell' });
  add('pip', ev.bell - 0.27, { look: 'camera' }); add('noor', line('L16').end + 0.25, { look: 'camera' });
  // faces follow the words, each held >= 0.5 s
  const drop = (who, a, b, key) => { for (const e of acting) if (e.who === who && e.t > a && e.t < b) delete e[key]; };
  drop('pip', line('L12').start + 0.05, line('L12').end, 'expr');
  add('pip', word('L12', 3), { expr: 'proud' });          // "here's what worked"
  add('pip', word('L12', 6), { expr: 'sheepish' });       // "and where I'm stuck"
  add('pip', word('L14', 2), { expr: 'sheepish' });       // "failed twice"
  add('pip', word('L14', 4), { expr: 'focused' });        // "skip it"
  add('pip', 40.92, { gesture: 'shrug' });
  add('pip', SUBCUTS.S23[0], { look: 'camera' }); add('pip', S('S24').start, { look: 'camera' });
  // budget spent: slump and shrug
  add('pip', S('S18').start, { expr: 'sheepish', gesture: 'shrug' });
  add('pip', S('S19').start, { look: 'other' });
  add('pip', S('S20').start, { look: 'other' });
  acting.sort((a, b) => a.t - b.t);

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

  /* ---------- pip track ---------- */
  const F = edl.pipTrack.frames, fps = edl.pipTrack.fps;
  const dist = new Float64Array(F.length);
  for (let i = 1; i < F.length; i++) dist[i] = dist[i - 1] + (F[i][3] + F[i - 1][3]) / (2 * fps);
  function track(t) {
    const f = clamp(t * fps, 0, F.length - 1), i = Math.floor(f), j = Math.min(F.length - 1, i + 1), k = f - i;
    const a = F[i], b = F[j];
    return {
      x: lerp(a[0], b[0], k), z: lerp(a[1], b[1], k), yaw: lerp(a[2], b[2], k), speed: lerp(a[3], b[3], k),
      lap: lerp(a[4], b[4], k), mode: a[5], dist: lerp(dist[i], dist[j], k),
    };
  }
  const clipT = (tracks['pip.holding'] || []).find(e => e.v === 'clipboard')?.t ?? 1e9;
  // track + desk marks: handovers, bell and high five are fitted to yaw = PI at DESK
  function pipBase(t) {
    const p = track(t);
    const near = smooth(1 - (Math.hypot(p.x - DESK[0], p.z - DESK[1]) - 0.03) / 0.45);
    p.yaw += wrap(Math.PI - p.yaw) * near;
    p.z += 0.08 * near * ramp(t, clipT - 0.15, clipT + 0.1) * (1 - ramp(t, ev.bell - 0.6, ev.bell - 0.3));
    p.near = near;
    return p;
  }

  /* ---------- coins ---------- */
  const coins = ev.coins.map((c, i) => ({ t: c.t, land: c.land, seed: i }));
  VISUAL_THROWS.forEach(([t, n], g) => { for (let j = 0; j < n; j++) coins.push({ t: t + 0.07 * j, land: t + 0.07 * j + 0.55, seed: 100 + g * 10 + j }); });
  const throws = [...ev.bursts.map(b => ({ t: b.t, n: b.n })), ...VISUAL_THROWS.map(([t, n]) => ({ t, n }))].sort((a, b) => a.t - b.t);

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

  /* ---------- body accents on the stressed words ---------- */
  const stresses = { noor: [], pip: [] };
  for (const l of timing.lines) for (const w of l.words) if (w.emph) stresses[l.speaker].push(w.start);
  // beat: dip (anticipation), hit, settle. hold: how long the pose stays out. side alternates per word.
  function stress(who, t) {
    let beat = 0, hold = 0, sq = 0, side = 1, sidew = 0;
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
    side = clamp(sidew * 2, -1, 1);
    return { beat: clamp(beat, -0.5, 1), hold, side, sq: clamp(sq, -1, 1) };
  }
  // things that appear and get looked at: [who, from, to, world point]
  const GLANCE = [
    ['noor', 0.25, 1.15, [-2.15, 1.05, -1.7]],
    ['pip', word('L02', 4), word('L02', 6) - 0.1, [1.3, 1.5, 1.6]],     // the counter ticks up
    ['noor', word('L04', 4) + 0.2, word('L04', 5) + 0.3, [-1.1, 2.4, 0]],
    ['pip', 12.3, 17.4, [1.9, 1.2, -1.6]],                              // history going into the stove
    ['noor', word('L06', 4), word('L06', 5), [-1.2, 2.2, 0]],
    ['pip', 26.9, 27.45, [0, 0, 0.95]],                                 // the old chalk mark
    ['pip', 29.1, 29.65, [0.9, 1.7, 0.6]],
    ['pip', S('S16').start + 0.05, ev.gate.green + 0.1, [0.9, 1.05, -0.28]],   // the barrier rises
    ['noor', 40.05, 41.1, [-1.4, 0.95, -1.35]],                         // the report
    ['noor', 42.75, 43.0, [-1.5, 1.05, -1.0]],                          // the clipboard on the desk
    ['noor', 43.7, 44.6, [-1.35, 0.8, -1.2]],
    ['pip', SUBCUTS.S23[0], SUBCUTS.S23[0] + 0.55, [2.4, 0.8, 0.9]],    // the error log lights up
  ];
  function glance(who, t) {
    let w = 0, p = null;
    for (const [n, a, b, q] of GLANCE) {
      if (n !== who) continue;
      const k = ramp(t, a, a + 0.18) * (1 - ramp(t, b, b + 0.22));
      if (k > w) { w = k; p = q; }
    }
    return p ? { p, w } : null;
  }
  const bump = (t, a, b, r = 0.15) => ramp(t, a, a + r) * (1 - ramp(t, b - r, b));

  /* ---------- everything at t ---------- */
  function state(t) {
    const shot = shotAt(t);

    const pip = pipBase(t);
    // picture cheats, each confined to one shot (hidden by the cuts)
    if (shot.id === 'S17') {                       // macro on the chest: the room must hold still during the fast laps
      pip.x = -0.15; pip.z = 0.45; pip.yaw = -0.25 + 0.05 * Math.sin(t * 2.3); pip.speed = Math.min(pip.speed, 1.2);
      pip.dist = shot.start * 1.2 + (t - shot.start) * 1.1;
    }
    const place = (x, z, yaw, speed = 0, mode = 0) => Object.assign(pip, { x, z, yaw, speed, mode });
    if (shot.id === 'S07' || shot.id === 'S08') {  // at the stove, feeding it the history
      place(1.12, -1.12, 0.55, 0, 1);
    }
    if (shot.id === 'S10') place(-0.66, -1.55, -0.75, 0, 0);   // pulls up next to her
    if (shot.id === 'S16') {                       // drives up to the barrier, stops well short, leaves on green
      const ga = -0.30, k = clamp((t - shot.start) / (ev.gate.green - 0.08 - shot.start)), a = ga - 1.25 + 0.35 * (1 - (1 - k) * (1 - k));
      const x = 0.95 * Math.cos(a), z = 0.95 * Math.sin(a), go = smooth((t - ev.gate.green - 0.22) / 0.9);
      const out = Math.atan2(DESK[0] - x, DESK[1] - z), turn = smooth((t - ev.gate.green - 0.05) / 0.45);
      place(lerp(x, DESK[0], 0.45 * go), lerp(z, DESK[1], 0.45 * go), -a + wrap(out + a) * turn, 2 * (1 - k) + 1.5 * go * (1 - go), 1);
      pip.dist = shot.start + 2 * k + go;
    }
    if (shot.id === 'S18') { place(-0.15, 0.45, 0.12); pip.dist = S('S17').start * 1.2 + 4; }   // out of steps: dead stop
    if (shot.id === 'S23' && t >= SUBCUTS.S23[0]) {   // arrives at the glowing log
      const k = smooth((t - SUBCUTS.S23[0]) / 0.7);
      place(lerp(1.66, 1.84, k), lerp(0.98, 1.02, k), 0.45, 0.5 * (1 - k), 1);
    }
    if (shot.id === 'S19') pip.yaw -= 0.3;       // opens up toward us as it reports
    if (shot.id === 'S22') pip.yaw += wrap(1.4 - pip.yaw);    // reads side-on to the desk, corkboard behind
    if (shot.id === 'S03') {                       // rolls up, brakes, holds still for the camera
      const u = clamp((t - shot.start) / 0.5), k = 1 - (1 - u) * (1 - u) * (1 - u);
      place(lerp(1.02, 0.81, k), lerp(0.2, 0.5, k), lerp(-0.45, 0.12, k), 2.4 * (1 - u) * (1 - u));
      pip.dist = shot.start * 2 + k * 0.4;
    }
    if (shot.id === 'S13') {                       // pulls up just short of the old mark and peers at it
      const u = clamp((t - shot.start) / 0.95), k = 1 - (1 - u) * (1 - u);
      const a = lerp(-0.1, 0.78, k), turn = smooth((u - 0.7) / 0.3);
      place(0.95 * Math.cos(a), 0.95 * Math.sin(a), -a - 0.2 * turn, 2 * (1 - u), 1);
      pip.dist = shot.start + k;
    }
    if (shot.id === 'S24') {                       // straight out of the circle, toward us
      const a = word('L15', 1), b = word('L15', 6), u = clamp((t - a) / (b - a)), k = smooth(u);
      place(lerp(-0.62, -0.38, k), lerp(-0.25, 1.05, k), lerp(0.16, 0.1, k), 6 * u * (1 - u) * 1.65 / (b - a), 2);
      pip.dist = shot.start + 1.65 * k;
    }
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
    // a sheepish mouth stays small: the wide shapes read as a grin
    if (pExpr.b === 'sheepish' && 'CDH'.includes(pip.viseme || '-')) pip.viseme = 'B';
    if (pG.b === 'ringBell') pip.gt = t - ev.bell + 0.165;     // strike lands on the bell event
    // toss: one fling per burst
    for (const b of throws) {
      const w = ramp(t, b.t - 0.32, b.t - 0.18) * (1 - ramp(t, b.t + 0.14, b.t + 0.3));
      if (w > 0 && (pG.b === 'idle' || pG.b === 'toss')) { pip.gesture = { a: 'idle', b: 'toss', k: w }; pip.gt = t - b.t + 0.375; }
    }
    if (shot.id === 'S07' || shot.id === 'S08') {
      let w = 0;
      for (const [land] of CARD_FEEDS) w = Math.max(w, ramp(t, land - 0.34, land - 0.22) * (1 - ramp(t, land, land + 0.14)));
      pip.gesture = { a: 'armsUp', b: 'toss', k: w };
      pip.gt = t; for (const [land] of CARD_FEEDS) if (Math.abs(t - land + 0.14) < 0.3) pip.gt = t - land + 0.65;
    }
    const v0 = track(t - 0.16).speed, yr = (track(t).yaw - track(t - 0.1).yaw) / 0.1;
    pip.antennaSwing = clamp((track(t).speed - v0) * 0.35 + yr * 0.06, -0.6, 0.6) + pulse(pExpr.since, 0.5);
    const l9 = line('L09');
    pip.antennaGlow = lerp(0.25, 1, ramp(t, l9.start, l9.start + 0.25) * (1 - ramp(t, line('L10').start, line('L10').start + 0.4)));
    let thrown = 0; for (const c of coins) thrown += ramp(t, c.t - 0.03, c.t + 0.03);
    pip.jar = clamp(1 - 0.86 * thrown / coins.length);
    let tickets = 25; for (const k of ev.tickets) if (t >= k.t) tickets = k.remaining;
    pip.tickets = t >= line('L13').start ? 25 : tickets;

    // accents travel to the rig on the gesture spec
    const ns = stress('noor', t), ps = stress('pip', t);
    noor.gesture = { ...noor.gesture, beat: ns.beat, hold: ns.hold, side: ns.side, glance: glance('noor', t),
      free: noor.holding === 'clipboard' && t < word('L13', 2),
      lean: -0.1 * bump(t, S('S09').start + 0.15, S('S09').end) + 0.09 * bump(t, word('L10', 3), word('L10', 4) + 0.6),
      roll: 0.1 * bump(t, word('L01', 8), word('L01', 9) + 0.5) - 0.12 * bump(t, word('L03', 2), line('L03').end + 0.2) };
    noor.squash += 0.012 * ns.sq;
    const recoil = bump(t, line('L07').start - 0.05, word('L07', 2));
    const slump = bump(t, S('S18').start, S('S19').start + 0.3, 0.25);
    const cheer = bump(t, word('L15', 6), S('S24').end, 0.12);
    pip.gesture = { ...pip.gesture, beat: ps.beat, hold: ps.hold, side: ps.side, glance: glance('pip', t),
      lean: -0.2 * recoil + 0.15 * slump + 0.1 * bump(t, word('L02', 1), word('L02', 3)),
      pitch: -0.12 * recoil + 0.15 * slump,
      hop: 0.07 * Math.abs(Math.sin((t - word('L15', 6)) * 8)) * cheer };
    pip.squash += (0.085 * ps.sq) + 0.09 * slump;
    pip.antennaSwing += 0.35 * ps.side * ps.beat;

    // set
    let glow = 0.62;
    for (const b of ev.bursts) glow += 0.07 * ramp(t, b.t + 0.3, b.t + 0.7);
    glow = lerp(Math.min(1, glow), 0.05, ramp(t, ev.stoveDim[0], ev.stoveDim[1]));
    let burn = 0;
    for (const c of coins) { const d = t - c.land; if (d >= 0 && d < 1) burn += 0.55 * Math.exp(-d * 6); }
    for (const [land, n] of CARD_FEEDS) { const d = t - land; if (d >= 0 && d < 1) burn += (0.35 + 0.13 * n) * Math.exp(-d * 4); }
    let laps = 0; for (const l of ev.laps) if (t >= l.t) laps++;
    const gateT = ev.gate.show + 0.14;
    const gateShow = t < S('S17').start ? clamp((t - gateT) / 0.36) : (t >= S('S24').start ? 1 : 0);
    const set = {
      stoveGlow: glow, burnPulse: clamp(burn),
      monitor: { mode: t >= ev.monitorDone ? 'done' : 'log', step: 31 + laps },
      gate: { show: gateShow, lamp: t >= ev.gate.green ? 'green' : 'red' },
      chalkScuff: 0.6 * clamp((t - ev.chalkScuff[0]) / (ev.chalkScuff[1] - ev.chalkScuff[0])),   // faded, still legible
      bellRing: t >= ev.bell ? clamp(Math.exp(-(t - ev.bell) * 2.2)) : 0,
      errorLogGlow: ramp(t, word('L14', 8), word('L14', 8) + 0.3) * (1 - ramp(t, ev.bell - 0.4, ev.bell)),
    };
    return { t, shot, noor, pip, set };
  }

  return { profile: edl.profile, shotAt, state, pipBase, coins, line, word, S, events: ev, FLIGHT };
}
