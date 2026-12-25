/* 1320 Revolution, home page.
   The start line was rendered once per light (stadium, headlights, sign, every bulb on the tree).
   The page adds those pictures together live, so each bulb really lights the cars and the track. */
{
const $ = id => document.getElementById(id);
const stage = $('stage'), canvas = $('scene'), go = $('go'), sound = $('sound');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const LIGHTS = ['key', 'headL', 'headR', 'sign', 'stage', 'a1', 'a2', 'a3', 'greenL', 'greenR', 'red', 'rev'];

/* where things sit in each picture, 0..1 from the bottom left.
   bulbs: first amber, last amber, green, red. ring: the blue staging rings (height, size, distance from the middle).
   rev: the line of LEDs through the 1320 (left end, right end, height). */
const SCENES = {
  land: { aspect: 16 / 9, top: .1, ground: .19, headL: [.215, .365], headR: [.767, .395], bulbs: [.4336, .3459, .302, .2581], ring: [.4858, .0248, .02], rev: [.18, .8175, .8091], fogTop: .34 },
  port: { aspect: 864 / 1872, top: .42, ground: .38, headL: [.20, .46], headR: [.80, .47], bulbs: [.5614, .4983, .4668, .4352], ring: [.5988, .0179, .0554], rev: [.0116, .9847, .7698], fogTop: .22 },
};

/* ---------- picture ---------- */
const VERT = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`;
const FRAG = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 res,scale,centre,headL,headR;uniform vec4 bulbs,beam;uniform vec3 rev,ring;
uniform float w[12],time,smoke,film,ground,fogTop,aspect,fade,fill,ember,spark;
uniform sampler2D ${LIGHTS.map(n => 't_' + n).join(',')},clip,noise;
vec3 lin(sampler2D t,vec2 uv){return pow(texture(t,uv,-.5).rgb,vec3(2.6))*6.;}
vec3 tone(vec3 x){return pow(clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.),vec3(1./2.2));}
float near(vec2 a,vec2 b,float r){vec2 d=(a-b)*vec2(aspect,1.);return exp(-dot(d,d)/(r*r));}
/* the rev line: 46 LEDs filling from the left, and a pulse that runs down it */
float revs(vec2 uv){
  float t=(uv.x-(uv.y-rev.z)/aspect*.27-rev.x)/(rev.y-rev.x),led=(floor(t*46.)+.5)/46.;
  t=mix(t,led,step(abs(uv.y-rev.z),.012));
  float s=(t-spark)/.07;
  return mix(ember,1.,smoothstep(fill+.014,fill-.004,t))+1.5*exp(-s*s*(s>0.?9.:1.));
}
/* staging rings: top half pre-stage, bottom half staged, one pair per lane */
float staging(vec2 uv){
  bool you=uv.x<.5;vec2 b=you?beam.xy:beam.zw,q=(uv-vec2(.5+(you?-ring.z:ring.z),ring.x))*vec2(aspect,1.);
  float h=q.y/ring.y,hard=max(b.x*smoothstep(-.36,-.14,h),b.y*(1.-smoothstep(.14,.36,h))),soft;
  vec2 g=mix(beam.xy,beam.zw,smoothstep(.5-ring.z*.7,.5+ring.z*.7,uv.x));soft=mix(g.y,g.x,smoothstep(-1.6,1.6,h));   /* the glow around them blends */
  return mix(hard,soft,smoothstep(.92,1.08,length(q)/ring.y));
}
void main(){
  vec2 p=gl_FragCoord.xy/res,uv=(p-.5)*scale+centre;
  vec3 c=vec3(0);
  ${LIGHTS.map((n, i) => `if(w[${i}]>.002)c+=lin(t_${n},uv)*w[${i}]${{ rev: '*revs(uv)', stage: '*staging(uv)' }[n] || ''};`).join('\n  ')}
  c=tone(c);
  if(film>0.)c=mix(c,texture(clip,uv).rgb,film);
  /* tire smoke and haze, lit by the same lights */
  vec2 q=uv*vec2(aspect,1.);
  float n=texture(noise,q*vec2(.55,.8)+vec2(time*.010,-time*.006)).r*.6+texture(noise,q*vec2(1.3,1.9)+vec2(-time*.021,-time*.013)).r*.4;
  float up=uv.y-ground;
  float body=smoothstep(-.10,.03,up)*(1.-smoothstep(0.,fogTop*(1.+smoke*.9),up-smoke*.10));
  float a=clamp((smoothstep(.36,.78,n)*(.22+smoke*1.2)+smoke*smoke*.75)*body,0.,.97);
  float still=.55*(1.-film)*(1.-.5*smoke);   /* the headlights leave with the cars */
  vec3 f=vec3(.50,.58,.72)*w[0]*(.030+.17*smoke)*(.6+n);
  f+=vec3(1.,.70,.42)*w[1]*near(uv,headL,.13)*still+vec3(.70,.84,1.)*w[2]*near(uv,headR,.13)*still;
  f+=vec3(1.,.27,.015)*(w[5]*near(uv,vec2(.5,bulbs.x),.17)+w[6]*near(uv,vec2(.5,bulbs.x*.5+bulbs.y*.5),.17)+w[7]*near(uv,vec2(.5,bulbs.y),.17))*mix(.5,.16,smoke);
  f+=vec3(.03,1.,.16)*(w[8]*near(uv,vec2(.47,bulbs.z),.26)+w[9]*near(uv,vec2(.53,bulbs.z),.26))*(.34+smoke*.2);
  f+=vec3(1.,.012,.008)*w[10]*near(uv,vec2(.48,bulbs.w),.3)*.7;
  f*=mix(1.,.25+1.5*n*n*1.6,smoke);
  c=mix(c,tone(f),a);
  /* film grain, hides banding in the dark sky */
  float g=fract(sin(dot(gl_FragCoord.xy+fract(time)*61.,vec2(12.9898,78.233)))*43758.5453)-.5;
  o=vec4((c+g*.022)*fade,1);
}`;

const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
const weight = Object.fromEntries(LIGHTS.map(n => [n, 0]));
const target = { ...weight };
let scene = null, sceneName = '', prog, loc = {}, textures = {}, clipTex, film = 0, filmTo = 0, smoke = 0, smokeTo = 0, quality = 1;
let pan = [0, 0], panTo = [0, 0];
let fill = 0, fillTo = 0, ember = .25, emberTo = .25, spark = -1;
const beam = [0, 0, 0, 0], beamTo = [1, 0, 1, 0];        /* your pre-stage and stage, then the other lane's */

function tex(unit, filter = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE) {
  const t = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  return t;
}
function setup() {
  prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(prog, s);
  }
  gl.linkProgram(prog); gl.useProgram(prog); gl.bindVertexArray(gl.createVertexArray());
  for (const n of ['res', 'scale', 'centre', 'headL', 'headR', 'bulbs', 'w', 'time', 'smoke', 'film', 'ground', 'fogTop', 'aspect', 'fade', 'ring', 'rev', 'beam', 'fill', 'ember', 'spark', 'clip', 'noise', ...LIGHTS.map(n => 't_' + n)]) loc[n] = gl.getUniformLocation(prog, n);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  LIGHTS.forEach((n, i) => gl.uniform1i(loc['t_' + n], i));
  gl.uniform1i(loc.clip, 12); gl.uniform1i(loc.noise, 13);
  /* smoke: tiling cloud noise */
  const N = 256, px = new Uint8Array(N * N), rnd = Float32Array.from({ length: 4096 }, Math.random);
  const at = (x, y, m, s) => rnd[(((y % m + m) % m) * m + ((x % m + m) % m) + s * 577) % 4096];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0, amp = .5;
    for (let k = 0, m = 4; k < 5; k++, m *= 2, amp *= .5) {
      const fx = x / N * m, fy = y / N * m, ix = Math.floor(fx), iy = Math.floor(fy), u = fx - ix, t = fy - iy, a = u * u * (3 - 2 * u), b = t * t * (3 - 2 * t);
      v += amp * ((at(ix, iy, m, k) * (1 - a) + at(ix + 1, iy, m, k) * a) * (1 - b) + (at(ix, iy + 1, m, k) * (1 - a) + at(ix + 1, iy + 1, m, k) * a) * b);
    }
    px[y * N + x] = Math.min(255, v * 262);
  }
  tex(13, gl.LINEAR, gl.REPEAT);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, N, N, 0, gl.RED, gl.UNSIGNED_BYTE, px);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  clipTex = tex(12);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
}

