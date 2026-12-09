// stage.js — renderer, scene assembly and the seekable frame function. renderAt(t) depends only on t and FILM.
import * as THREE from 'three';
import { buildSet } from './set.js';
import { createNoor, createPip } from './characters.js';
import { createDirector, smooth } from './director.js';
import { createGenericDirector } from './director_generic.js';
import { computeCamera, applyCamera } from './cameras.js';
import { createFx } from './fx.js';

const W = 720, H = 1280;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// ---------- post: contact AO + depth of field (half res), glow (quarter res), grade + vignette ----------
function createPost(renderer) {
  const target = (w, h, o) => new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, ...o });
  const main = target(W, H, { depthBuffer: true, samples: 0, depthTexture: new THREE.DepthTexture(W, H) });
  // tone-map and sRGB-encode into the target exactly as for the canvas
  main.isXRRenderTarget = true; main.texture.colorSpace = THREE.SRGBColorSpace;
  const half = target(W / 2, H / 2), glow = target(W / 4, H / 4);
  const u = {
    tColor: { value: main.texture }, tDepth: { value: main.depthTexture }, tHalf: { value: half.texture }, tGlow: { value: glow.texture },
    near: { value: 0.05 }, far: { value: 60 }, focus: { value: 3 }, blur: { value: 0 }, aoPx: { value: 100 },
  };
  const common = `
    precision highp float; varying vec2 vUv;
    uniform sampler2D tColor, tDepth, tHalf, tGlow; uniform float near, far, focus, blur, aoPx;
    const vec2 PX = vec2(1.0/720.0, 1.0/1280.0);
    float dist(vec2 uv){ float d = texture2D(tDepth, uv).x; return near*far/(far - d*(far-near)); }
    // blur radius in full-res pixels: nothing near the focal plane, growing behind (and a little in front)
    float coc(float z){ return blur * 13.0 * clamp((abs(z - focus)/z - 0.08)*2.2, 0.0, 1.0) * (z < focus ? 0.45 : 1.0); }`;
  const pass = body => new THREE.ShaderMaterial({
    uniforms: u, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: common + body,
  });
  const halfMat = pass(`
    void main(){
      float z = dist(vUv), r = coc(z);
      vec3 c = texture2D(tColor, vUv).rgb;
      if (r > 0.6) {
        float n = 1.0;
        for (int i = 0; i < 14; i++) {
          float f = float(i), rad = sqrt((f + 0.5)/14.0)*r, a = f*2.39996;
          vec2 p = vUv + vec2(cos(a), sin(a))*rad*PX;
          // sharp neighbours must not smear into the blurred background
          float w = clamp(coc(dist(p)) - rad + 1.5, 0.0, 1.0);
          c += texture2D(tColor, p).rgb*w; n += w;
        }
        c /= n;
      }
      // contact occlusion: 1/z is linear across a flat surface, so only creases and contacts register
      float R = clamp(aoPx/z, 3.0, 40.0), occ = 0.0, iz = 1.0/z;
      for (int i = 0; i < 6; i++) {
        float a = float(i)*0.5236 + 0.26;
        vec2 o = vec2(cos(a), sin(a))*R*PX*(mod(float(i), 2.0) < 0.5 ? 1.0 : 0.5);
        float z1 = dist(vUv + o), z2 = dist(vUv - o);
        float dz = ((1.0/z1 + 1.0/z2)*0.5 - iz)*z*z;
        occ += smoothstep(0.014, 0.06, dz) * (1.0 - smoothstep(0.12, 0.35, dz));
      }
      gl_FragColor = vec4(c, 1.0 - min(0.55, occ/6.0*1.4)*(1.0 - 0.65*blur));
    }`);
  const glowMat = pass(`
    vec3 hot(vec2 p){ vec3 c = texture2D(tColor, p).rgb; return c*smoothstep(0.72, 0.98, max(c.r, c.g*0.98)); }
    void main(){
      vec3 s = hot(vUv);
      for (int i = 0; i < 16; i++) {
        float f = float(i), a = f*2.39996;
        s += hot(vUv + vec2(cos(a), sin(a))*sqrt((f + 0.5)/16.0)*26.0*PX);
      }
      gl_FragColor = vec4(s/17.0, 1.0);
    }`);
  // anti-aliasing here (FXAA): far cheaper than multisampling in software GL
  const finalMat = pass(`
    float luma(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
    vec3 tex(vec2 p){ return texture2D(tColor, p).rgb; }
    vec3 fxaa(){
      vec3 m = tex(vUv);
      float M = luma(m), a = luma(tex(vUv + vec2(-0.5, -0.5)*PX)), b = luma(tex(vUv + vec2(0.5, -0.5)*PX)),
        c = luma(tex(vUv + vec2(-0.5, 0.5)*PX)), d = luma(tex(vUv + vec2(0.5, 0.5)*PX));
      float lo = min(M, min(min(a, b), min(c, d))), hi = max(M, max(max(a, b), max(c, d)));
      if (hi - lo < max(0.04, hi*0.1)) return m;
      vec2 dir = vec2((c + d) - (a + b), (a + c) - (b + d));
      dir = clamp(dir/(min(abs(dir.x), abs(dir.y)) + max((a + b + c + d)*0.03, 0.008)), -6.0, 6.0)*PX;
      vec3 n = 0.5*(tex(vUv - dir/6.0) + tex(vUv + dir/6.0));
      vec3 w = 0.5*n + 0.25*(tex(vUv - dir*0.5) + tex(vUv + dir*0.5));
      float L = luma(w);
      return (L < lo || L > hi) ? n : w;
    }
    void main(){
      vec4 h = texture2D(tHalf, vUv);
      vec3 c = fxaa();
      c = mix(c, h.rgb, smoothstep(0.5, 3.0, coc(dist(vUv))));
      c *= h.a;
      vec3 g = texture2D(tGlow, vUv).rgb;
      c = 1.0 - (1.0 - c)*(1.0 - g*vec3(0.75, 0.62, 0.48));
      // grade: gentle S-curve, cool shadows, warm highlights
      c = mix(c, c*c*(3.0 - 2.0*c), 0.28);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c *= mix(vec3(0.98, 0.95, 1.07), vec3(1.05, 1.0, 0.93), smoothstep(0.1, 0.75, l));
      vec2 v = (vUv - vec2(0.5, 0.53))*vec2(1.15, 1.0);
      c *= 1.0 - 0.2*smoothstep(0.28, 0.68, length(v));
      gl_FragColor = vec4(c, 1.0);
    }`);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), halfMat), flat = new THREE.Scene(), eye = new THREE.Camera();
  quad.frustumCulled = false; flat.add(quad);
  const draw = (mat, to) => { quad.material = mat; renderer.setRenderTarget(to); renderer.render(flat, eye); };
  return (scene, camera, focus) => {
    // framing half-height at the focal plane decides the strength: close-ups blur, wides stay crisp
    const tan = Math.tan(camera.fov * Math.PI / 360), size = focus * tan;
    u.near.value = camera.near; u.far.value = camera.far; u.focus.value = focus;
    u.blur.value = 1 - smooth((size - 0.7) / 1.0);
    u.aoPx.value = 0.07 * (H / 2) / tan;
    renderer.setRenderTarget(main); renderer.render(scene, camera);
    draw(halfMat, half); draw(glowMat, glow); draw(finalMat, null);
  };
}

