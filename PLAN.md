# "Why your AI agent runs in circles" — 60 s, 720x1280, 30 fps, low-poly 3D
Original work. Reference sheets in ref/ are a CRAFT bar only: never copy its characters, set, UI, lines.
Craft bar: dense warm set, big-eyed faces with lids and changing mouth, cut every 1-3 s, CUs/wide/inserts/top-down,
physical metaphors, cream paper cards with hard shadows, chunky 2-4 word captions with active word highlighted.

## Characters
- noor (developer, ~1.65 m): faceted head, bob + bun with pencil, round glasses, mustard hoodie #E3A82B, coral headphones #FF7A59,
  skin #B9785A, hair #2A1B14, tee #2F8F83, pants #3C4A6B. Big white eyes, iris, catchlight, eyelids, brows, nose, blush,
  CanvasTexture mouth (visemes A-H,X + smile/frown/o). Hands with separate index finger/thumb (point, count 1-3). <=6k tris, <=25 draws. Voice af_heart 1.05.
- pip (agent robot, 0.78 m): tank treads (scrolling), cream #EFE6D2 chamfered torso, tomato #E4572E chest panel, ticket spool on chest,
  glass jar backpack of gold coins #F5C542, accordion neck/arms #3A3F47, CRT head with CanvasTexture face (bg #13202B, mint #6FF2D4 glow,
  amber #FFB347 sheepish, coral #FF5A5A shocked; eye styles normal/blink/happy/wide/spiral/squint/sparkle), springy antenna bulb #FFD166. <=5k tris. Voice am_puck 1.10 + light robot fx (15% ring mod 90 Hz + 6 ms comb 0.3, AFTER lip sync).

## Script (word indices = whitespace split, from 0)
L01 noor "Why is my agent still running? It's been forty minutes." emph 4,5,8,9
L02 pip "Almost done! Checking the config file again." emph 6
L03 noor "That's the ninth time." emph 2
L04 noor "Agents work in a loop: think, call a tool, read the result, repeat." emph 4,5,8,11,12
L05 noor "And every lap re-sends the whole history, so each step costs more tokens than the last." emph 5,6,11,12
L06 noor "Two reasons it circles. One: nobody defined done." emph 3,7
L07 pip "Done? I thought the job was to keep going!" emph 0,7,8
L08 noor "Two: in a long history, old attempts get buried, so it tries them again." emph 8,13
L09 pip "Ooh! Fresh idea: check the config file!" emph 5
L10 noor "Fix one: a stop condition. Tests pass? Return the answer." emph 3,4,7
L11 noor "Fix two: a step budget. Twenty-five steps max, then report back." emph 3,4,5
L12 pip "Out of steps. Here's what worked, and where I'm stuck." emph 9
L13 noor "Fix three: progress notes. A short file it rewrites every step." emph 2,3,9
L14 pip "Config check failed twice. Skip it. Next: the error log." emph 4,8,9
L15 noor "Stop condition. Step budget. Progress notes. No more laps." emph 0,2,4,8
L16 pip "Done. And this time, I know it." emph 5
Timing: L01 starts 0.20. Gap 0.18 s same speaker, 0.28 s speaker change, +0.25 extra before L10 and L15.
D = ceil((L16.end+1.4)*30)/30, must be 57-62 s (tune a global speed scale 1.0-1.15, or lower to 0.9 if too short).

