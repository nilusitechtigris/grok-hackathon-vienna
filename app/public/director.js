import { beats } from './film.js';
import { createVoice } from './voice.js';

const $ = (id) => document.getElementById(id);
const W = 1920, VH = 1080;
const EASE = 'cubic-bezier(0.77,0,0.175,1)';
const EASE_OUT = 'cubic-bezier(0.16,1,0.3,1)';
const stage = $('stage'), sky = $('sky'), rig = $('rig'), world = $('world'), cursor = $('cursor');
const box = (n) => $('box-' + n);
const iframe = (n) => $('f-' + n);
const FRAMES = ['main', 'ana', 'phone', 'wei'];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const params = new URLSearchParams(location.search);
const theme = params.get('theme');
if (theme) document.documentElement.dataset.theme = theme;
const themeQ = theme ? `&theme=${encodeURIComponent(theme)}` : '';

let token = 0, paused = false, cam = { s: 1, tx: 0, ty: 0 }, drift = null;
let cur = { x: 960, y: 640 }, capReadyAt = 0, room = '', audio = null, joinPath = '/join';
const voice = createVoice();
window.filmLog = [];
const log = (...a) => { window.filmLog.push(a.join(' ')); console.info('[film]', ...a); };

class Cancel extends Error {}
class Skip extends Error {}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function tick() {
  const t = token;
  while (paused) await sleep(100);
  if (t !== token) throw new Cancel();
}
async function pause(ms) {
  const end = performance.now() + ms;
  while (performance.now() < end) { await tick(); await sleep(Math.max(0, Math.min(100, end - performance.now()))); }
  await tick();
}

function fit() {
  const k = Math.min(innerWidth / 1920, innerHeight / 1080);
  stage.style.transform = `translate(${(innerWidth - 1920 * k) / 2}px, ${(innerHeight - 1080 * k) / 2}px) scale(${k})`;
}
addEventListener('resize', fit); fit();

// Stars: one deterministic field, painted once. The slow drift is CSS.
function paintStars() {
  const c = $('stars'), g = c.getContext('2d');
  let a = 20261218;
  const rnd = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  g.clearRect(0, 0, c.width, c.height);
  for (let i = 0; i < 420; i++) {
    const x = rnd() * c.width, y = Math.pow(rnd(), 1.35) * c.height * 0.86, k = rnd(), r = 0.35 + k * k * k * 1.25, al = 0.2 + rnd() * 0.55;
    g.fillStyle = `rgba(${k > 0.85 ? '190,210,255' : '233,237,248'},${al})`;
    g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill();
    if (r > 1.2) { g.fillStyle = 'rgba(160,190,255,.12)'; g.beginPath(); g.arc(x, y, r * 3.2, 0, 6.2832); g.fill(); }
  }
}
paintStars();

const win = (n) => { try { return iframe(n).contentWindow; } catch { return null; } };
// The director reads the room through its own read-only stream, so waits never depend on a frame having painted.
let feed = null, fed;
function watch(r) {
  feed?.close(); fed = undefined;
  feed = new EventSource(`/stream?room=${r}&mirror=1`);
  feed.onmessage = (m) => { try { fed = JSON.parse(m.data).state; } catch { /* keep the last state */ } };
}
const stateOf = () => fed;