let renderAt;
async function init() {
  const FILM = window.FILM;
  const canvas = document.getElementById('stage');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(W, H, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.13;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  // canvas textures in the set use this face
  try { await document.fonts.load('bold 40px "DejaVu Sans Mono"'); } catch (e) { /* fallback face */ }

  const scene = new THREE.Scene();
  const set = buildSet(scene), A = set.anchors;
  const noor = createNoor(), pip = createPip();
  scene.add(noor.root, pip.root);
  // the sample film has its own hand-fitted director and props; any other topic gets the generic one
  const SAMPLE = FILM.edl.profile === 'agent-loops';
  const dir = SAMPLE ? createDirector(FILM) : createGenericDirector(FILM);
  const fx = SAMPLE ? createFx(scene, A, dir) : { update() {} };
  const camera = new THREE.PerspectiveCamera(40, W / H, 0.05, 60);
  const post = createPost(renderer);

  // characters cast onto the set; their solid parts only (not blob decals, glass or sprites)
  for (const root of [noor.root, pip.root]) root.traverse(o => { if (o.isMesh && !o.material.transparent) o.castShadow = true; });
  // card-like sprites need their own depth, or they would blur with whatever is behind them
  scene.traverse(o => {
    if (!o.isSprite || o.material.blending !== THREE.NormalBlending) return;
    o.material.depthWrite = true; o.material.alphaTest = 0.3;
    if (o.renderOrder >= 10) o.material.depthFunc = THREE.AlwaysDepth; // stacked message cards: painter's order
  });
  // tight dark contact patch under pip's treads
  const contact = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 8, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,.75)'); gr.addColorStop(0.55, 'rgba(0,0,0,.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.52).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    m.renderOrder = 3; scene.add(m); return m;
  })();

  renderAt = t => {
    t = Math.max(0, Math.min(FILM.edl.duration - 1e-4, t));
    const st = dir.state(t), shot = st.shot, n = st.noor, p = st.pip;
    const cam = computeCamera(st, A, dir);

    // S04: pip, dizzy, spins round to face us over its shoulder
    let spin = 0;
    if (SAMPLE && shot.id === 'S04') {
      const k = smooth((t - dir.word('L03', 2) - 0.02) / 0.55);
      const toCam = Math.atan2(cam.pos.x - p.x, cam.pos.z - p.z);
      spin = (wrap(toCam - 0.35 - p.yaw) + Math.PI * 2) * k;
    }

    const noorHead = V(A.noorSeat.x, 1.29 + 0.165 * (1 - n.seated), A.noorSeat.z);
    const pipHead = V(p.x, 0.6, p.z);
    const yaw = p.yaw + spin;
    const ahead = V(p.x + Math.sin(yaw) * 2, 0.6, p.z + Math.cos(yaw) * 2);
    const camLook = shot.cam === 'TOPDOWN' || shot.cam === 'DOLLY' ? null : cam.pos;
    // blended look target; a driving pip watches the road instead of its partner
    const lookAt = (who, mode) => {
      if (mode === 'camera') return camLook || (who === 'noor' ? V(0.4, 1.4, 3) : ahead);
      if (mode === 'monitor') return A.monitorScreen;
      if (who === 'noor') return pipHead;
      return p.mode === 0 ? noorHead : ahead;
    };
    const look = (who, l) => lookAt(who, l.a).clone().lerp(lookAt(who, l.b), smooth(l.k));

    noor.apply({
      t, pos: [A.noorSeat.x, 0, A.noorSeat.z], yaw: 0, expr: n.expr, gesture: n.gesture, viseme: n.viseme, talk: n.talk,
      blink: n.blink, look: look('noor', n.look), squash: n.squash, seated: n.seated, holding: n.holding,
      chairYaw: n.look.b === 'monitor' ? -0.2 : 0, typing: 0,
    });
    pip.apply({
      t: p.gt, pos: p.pos, yaw, expr: p.expr, gesture: p.gesture, viseme: p.viseme, talk: p.talk, blink: p.blink,
      look: spin ? cam.pos.clone() : look('pip', p.look), squash: p.squash, moveSpeed: p.speed, treadPhase: p.dist,
      antennaSwing: p.antennaSwing, antennaGlow: p.antennaGlow, jar: p.jar, tickets: p.tickets, holding: p.holding,
    });
    set.update(t, st.set);
    fx.update(st);
    applyCamera(camera, cam, W, H);
    contact.position.set(p.x, 0.018, p.z); contact.rotation.y = yaw;
    // focus = camera-to-target depth, snapped to a head when the target sits next to one
    const fwd = camera.getWorldDirection(V());
    const subject = [noorHead, pipHead].find(h => h.distanceTo(cam.target) < 0.6) || (shot.cam === 'OTS_PIP' ? noorHead : cam.target);
    post(scene, camera, Math.max(0.2, subject.clone().sub(cam.pos).dot(fwd)));
    return shot.id;
  };

  window.__stage = { renderAt, renderer, scene, camera, noor, pip, set, director: dir };
  renderAt(0);
}

const ready = init();
window.__hf = window.__hf || {};
window.__hf.buildReady = window.__hf.buildReady || {};
window.__hf.buildReady.stage = ready;
window.addEventListener('hf-seek', e => {
  const done = ready.then(() => renderAt(e.detail.time));
  if (e.detail.waitUntil) e.detail.waitUntil(done);
});