const video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto' });
video.setAttribute('muted', ''); video.setAttribute('playsinline', '');

async function load(name) {
  sceneName = name;
  const pics = await Promise.all(LIGHTS.map(async n => {
    const im = new Image(); im.src = `img/${name}-${n}.webp`; await im.decode(); return im;
  }));
  if (sceneName !== name) return;               /* turned the phone again while loading */
  LIGHTS.forEach((n, i) => {
    if (textures[n]) gl.deleteTexture(textures[n]);
    textures[n] = tex(i);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, pics[i]);
    /* smaller copies for smaller screens, so the fine edges and LEDs don't shimmer */
    gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  });
  scene = SCENES[name];
  if (calm) return;
  /* the whole clip in memory, so it starts at once and rewinds on any host */
  const clip = await fetch(`img/${name}-launch.mp4`).then(r => r.ok ? r.blob() : null).catch(() => null);
  if (!clip || sceneName !== name) return;      /* without it the run still works, in lights and smoke */
  if (video.src) URL.revokeObjectURL(video.src);
  video.src = URL.createObjectURL(clip); video.load(); prime();
}
/* phones only fetch a clip once it has played, so start it and stop on the first frame */
const prime = () => { if (!calm && video.readyState < 3) video.play().then(() => { if (state !== 'launch') { video.pause(); video.currentTime = 0; } }).catch(() => {}); };
const wanted = () => stage.clientWidth / stage.clientHeight < .9 ? 'port' : 'land';