// Camera: one transform on #world, eased with the Web Animations API. The sky follows at a fraction.
const tf = (c) => `translate(${c.tx}px, ${c.ty}px) scale(${c.s})`;
const skyTf = (c) => `translate(${c.tx * 0.03}px, ${c.ty * 0.03}px) scale(${1 + (c.s - 1) * 0.08})`;
function readCam() {
  const m = new DOMMatrix(getComputedStyle(world).transform);
  return { s: m.a, tx: m.e, ty: m.f };
}
function stopDrift() {
  if (!drift) return;
  const c = readCam(); drift.cancel(); drift = null;
  world.style.transform = tf(c); cam = c;
}
function clampCam(s, cx, cy) {
  const sc = Math.min(s, 1.8);
  const tx = Math.min(0, Math.max(W - sc * W, W / 2 - sc * cx));
  const ty = Math.min(0, Math.max(VH - sc * VH, VH / 2 - sc * cy));
  return { s: sc, tx, ty };
}
async function camTo(t, ms = 1050) {
  stopDrift();
  const from = readCam();
  if (Math.abs(from.s - t.s) + Math.abs(from.tx - t.tx) + Math.abs(from.ty - t.ty) < 1) return;
  const opts = { duration: ms, easing: EASE, fill: 'forwards' };
  const a = world.animate([{ transform: tf(from) }, { transform: tf(t) }], opts);
  const b = sky.animate([{ transform: skyTf(from) }, { transform: skyTf(t) }], opts);
  stage.classList.toggle('zoomed', t.s > 1.12);
  await a.finished;
  world.style.transform = tf(t); sky.style.transform = skyTf(t); a.cancel(); b.cancel(); cam = t;
}
async function wide() {
  await camTo({ s: 1, tx: 0, ty: 0 }, 1100);
  if (calm) return;
  const to = { s: 1.03, tx: -28, ty: -16 };
  drift = world.animate([{ transform: tf(cam) }, { transform: tf(to) }], { duration: 16000, easing: 'ease-in-out', direction: 'alternate', iterations: Infinity });
}
// Same framing for the attack and the second, silent time: the board plus the phone in the corner.
const shot = () => camTo(clampCam(1.08, 960, 512), 1100);

const slot = { main: 'main', ana: 'main', phone: 'right', wei: 'right' };
function show(name) {
  for (const n of FRAMES) if (n !== name && slot[n] === slot[name]) box(n).classList.add('hidden');
  box(name).classList.remove('hidden');
}
const hide = (name) => box(name).classList.add('hidden');

async function findEl(name, dir, timeout = 8000) {
  const end = performance.now() + timeout;
  show(name);
  const sel = `[data-dir="${String(dir).replace(/"/g, '')}"]`;
  for (;;) {
    await tick();
    const el = win(name)?.document?.querySelector(sel);
    if (el) return el;
    if (performance.now() > end) { log('MISSING target', name, dir, '- skipping'); throw new Skip(); }
    await sleep(100);
  }
}
function resolveDir(spec) {
  try {
    const d = typeof spec === 'function' ? spec(stateOf()) : spec;
    if (d && !String(d).includes('undefined')) return d;
  } catch { /* state not there yet */ }
  log('MISSING target name - skipping');
  throw new Skip();
}

function worldPoint(name, el) {
  el.scrollIntoView({ block: 'center', inline: 'center' });
  const r = el.getBoundingClientRect(), b = box(name);
  return { x: b.offsetLeft + r.left + r.width / 2, y: b.offsetTop + r.top + r.height / 2 };
}
const toCanvas = (p) => ({ x: cam.tx + cam.s * p.x, y: cam.ty + cam.s * p.y });

async function focus(name, dirSpec, scale = 1.5, hold = 1000, timeout) {
  const el = await findEl(name, resolveDir(dirSpec), timeout);
  const p = worldPoint(name, el);
  await camTo(clampCam(scale, p.x, p.y));
  await pause(Math.max(hold, 1000));
  return el;
}

function tickSound() {
  if (!audio) return;
  const o = audio.createOscillator(), g = audio.createGain();
  o.frequency.value = 1400;
  g.gain.setValueAtTime(0.06, audio.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.05);
  o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + 0.06);
}