## Shots  (start anchor: Lnn = line start, Lnn.w = word w start, Lnn.end). Each ends where next starts. W = whoosh.
S01 0 NOOR_CU push6% — typing, then at L01.4 points at monitor, exasperated. O01 title from frame 0, O02 chip "40 min" at L01.8
S02 L01.6 WIDE drift — pip laps the rug loop, stove glows
S03 L02 PIP_CU track — eager wave. O03 counter "config checks" 7→8 at L02.6
S04 L03 OTS_PIP — noor deadpan; at L03.end pip dizzy 0.8 s then sheepish. counter 9 at L03.2
S05 W L04 TOPDOWN roll12deg — one lap. O04 loop diagram, nodes light L04.5, .6, .9, .12
S06 L04.9 DOLLY — low tracking beside pip
S07 L05 STOVE push — coins arc from jar into stove 1,2,3. O05 bar chart (one stacked bar per burst: beige history + amber new step)
S08 L05.7 PIP_CU — bigger tosses, jar drains. O05 label L05.10 "each step re-sends everything before it"
S09 L05.11 NOOR_ECU push8% — wince
S10 W L06 WIDE push10% — noor stands, two fingers; pip stops, faces her. O06 reasons card, item1 "No definition of done" L06.7
S11 L07 PIP_CU — shocked then proud arms up
S12 L08 TOPDOWN — laps; chalk "tried: config" gets scuffed. O06 item2 "Old attempts get buried" L08.8
S13 L08.9 DOLLY — rolls over faded mark
S14 L09 PIP_CU push — idea face, antenna blazes, points up. O07 chip "attempt #10 (same one)"
S15 W L10 NOOR_CU push — determined, one finger. O08 "FIX 1 · STOP CONDITION"
S16 L10.5 GATE — gate rises on loop, lamp red, green at L10.7; pip exits, stove dims. O08 code "if tests_pass():\n    return answer"
S17 L11 TICKET — macro: tickets tear 25→0 (L11.5→L11.8). O09 "FIX 2 · STEP BUDGET", code "max_steps = 25", ticket counter
S18 L11.8 WIDE drift — pip stops, rolls to desk
S19 L12 OTS_NOOR — pip hands report card, noor takes it. O10 report rows "Done: read files, ran tests" / "Stuck: 1 failing test (login)"
S20 W L13 NOOR_CU push — three fingers, hands clipboard down. O11 "FIX 3 · PROGRESS NOTES"
S21 L13.4 NOTES push — over pip's shoulder to clipboard. O11 notes.md lines typed: "GOAL: fix failing login test" "TRIED: config check → failed x2" "RESULT: config is fine" "NEXT: read the error log"
S22 L14 PIP_CU — reads, nods. O11 strike TRIED at L14.4, highlight NEXT at L14.6
S23 L14.6 TOPDOWN — pip drives STRAIGHT across circle to shelf
S24 W L15 WIDE crane up+back — stove cold, gate green, noor grins, monitor "done". O12 recap rows tick L15.0,.2,.4; stamp "No more laps" L15.6
S25 L16 TWO_SHOT push5% — pip rings desk bell, high five at L16.5, hold.

## Acting (default expr blend 0.25 s; look = other character)
L01 noor typing/exasperated look monitor; .4 pointScreen; .8 look camera. L02 pip eager, palmUp. L03 noor deadpan palmUp.
L04 noor explaining, look camera; .4 twirl. L05.11 noor wince; pip auto toss per coin burst. L06 noor stands (seated 1→0 in .6 s) countTwo; .7 palmUp; pip focused.
L07 pip shocked; .7 proud armsUp. L08 noor worried; .8 facepalm. L09 pip idea pointUp antennaGlow 1. L10 noor determined countOne; pip .7 happy.
L11 noor countTwo, pip focused. L12 pip sheepish; .3 handOver then proud; noor .3 takeCard delighted, holding report from L12.4.
L13 noor countThree; .6 handOver clipboard (pip holds from L13.7). L14 pip focused read; .4 nod; .6 happy. L15 noor delighted look camera; .6 fistPump.
L16 pip relieved ringBell; .5 both highFive, noor delighted.

## Pip path (baked per frame by T1)
DESK=(-1.35,0,-0.95) SHELF=(2.2,0,0.85). loopPoint(lap)=[R cos(f0+2πlap),0,R sin(f0+2πlap)], R=0.95, f0=-0.70. yaw follows tangent (yaw 0 = facing +z).
loop 0→L03 laps 6.0→8.2; hold(face noor) →L04; loop L04→L06 8.2→12.1; hold →L07.end; (L07.end→L08 hold); loop L08→L09 12.1→15.0;
hold(face camera) L09→L10.5; loop L10.5→L10.7 15.0→next integer (use 16.0); move L10.7→L10.end GATE→DESK; move L11→L11.3 DESK→loopPoint(16);
loop L11.3→L11.8 +3 laps; move L11.8→L12 →DESK; hold L12→L14.6; move L14.6→L15 DESK→SHELF straight; hold; move L15.2→L16 SHELF→DESK; hold to end.
Trapezoid velocity: ramp r=min(0.35,T/3). Turning eases over 0.4 s.

## Events
laps = integer crossings in loop segments. coins: L04→L09.end, k-th crossing launches n=min(k,12) coins, coin j at t+0.07j, lands +0.45.
tickets 25→0 over L11.5→L11.8. gate show L10.5 (0.4 s) red, green L10.7. stoveDim L10.7→L10.end. chalkScuff 0→1 L08→L08.9.
notesType 4 lines over L13.4→L13.end. monitor 'log' with step from 31 (+1 per lap), 'done' at L15.6. bell L16.0. riser ends L15.0.