function resize() {
  const w = stage.clientWidth, h = stage.clientHeight, cap = w > h ? 1920 : 1080;
  const k = Math.min(devicePixelRatio || 1, cap / w, 2) * quality;
  const W = Math.round(w * k), H = Math.round(h * k);
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
}

/* ---------- lights ---------- */
const MOODS = {
  dark:   {},
  idle:   { key: 1, headL: 1, headR: 1, sign: 1, stage: 1, rev: .62 },
  staged: { key: .42, headL: .9, headR: .9, sign: .42, stage: 1.1, rev: 1.05 },
  green:  { key: .55, headL: 1, headR: 1, sign: .7, greenL: 1, greenR: 1, rev: 1.15 },   /* the launch clip was rendered with these */
  foul:   { key: .14, headL: .45, headR: .7, sign: .16, red: 1.25, rev: .5 },
};
const mood = (name, more) => { for (const n of LIGHTS) target[n] = 0; Object.assign(target, MOODS[name], more); };
mood('dark');

let born = 0;
function opening(t) {      /* the strip powers up, bank by bank */
  if (calm) { mood('idle'); return true; }
  const on = (at, cut) => t > at && !(cut && t > at + .09 && t < at + .2) ? 1 : 0;
  target.key = on(.25, true) * (t > .25 ? 1 : 0);
  target.headL = on(.95); target.headR = on(1.2); target.stage = on(1.35); target.sign = on(1.6, true);
  target.rev = on(1.7) * .9; fillTo = fill = Math.min(1, Math.max(0, (t - 1.75) / .7) ** 1.6);      /* the rev line sweeps once, like a gauge at start-up */
  return t > 2.6;
}

/* ---------- the run ---------- */
let state = 'idle', opened = false, tree = null, stagedAt = 0, greenAt = 0, slipAt = 0, foulAt = 0, quietAt = 0, lastT = 0, clock = 0;
const setState = s => { state = s; stage.dataset.state = s; };
const label = s => { $('golabel').textContent = s; };
const show3 = v => (v < 0 ? '\u2212' : '') + Math.abs(v).toFixed(3);
let best = null; try { const b = parseFloat(localStorage.getItem('1320r-best')); if (b >= 0) best = b; } catch {}