// Cursor glides on a gentle curve, 400-1200 ms by distance, ease-out.
function glide(to) {
  const from = { ...cur }, d = Math.hypot(to.x - from.x, to.y - from.y);
  const ms = Math.min(1200, Math.max(400, d * 0.9));
  const bow = Math.min(120, d * 0.12), nx = -(to.y - from.y) / (d || 1), ny = (to.x - from.x) / (d || 1);
  const c = { x: (from.x + to.x) / 2 + nx * bow, y: (from.y + to.y) / 2 + ny * bow };
  const t0 = performance.now();
  return new Promise((res) => {
    const step = (now) => {
      const u = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - u, 3), v = 1 - e;
      cur = { x: v * v * from.x + 2 * v * e * c.x + e * e * to.x, y: v * v * from.y + 2 * v * e * c.y + e * e * to.y };
      cursor.style.transform = `translate(${cur.x}px, ${cur.y}px)`;
      u < 1 ? requestAnimationFrame(step) : res();
    };
    requestAnimationFrame(step);
  });
}

async function click(name, dirSpec, scale, keep, optional) {
  const dir = resolveDir(dirSpec), wait = optional ? 3000 : undefined;
  if (!keep) await focus(name, dir, scale, 800, wait);
  const el = await findEl(name, dir, wait);
  const target = toCanvas(worldPoint(name, el));
  cursor.style.opacity = 1;
  await glide(target);
  await pause(250);
  cursor.classList.add('press'); tickSound();
  const rp = document.createElement('div');
  rp.className = 'ripple'; rp.style.left = target.x + 'px'; rp.style.top = target.y + 'px';
  $('ripple-layer').append(rp);
  rp.animate([{ transform: 'scale(.3)', opacity: 0.9 }, { transform: 'scale(2.2)', opacity: 0 }], { duration: 600, easing: 'ease-out' }).finished.then(() => rp.remove());
  el.animate([{ transform: 'scale(1)' }, { transform: 'scale(.97)' }, { transform: 'scale(1)' }], { duration: 180 });
  await sleep(110);
  el.click();
  log('click', name, dir);
  await sleep(140); cursor.classList.remove('press');
  await pause(900);
  cursor.style.opacity = 0;
}

// Steps wait on state, never on fixed sleeps. A timeout logs and continues.
function waitFor(label, pred, timeout) {
  const t0 = performance.now();
  log('waiting for', label);
  return new Promise((resolve, reject) => {
    const check = async () => {
      try { await tick(); } catch (e) { return reject(e); }
      let ok = false;
      try { const s = stateOf(); ok = !!s && pred(s); } catch { ok = false; }
      if (ok) { log('ok', label, Math.round(performance.now() - t0) + 'ms'); resolve(); }
      else if (performance.now() - t0 > timeout) { log('TIMEOUT', label, '- continuing'); resolve(); }
      else setTimeout(check, 120);
    };
    check();
  });
}

// About 20 characters per second: the next caption waits for the last one to be read, at most 1.3 s.
async function caption(text) {
  const left = Math.min(1300, capReadyAt - performance.now());
  if (left > 0) await pause(left);
  const c = $('caption');
  c.style.opacity = 0; await sleep(200);
  c.textContent = text || ''; c.style.opacity = text ? 1 : 0;
  capReadyAt = performance.now() + (text ? text.length * 50 + 200 : 0);
}
function note(text, ms) {
  const n = $('note'); n.textContent = text; n.style.opacity = 1;
  setTimeout(() => { if (n.textContent === text) n.style.opacity = 0; }, ms);
}

const urls = {
  main: () => `/?room=${room}&as=you&film=1${themeQ}`,
  phone: () => `/phone?room=${room}&as=you&film=1${themeQ}`,
  ana: () => `${joinPath}?room=${room}&as=ana&device=desktop&film=1${themeQ}`,
  wei: () => `${joinPath}?room=${room}&as=wei&device=phone&mirror=1&film=1${themeQ}`,
};