## Set: sunset greenhouse-workshop (metres, y up, rug centre = origin, camera side +z)
brick floor (canvas texture, 7x7); woven rug r=1.2 with worn track at r=0.95, chalk "tried: config" decal + scuff overlay.
desk (-1.7,0,-1.6) with modesty panel, noor behind facing +z; monitor on her left (-2.15,0.76,-1.7) angled to her (face stays clear); keyboard, lamp, mug, sticky note, cactus, desk bell; stool.
pot-belly stove (1.9,0,-1.6) emissive grate, funnel mouth, chimney, point light. right shelf (2.4,0,0.9) jars + "error log" scroll.
left wall corkboard+pegboard. teal iron mullions (instanced) #2F5D50, few faint panes. sky plane z=-12 gradient #FFB677→#F27D52→#7A4C8C, sun, hills, cone trees.
20+ terracotta pots with leaf clusters (#3F6B3A #5E8C4A #7FAE5A), big plant, hanging vines, 12 hanging bulbs #FFE2A8 with glow sprites, crates, watering can, 3 additive sun shafts, 300 dust motes (function of t). gate: 2 posts, bar, lamp.
Light: Hemisphere(#FFC98A,#6B3A2A,0.7)+key Directional #FFB070 1.6 back-left + fill #FFE2C0 0.5 + stove point + small monitor point. Fog('#E9A877',6,16). ACES exposure 1.05. NO shadow maps (blob shadows). Lambert flatShading.
Wood #C98A4B/#8A5A2E, brick #B5573B/#9C4A33.

## Cameras (H = noor head world; "pip-local" +z = pip forward)
NOOR_CU H+(0.25,-0.05,1.15)→H fov30; NOOR_ECU H+(0.12,-0.03,0.70)→H 26; PIP_CU local(0.15,0.55,1.10)→local(0,0.6,0) 34;
WIDE (0.9,1.55,4.3)→(-0.3,0.75,-1.0) 50; TOPDOWN (0,4.6,0.35)→0 46; DOLLY circle r=1.75 at pip angle-0.35, y=.45 →pip+(0,.45,0) 40;
STOVE mouth+(-0.9,0.35,0.9)→mouth+(-0.2,0,0) 38; GATE (1.7,0.55,0.9)→lamp 40; TICKET local(0.35,0.5,0.55)→chest 30; NOTES local(0.2,0.95,-0.35)→clipboard 36;
OTS_NOOR H+(0.35,0.15,-0.55)→pip head 38; OTS_PIP pip+dir(pip→H)*(-0.6)+side*0.3,y=.9→H 36; TWO_SHOT (-0.6,1.05,0.6)→(-1.5,0.95,-1.6) 40.
These are starting values: adjust so subjects are well framed (faces in y 300-650 px, never cropped/occluded). Add slight seeded handheld.

## Overlays/captions
Fonts: Archivo Black (/usr/share/fonts/truetype/google-fonts/ofl/archivoblack/ArchivoBlack-Regular.ttf), Poppins Bold (/usr/share/fonts/truetype/google-fonts/Poppins-Bold.ttf), DejaVuSansMono-Bold (/usr/share/fonts/truetype/dejavu/). Copy into assets/fonts.
Title: 44px white, 6px #2B1A12 stroke, 2 lines "Why Your AI Agent / Runs In Circles", y 200-290.
Cards: #FFF6E6, 3px #2B1A12 border, r22, shadow 0 8px 0 rgba(43,26,18,.35), <=500px, centred, y 210-690; header pill coral (problem)/teal #2F5D50 (fix); in: back.out 0.28 s, out 0.18 s. Chips amber #FFC845 pills; icons as SVG, no emoji.
Captions: Poppins 50px (min 34), white, 7px dark stroke, 2-4 words per group (break at punctuation/pause/18 chars), bottom at y=812, centre x=360, maxWidth 480; active word noor #FFC845, pip #6FF2D4, scale 1.1; emph words coral when inactive; hard kill each group.
Grade div: vignette + 4% warm overlay.

## Sound (all code-generated numpy)
Music 90-100 bpm with L10 on a bar line; D minor looping marimba ostinato + soft kit/bass, low-pass closing L05→L09; lift to F major at L10; riser into impact L15; final chord, 0.8 s fade. Duck 9 dB under VO.
SFX: whoosh on W cuts, pop per overlay, coin clink per landing + stove whoomp per burst, tread whirr while moving, key clicks, ticket tear, bell, ≤3 overlapping.
Mix -15 LUFS, <=-1 dBTP.

## Files & contracts (root /home/claude/film)
pipeline/*.py. sandbox/<task>/ own scratch HyperFrames project (copy video/hyperframes.json). out/agent-loops.mp4.
video/index.html (T7 only); video/data/{script,timing,edl}.json; video/assets/{vendor/{three.module.js,three.core.js,gsap.min.js},fonts,css/ui.css,data/film-data.js,audio/{lines/,vo.wav,mix.wav},js/{set,characters,stage,director,cameras,fx,overlays,captions}.js}
No fetch; no Math.random/Date.now/rAF (seeded hash). Data only via film-data.js: window.FILM={script,timing,edl}. ES modules import 'three' via import map {"imports":{"three":"./assets/vendor/three.module.js"}}.

timing.json: {fps,duration,lines:[{id,speaker,text,start,end,words:[{i,text,start,end,emph}],visemes:[{t,shape}]}]}  (absolute seconds)
edl.json: {duration,
 shots:[{id,cam,start,end,move:{type:'push'|'drift'|'track'|'roll'|'crane'|'static',amount},whoosh}],
 overlays:[{id,type,start,end,props,beats:[{t,do,target}]}]  types: title{lines} chip{text,icon} counter{label,from,to; beats do:'set',target:n} loopDiagram{nodes; beats do:'highlight',target:i} barChart{title,label; beat do:'showLabel'; bars come from events.bursts} reasonCard{items; do:'reveal',target:i} fixCard{num,title,code,extra:'none'|'tickets'|'notes',notes:[..]; do:'strike'|'highlight',target:i} reportCard{rows} recapCard{rows; do:'tick',target:i / do:'stamp'}
 acting:[{who,t,expr,gesture,look:'other'|'camera'|'monitor',seated:0|1,holding:'none'|'report'|'clipboard'}]  (omitted fields persist),
 pipTrack:{fps:30,frames:[[x,z,yaw,speed,lap,mode]]}  mode 0 hold 1 loop 2 move,
 events:{laps:[{t,lap}],coins:[{t,burst,j,land}],bursts:[{t,n,k}],tickets:[{t,remaining}],gate:{show,red,green},stoveDim:[a,b],chalkScuff:[a,b],notesType:[{t,line}],monitorDone,bell,riser,pipMoving:[[a,b]]}}

set.js: export buildSet(scene) -> {anchors{rugCenter,loopRadius,deskTop,noorSeat,monitorScreen,bell,stoveMouth,shelfLog,gatePos}, update(t,s), stats()}
 s={stoveGlow,burnPulse,monitor:{mode,step},gate:{show,lamp:'off'|'red'|'green'},chalkScuff,bellRing,errorLogGlow}. <=35k tris, <=70 draws. update is pure.
characters.js: export createNoor(), createPip() -> {root, sockets{head,handL,handR,chest,jarTop,screen,antennaTip}, apply(P), headWorld(v3), stats()}; export NOOR_EXPR,PIP_EXPR,NOOR_GESTURES,PIP_GESTURES.
 P={t,pos:[x,y,z],yaw,expr:{a,b,k},gesture:{a,b,k},viseme:'A'..'H'|'X'|null,talk,blink,look:Vector3|null,squash, noor:seated,chairYaw,typing; pip:moveSpeed,treadPhase,antennaSwing,antennaGlow,jar:0..1,tickets:0..25, holding}
 apply is idempotent. Noor expr: neutral exasperated deadpan explaining wince worried determined delighted. Pip expr: happy eager dizzy sheepish shocked proud idea focused relieved.
 Noor gestures: idle typing pointScreen palmUp twirl countOne countTwo countThree facepalm takeCard handOver fistPump highFive. Pip: idle armsUp toss shrug pointUp handOver read ringBell highFive nod palmUp.
stage.js: renderer on canvas#stage (preserveDrawingBuffer, pixelRatio 1, 720x1280); window.__hf.buildReady.stage=ready promise; window.addEventListener('hf-seek',e=>e.detail.waitUntil(ready.then(()=>renderAt(e.detail.time)))). renderAt(t) depends only on t and FILM.
overlays.js / captions.js: classic scripts: window.buildOverlays(tl,host,FILM), window.buildCaptions(tl,host,FILM) add tweens at absolute times to the given paused GSAP timeline; classes .ov-* / .cap-*.
index.html: root data-composition-id="main" data-start=0 data-duration=D data-width=720 data-height=1280 data-fps=30; layers canvas#stage.clip, div#grade.clip, div#overlays.clip, div#captions.clip, <audio id="mix" src="assets/audio/mix.wav" data-start="0" data-duration=D>; timeline registered window.__timelines.main after fonts load.

## Machine
2 CPU cores, software WebGL, shared with other agents: render only small test snapshots. Chrome /usr/bin/google-chrome. HyperFrames: `HYPERFRAMES_NO_TELEMETRY=1 npx hyperframes ...` (never send events/feedback). TTS kokoro-onnx (models/), pocketsphinx forced alignment (fallback proportional), tools/rhubarb/rhubarb.