function press(at) {
  if (state !== 'idle' && state !== 'slip') return;
  opened = true;
  const a1 = at + 1000 + Math.random() * 900;
  tree = { a1, a2: a1 + 500, a3: a1 + 1000, green: a1 + 1500, them: .045 + (Math.random() + Math.random()) * .05 };
  greenAt = 0; stagedAt = at; mood('staged'); smokeTo = .12; filmTo = 0;
  setState('staged'); label('Keep holding');
  $('hint').textContent = 'Let go when the light turns green.';
  Engine.stage(); prime();
}
function release(at) {
  if (state === 'staged') return abort('You let go before the tree dropped. Keep holding until it turns green.');
  if (state === 'tree' || (state === 'green' && !greenAt)) return finish((at - tree.green) / 1000);
  if (state === 'green') finish(Math.max(0, (at - greenAt) / 1000));
}
function abort(why) {
  tree = null; mood('idle'); smokeTo = 0; Engine.stop();
  setState('idle'); label('Hold to stage'); $('hint').textContent = why || 'Let go when the light turns green.';
  words(false);
}
function finish(rt) {
  rt = Math.round(rt * 1000) / 1000;
  tree.rt = rt;
  if (rt < 0) { mood('foul'); foulAt = performance.now(); setState('launch'); Engine.stop(); Engine.beep(220, .32); slipAt = foulAt + 1100; return; }
  if (best === null || rt < best) { best = rt; try { localStorage.setItem('1320r-best', rt); } catch {} }
  setState('launch'); mood('green'); Engine.launch();
  if (!calm) { video.currentTime = 0; const run = tree; video.play().then(() => { if (tree === run && state === 'launch') filmTo = film = 1; }).catch(() => {}); }
  smokeTo = .3;
  slipAt = performance.now() + (calm ? 500 : 1450);
}
function words(result) {
  for (const id of ['rt', 'verdict', 'slip']) $(id).hidden = !result;
  document.querySelector('h1').hidden = result; document.querySelector('.line').hidden = result;
}
function slip() {
  const { rt, them } = tree, foul = rt < 0, gap = Math.abs(rt - them).toFixed(3);
  let v;
  if (foul) v = `Red light. You left ${Math.abs(rt).toFixed(3)} seconds early.`;
  else {
    const how = rt < .03 ? 'Deadly light.' : rt < .08 ? 'Strong light.' : rt < .16 ? 'Good light.' : rt < .35 ? 'Slow light.' : 'Asleep at the tree.';
    v = `${how} ` + (rt === them ? 'Dead even with the other lane.' : rt < them ? `You left ${gap} before the other lane.` : `The other lane left ${gap} sooner.`);
  }
  $('rt').textContent = show3(rt); $('verdict').textContent = v;
  $('you').textContent = foul ? 'Red' : show3(rt); $('them').textContent = show3(them); $('best').textContent = best === null ? 'None yet' : show3(best);
  $('status').textContent = `Reaction time ${show3(rt)}. ${v}`;
  $('hint').textContent = foul || rt > .16 ? 'Green comes half a second after the last amber.' : '1320 Revolution. Coming soon.';
  stage.dataset.foul = foul; words(true);
  setState('slip'); label('Hold to run it again');
  mood('idle'); filmTo = 0; smoke = foul ? smoke : Math.max(smoke, calm ? 0 : .95); smokeTo = 0;
}