async function boot() {
  log('boot room', room);
  joinPath = (await fetch('/join').then((r) => r.ok).catch(() => false)) ? '/join' : '/join.html';
  await fetch(`/reset?room=${room}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  watch(room);
  iframe('main').src = urls.main();
  iframe('phone').src = urls.phone();
  log('waiting for the first state');
  await waitFor('first state', (s) => !!s.room, 20000);
}

async function open(name) {
  iframe(name).src = urls[name]();
  show(name);
  await pause(1200);
}

const fill = (t) => {
  const s = stateOf() || {};
  return t.replace('{checked}', s.checked ?? 0).replace('{blocked}', s.blocked ?? 0)
    .replace('{nodes}', s.graph?.nodes?.length ?? 0).replace('{edges}', s.graph?.edges?.length ?? 0)
    .replace('{seeded}', s.graph?.nodes?.filter((n) => n.seeded).length ?? 0);
};
async function end(cards) {
  cursor.style.opacity = 0;
  await rig.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 900, easing: 'ease-in' }).finished;
  rig.style.opacity = 0;
  stage.classList.add('ending');
  const e = $('end'); e.classList.add('on');
  const mark = await fetch('/once-mark.svg').then((r) => r.text()).catch(() => '');
  for (const [i, c] of cards.entries()) {
    const inner = document.createElement('div'); inner.className = 'inner';
    if (c.kind === 'claim') inner.innerHTML = `<div class="mark">${mark}</div><div class="big"></div><div class="word">Once</div>`;
    else if (c.kind === 'line') inner.innerHTML = '<div class="big"></div>';
    else inner.innerHTML = '<div class="fine"></div>';
    if (c.text) inner.querySelector('.big').textContent = c.text;
    else for (const l of c.lines) { const p = document.createElement('p'); p.textContent = fill(l); inner.querySelector('.fine').append(p); }
    inner.style.opacity = 0; e.replaceChildren(inner);
    await sleep(30); inner.style.opacity = 1;
    await pause(c.ms);
    if (i < cards.length - 1) { inner.style.opacity = 0; await sleep(350); }
  }
}

async function wipe() {
  const w = $('wipe'); w.style.opacity = 1;
  await w.animate([{ transform: 'translateX(-2600px)' }, { transform: 'translateX(1920px)' }], { duration: 1200, easing: EASE }).finished;
  w.style.opacity = 0;
}

// The board's window APIs: onceView(name) switches the centre view, onceGraph.replay(ms) redraws the memory.
async function handle(name, key, timeout = 6000) {
  const end = performance.now() + timeout;
  for (;;) {
    await tick();
    const w = win(name), h = key === 'onceView' ? w?.onceView : w?.onceGraph?.replay && w.onceGraph;
    if (h) return h;
    if (performance.now() > end) { log('MISSING window api', name, key, '- skipping'); throw new Skip(); }
    await sleep(100);
  }
}
async function view(name, which) {
  const fn = await handle(name, 'onceView');
  fn(which);
  log('view', which);
  await pause(900);
}
async function replay(name, ms, scale) {
  const graph = await handle(name, 'onceGraph');
  const b = box(name);
  const push = camTo(clampCam(scale, b.offsetLeft + b.offsetWidth / 2, b.offsetTop + b.offsetHeight / 2), ms);
  const run = Promise.resolve(graph.replay(ms)).catch(() => {});
  await Promise.all([push, Promise.race([run, sleep(ms + 4000)])]);
  log('replay done');
}

async function runStep(st) {
  switch (st.do) {
    case 'title': { const t = $('title'); t.innerHTML = '<div class="big"></div>'; t.firstChild.textContent = st.text; t.classList.add('on'); await pause(st.ms); break; }
    case 'boot': await boot(); break;
    case 'reveal': {
      $('title').classList.remove('on');
      const a = rig.animate([{ opacity: 0, transform: 'translateY(72px) scale(.985)' }, { opacity: 1, transform: 'none' }], { duration: 1500, easing: EASE_OUT, fill: 'forwards' });
      await a.finished; rig.style.opacity = 1; a.cancel();
      break;
    }
    case 'note': note(st.text, st.ms); break;
    case 'caption': await caption(st.text); break;
    case 'wait': await waitFor(st.label, st.until, st.timeout); break;
    case 'focus': await focus(st.frame, st.dir, st.scale, st.hold, st.optional ? 3000 : undefined); break;
    case 'focusEach': {
      let dirs = [];
      try { dirs = st.list(stateOf()); } catch { log('focusEach list unavailable'); }
      for (const d of dirs) await focus(st.frame, d, st.scale, st.hold);
      break;
    }
    case 'wide': await wide(); break;
    case 'shot': await shot(); break;
    case 'click': await click(st.frame, st.dir, st.scale, st.keep, st.optional); break;
    case 'open': await open(st.frame); break;
    case 'show': show(st.frame); break;
    case 'hide': hide(st.frame); break;
    case 'view': await view(st.frame, st.name); break;
    case 'replay': await replay(st.frame, st.ms, st.scale); break;
    case 'hold': await pause(st.ms); break;
    case 'wipe': await wipe(); break;
    case 'end': await end(st.cards); break;
    default: log('unknown step', st.do);
  }
}

async function run() {
  const my = ++token; paused = false; voice.stop();
  for (const e of [$('title'), $('end')]) { e.classList.remove('on'); e.replaceChildren(); }
  stage.classList.remove('ending');
  for (const n of FRAMES) { iframe(n).src = 'about:blank'; box(n).classList.add('hidden'); }
  box('main').classList.remove('hidden');
  rig.getAnimations().forEach((a) => a.cancel()); rig.style.opacity = 0;
  stage.classList.remove('zoomed'); stopDrift(); cam = { s: 1, tx: 0, ty: 0 }; world.style.transform = tf(cam); sky.style.transform = skyTf(cam); cursor.style.opacity = 0;
  $('caption').textContent = ''; $('note').style.opacity = 0; capReadyAt = 0;
  const counter = Number(localStorage.getItem('filmCounter') || 0) + 1;
  localStorage.setItem('filmCounter', counter);
  room = `film-${counter}`;
  try {
    for (const beat of beats) {
      await voice.wait();
      if (my !== token) throw new Cancel();
      log('beat', beat.id);
      if (beat.id !== 'title') voice.say(beat.id);
      try {
        for (const st of beat.steps) {
          if (my !== token) throw new Cancel();
          try { await runStep(st); } catch (e) { if (!(e instanceof Skip && st.optional)) throw e; log('optional step skipped', st.do); }
        }
      } catch (e) { if (!(e instanceof Skip)) throw e; log('beat skipped', beat.id); }
    }
    log('film done');
  } catch (e) {
    if (!(e instanceof Cancel) || my === token) console.error(e);
  }
}

// Room clock from the newest event time; the tag comes from state.mode.
setInterval(() => {
  const s = stateOf(); if (!s) return;
  let t = 0;
  const see = (iso) => { const v = Date.parse(iso); if (v > t) t = v; };
  s.inbox?.forEach((e) => see(e.receivedAt));
  Object.values(s.timeline ?? {}).forEach((l) => l.forEach((e) => see(e.at)));
  if (t) $('clock').textContent = new Date(t).toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Vienna' });
  $('mode').textContent = s.mode === 'replay' ? 'Scripted run · same event stream a real agent uses' : 'Live run';
}, 250);

$('go').addEventListener('click', () => { audio = new AudioContext(); $('start').classList.add('gone'); run(); });
addEventListener('keydown', (e) => {
  if (!$('start').classList.contains('gone')) return;
  if (e.code === 'Space') { e.preventDefault(); paused = !paused; document.getAnimations().forEach((a) => (paused ? a.pause() : a.play())); paused ? voice.pause() : voice.resume(); }
  else if (e.key === 'r' || e.key === 'R') run();
  else if (e.key === 'f' || e.key === 'F') document.documentElement.requestFullscreen?.();
});