/* ---------- every frame ---------- */
let slow = 0, frames = 0, skip = false;
function frame(now) {
  requestAnimationFrame(frame);
  const busy = state !== 'idle' && state !== 'slip';
  const dt = Math.min(.1, (now - lastT) / 1000 || 0);
  if (!busy && opened && smoke < .02 && (skip = !skip)) return;      /* idle needs half the frames */
  lastT = now;
  if (!scene) return;
  if (!born) born = now;
  if (!opened && opening((now - born) / 1000)) { opened = true; if (state === 'idle') mood('idle'); }
  if (!calm) clock += dt;

  if (state === 'staged' && now >= tree.a1) { setState('tree'); label('Wait for green'); }
  if (state === 'tree') {
    const lit = now >= tree.a3 ? 'a3' : now >= tree.a2 ? 'a2' : 'a1';
    if (now >= tree.green) { greenAt = now; setState('green'); label('Let go'); mood('green'); Engine.beep(980, .24); }
    else if (!target[lit]) { mood('staged', { [lit]: 1 }); Engine.beep(580, .11); }
  }
  if (state === 'green' && now - greenAt > 2500) finish((now - greenAt) / 1000);
  if (state === 'launch') {
    if (foulAt && tree.rt < 0 && now >= tree.green) target.greenR = 1;
    else if (!calm && tree.rt >= 0 && slipAt - now < 750) smokeTo = 1;      /* the tires' smoke rolls in behind the cars */
    if (now >= slipAt) slip();
  }
  const resting = state === 'idle' || state === 'slip';
  /* while nobody is racing the ambers drop softly, over and over, so the tree catches the eye */
  if (opened && resting) {
    const at = clock % 4.2, b = i => calm ? .45 : .10 + .75 * Math.exp(-(((at - .7 - i * .6) / .36) ** 2));
    const clear = 1 - Math.min(1, smoke * 1.2);       /* and stay low until the smoke lifts */
    target.a1 = b(0) * clear; target.a2 = b(1) * clear; target.a3 = b(2) * clear;
  }
  /* the rev line: a full bar at rest, a live gauge while you hold, the shift light on green */
  if (resting) {
    if (opened) fillTo = 1;
    emberTo = .25; spark = calm || !opened ? -1 : ((clock % 4.2) - 2.5) / .95;
    spark = spark < 0 ? -1 : spark ** 1.5 * 1.2 - .1;
  } else {
    const t = (now - stagedAt) / 1000, drop = state !== 'tree' ? 0 : now >= tree.a3 ? .30 : now >= tree.a2 ? .20 : .10;
    emberTo = .05; spark = -1;
    fillTo = state === 'green' || (state === 'launch' && tree.rt >= 0) ? 1 : state === 'launch' ? 0
      : .16 + .38 * (1 - Math.exp(-Math.max(0, t - .25) * 3.2)) + drop + (calm || t < 1 ? 0 : Math.sin(t * 41) * .012);
  }
  const roll = 1 - Math.exp(-dt * 16);
  fill += (fillTo - fill) * roll; ember += (emberTo - ember) * roll;
  /* both cars wait in the first beam; holding rolls yours into the second, then the other lane follows */
  const inBoth = (state === 'staged' || state === 'tree'), held = now - stagedAt;
  beamTo[1] = inBoth && held > 260 ? 1 : 0; beamTo[3] = inBoth && held > 680 ? 1 : 0;
  for (let i = 0; i < 4; i++) beam[i] += (beamTo[i] - beam[i]) * (1 - Math.exp(-dt / .03));
  for (const n of LIGHTS) { const up = target[n] > weight[n]; weight[n] += (target[n] - weight[n]) * (1 - Math.exp(-dt / (calm ? .15 : up ? .025 : .07))); }
  film = filmTo ? 1 : Math.max(0, film - dt / .5);
  smoke += (smokeTo - smoke) * (1 - Math.exp(-dt / (smokeTo < smoke ? 1.5 : state === 'launch' ? .3 : .55)));
  for (const i of [0, 1]) pan[i] += (panTo[i] - pan[i]) * (1 - Math.exp(-dt / .5));

  /* keep it smooth on slower machines */
  if (busy || smoke > .02) { if (dt > .024) slow++; if (++frames === 50) { if (slow > 30 && quality > .6) { quality *= .75; resize(); } slow = frames = 0; } }

  draw();
}
function draw() {
  if (film > 0 && video.readyState >= 2) { gl.activeTexture(gl.TEXTURE12); gl.bindTexture(gl.TEXTURE_2D, clipTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video); }
  const view = canvas.width / canvas.height, zoom = calm ? 1 : .985;
  const sx = Math.min(1, view / scene.aspect), sy = Math.min(1, scene.aspect / view), cut = 1 - sy;
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.uniform2f(loc.res, canvas.width, canvas.height);
  gl.uniform2f(loc.scale, sx * zoom, sy * zoom);
  gl.uniform2f(loc.centre, .5 + pan[0] * .006, 1 - sy / 2 - cut * scene.top + pan[1] * .006);
  gl.uniform2fv(loc.headL, scene.headL); gl.uniform2fv(loc.headR, scene.headR); gl.uniform4fv(loc.bulbs, scene.bulbs);
  gl.uniform3fv(loc.ring, scene.ring); gl.uniform3fv(loc.rev, scene.rev); gl.uniform4fv(loc.beam, beam);
  gl.uniform1f(loc.fill, fill); gl.uniform1f(loc.ember, ember); gl.uniform1f(loc.spark, spark);
  gl.uniform1fv(loc.w, LIGHTS.map(n => weight[n]));
  gl.uniform1f(loc.time, clock); gl.uniform1f(loc.smoke, smoke); gl.uniform1f(loc.film, film); gl.uniform1f(loc.fade, 1);
  gl.uniform1f(loc.ground, scene.ground); gl.uniform1f(loc.fogTop, scene.fogTop); gl.uniform1f(loc.aspect, scene.aspect);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

/* ---------- sound: the game's recorded V8, looped at seven engine speeds ---------- */
const Engine = (() => {
  const RPM = [996, 1448, 1998, 2650, 3347, 4099, 4851];
  let ctx, out, tone, pan, loops, loading, on = true, rpm = 996, plan = null, timer = 0;
  try { on = localStorage.getItem('1320r-sound') !== 'off'; } catch {}
  async function wake() {
    if (!on) return;
    if (!ctx) {
      const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
      ctx = new A(); out = ctx.createGain(); out.gain.value = 0; tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 900;
      pan = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
      const squash = ctx.createDynamicsCompressor(); tone.connect(out).connect(pan).connect(squash).connect(ctx.destination);
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    if (!loading) loading = Promise.all(RPM.map(async r => ctx.decodeAudioData(await (await fetch(`sound/zl1_${r}.wav`)).arrayBuffer()))).then(bufs => {
      loops = bufs.map(b => { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0; s.connect(g).connect(tone); s.start(); return { s, g }; });
    }).catch(() => { loading = null; });
    await loading;
  }
  function mix(shift) {
    if (!loops) return;
    let i = 0; while (i < RPM.length - 2 && rpm > RPM[i + 1]) i++;
    const x = Math.min(1, Math.max(0, Math.log(rpm / RPM[i]) / Math.log(RPM[i + 1] / RPM[i]))), t = ctx.currentTime;
    loops.forEach(({ s, g }, k) => {
      const v = k === i ? Math.cos(x * Math.PI / 2) : k === i + 1 ? Math.sin(x * Math.PI / 2) : 0;
      g.gain.setTargetAtTime(v, t, .02); s.playbackRate.setTargetAtTime(Math.min(2, Math.max(.6, rpm / RPM[k])) * shift, t, .02);
    });
  }
  function run(fn) {
    plan = fn; const t0 = performance.now(); clearInterval(timer);
    timer = setInterval(() => { if (!loops) return; const t = (performance.now() - t0) / 1000; if (plan(t) === false) { clearInterval(timer); out.gain.setTargetAtTime(0, ctx.currentTime, .12); } }, 25);
  }
  const set = (vol, cut, side = 0) => { const t = ctx.currentTime; out.gain.setTargetAtTime(vol, t, .05); tone.frequency.setTargetAtTime(cut, t, .06); if (pan.pan) pan.pan.setTargetAtTime(side, t, .06); };
  return {
    get on() { return on; },
    toggle() { on = !on; try { localStorage.setItem('1320r-sound', on ? 'on' : 'off'); } catch {} if (on) wake(); else if (ctx) { out.gain.setTargetAtTime(0, ctx.currentTime, .03); clearInterval(timer); } },
    wake,
    stage() { if (!on) return; wake(); run(t => { const hold = 3500 + (t > 1 ? Math.sin(t * 41) * 130 : 0); rpm = 1050 + (hold - 1050) * (1 - Math.exp(-Math.max(0, t - .25) * 3.2)); set(.42, 900 + rpm * .55); mix(1); }); },
    launch() { if (!on) return; wake(); const r0 = Math.max(rpm, 3300); run(t => {
      if (t > 3) return false;
      const by = 1 / (1 + Math.exp(-(t - .95) * 9));                        /* 0 coming at you, 1 gone past */
      rpm = t < 1.15 ? r0 + (6300 - r0) * Math.min(1, t / 1.05) : 4300 + (t - 1.15) * 900;
      set(.62 * (1 - by * .97) + .25 * Math.exp(-((t - .9) ** 2) / .03), 9000 - by * 7600, -.7 * by); mix(1.05 - by * .2);
    }); },
    stop() { if (!on || !ctx) return; run(t => { rpm = Math.max(900, rpm * .965); set(.36 * Math.exp(-t * 2.2), 1400); mix(1); return t < 1.6; }); },
    beep(hz, len) {
      if (!on || !ctx || ctx.state !== 'running') return;
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime; o.frequency.value = hz;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.16, t + .005); g.gain.setValueAtTime(.16, t + len - .03); g.gain.linearRampToValueAtTime(0, t + len);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len);
    },
  };
})();
const soundLabel = () => { sound.textContent = Engine.on ? 'Sound on' : 'Sound off'; sound.setAttribute('aria-pressed', Engine.on); };
soundLabel();

/* ---------- hands ---------- */
let finger = null, key = null;
stage.addEventListener('pointerdown', e => {
  if (e.button || finger !== null || e.target.closest('#sound, #download')) return;
  finger = e.pointerId; try { stage.setPointerCapture(finger); } catch {}
  press(performance.now());
});
const lift = e => { if (e.pointerId !== finger) return; finger = null; if (e.type === 'pointercancel') { if (state === 'staged' || state === 'tree' || state === 'green') abort(); } else release(e.timeStamp || performance.now()); };
stage.addEventListener('pointerup', lift); stage.addEventListener('pointercancel', lift);
stage.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => {
  if ((e.key !== ' ' && e.key !== 'Enter') || e.target === sound || e.target.id === 'download') return;
  e.preventDefault(); if (e.repeat || key) return; key = e.key; press(performance.now());
});
addEventListener('keyup', e => { if (e.key !== key) return; e.preventDefault(); key = null; release(e.timeStamp || performance.now()); });
/* screen readers send a click with no press: first one stages, second one launches */
go.addEventListener('click', e => { if (e.detail || e.pointerType) return; const t = performance.now(); if (state === 'idle' || state === 'slip') press(t); else release(t); });
const drop = () => { finger = key = null; if (state === 'staged' || state === 'tree' || state === 'green') abort(); };
addEventListener('blur', drop); document.addEventListener('visibilitychange', () => { if (document.hidden) drop(); });
sound.addEventListener('click', () => { Engine.toggle(); soundLabel(); });
addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && !calm) panTo = [(e.clientX / innerWidth - .5) * 2, (.5 - e.clientY / innerHeight) * 2]; }, { passive: true });

/* ---------- start ---------- */
const still = () => { canvas.remove(); document.querySelector('.do').hidden = sound.hidden = true; const im = Object.assign(new Image(), { className: 'still', alt: '', src: `img/${wanted() === 'port' ? 'still-tall' : 'still'}.jpg` }); stage.prepend(im); };
if (!gl) still();
else {
  try {
    setup(); resize();
    load(wanted()).catch(still);
    new ResizeObserver(() => { resize(); if (wanted() !== sceneName && state !== 'launch') load(wanted()).catch(() => {}); }).observe(stage);
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); still(); });
    requestAnimationFrame(frame);
  } catch (err) { console.error(err); still(); }
}
}
