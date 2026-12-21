// Aurora Mail Runner — boot, game states and the frame loop. States: title
// (missions over a live fjord backdrop), flying, paused, handbook, debrief.
// A ?shot=1..4 URL poses the plane for the maker's screenshots.

import { MISSIONS, fjordCentreX } from './world.js';
import { newSortie, stepFlight, dropParcel } from './flight.js';
import { renderScene, spawnBurst } from './render3d.js';
import { drawHud, drawToasts } from './hud.js';
import { drawTitle, drawHelp, drawPause, drawDebrief, missionCardRects } from './screens.js';
import { Input } from './input.js';
import { SoundDeck } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const sound = new SoundDeck();

let W = 1280, H = 720;
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

// Best score per mission, kept between visits.
const BEST_KEY = 'aurora-mail-runner-best';
let best = {};
try {
  const parsed = JSON.parse(localStorage.getItem(BEST_KEY) || '{}');
  // A hand-edited or corrupted value must not break the title screen:
  // only a plain object of scores is trusted.
  best = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
} catch { best = {}; }
function saveBest(missionId, score) {
  if (score <= (best[missionId] || 0)) return false;
  best[missionId] = score;
  try { localStorage.setItem(BEST_KEY, JSON.stringify(best)); } catch { /* private mode */ }
  return true;
}

// Pilot log badges: one-off feats kept between visits, shown on the title
// screen and announced on the debrief the sortie they are earned.
const BADGE_KEY = 'aurora-mail-runner-badges';
const BADGES = [
  { id: 'perfect', name: 'Dead Centre', test: (s) => s.perfects >= 1 },
  { id: 'combo5', name: 'Combo ×5', test: (s) => s.maxCombo >= 5 },
  { id: 'stamps', name: 'Full Stamp Set', test: (s) => s.success && s.stamps.length > 0 && s.stampsGot === s.stamps.length },
  { id: 'gates', name: 'Slipstream Rider', test: (s) => s.gates.length > 0 && s.gatesGot === s.gates.length },
  { id: 'skims', name: 'Snow Skimmer', test: (s) => s.skims >= 3 },
  { id: 'crown', name: 'Aurora Crown', test: (s) => s.success && s.mission.id === 'aurora-crown' },
  { id: 'surge', name: 'Surge Rider', test: (s) => (s.surges || 0) >= 1 },
];
let earnedBadges = new Set();
try {
  const parsed = JSON.parse(localStorage.getItem(BADGE_KEY) || '[]');
  if (Array.isArray(parsed)) earnedBadges = new Set(parsed.filter((x) => typeof x === 'string'));
} catch { earnedBadges = new Set(); }
let debriefBadges = [];
function awardBadges(s) {
  debriefBadges = [];
  for (const b of BADGES) {
    if (!earnedBadges.has(b.id) && b.test(s)) {
      earnedBadges.add(b.id);
      debriefBadges.push(b.name);
    }
  }
  if (debriefBadges.length) {
    try { localStorage.setItem(BADGE_KEY, JSON.stringify([...earnedBadges])); } catch { /* private mode */ }
  }
}

let state = 'title';            // title | flying | paused | help | debrief
let helpReturn = 'title';
let view = 'chase';             // chase | cockpit
let sortie = newSortie(MISSIONS[0]);
let missionIndex = 0;
let toasts = [];
let debriefIsBest = false;
let clock = 0;                  // seconds, drives aurora and blinking lights

function startMission(index) {
  missionIndex = index;
  sortie = newSortie(MISSIONS[index]);
  toasts = [];
  view = 'chase'; // every sortie starts in chase, whatever C did on the title
  state = 'flying';
  sound.wake();
  statusEl.textContent = MISSIONS[index].title + ' — ' + MISSIONS[index].brief;
}

function finishToDebrief() {
  debriefIsBest = sortie.success && saveBest(sortie.mission.id, sortie.score);
  awardBadges(sortie);
  toasts = []; // the crash/touchdown toast must not ghost through the panel
  state = 'debrief';
  if (sortie.success) sound.fanfare();
  statusEl.textContent = (sortie.success ? 'Mail delivered. ' : 'Sortie over. ') + 'Score ' + sortie.score;
}

// The title backdrop: the plane drifts north up the fjord on autopilot,
// following the water channel so the ridges slide past on both sides.
function backdropSortie(t) {
  const s = newSortie(MISSIONS[0]);
  const z = 900 - ((t * 46) % 2600);
  s.pos = { x: fjordCentreX(z) + Math.sin(t * 0.22) * 130, y: 345 + Math.sin(t * 0.3) * 24, z };
  s.heading = Math.sin(t * 0.22) * 0.14;
  s.roll = Math.cos(t * 0.22) * 0.2;
  s.pitch = 0.02;
  s.speed = 56;
  s.throttle = 0.68;
  s.objective = 2;
  // Camera a little farther back and below her, so the plane rides in the
  // open band between the subtitle and the mission cards instead of hiding
  // behind them.
  s.camBack = 46;
  s.camUp = 1;
  return s;
}

const input = new Input(canvas, (action, arg) => {
  sound.wake();
  if (action === 'mute') { sound.setMuted(!sound.muted); return; }
  if (action === 'camera') { view = view === 'chase' ? 'cockpit' : 'chase'; return; }
  if (action === 'help') {
    if (state === 'help') state = helpReturn;
    else { helpReturn = state; state = 'help'; }
    return;
  }
  if (action.startsWith('mission')) {
    if (state === 'title' || state === 'debrief') startMission(Number(action.slice(7)) - 1);
    return;
  }
  if (action === 'confirm') {
    if (state === 'title') startMission(0);
    else if (state === 'debrief') startMission(missionIndex);
    return;
  }
  if (action === 'pause') {
    if (state === 'flying') state = 'paused';
    else if (state === 'paused') state = 'flying';
    else if (state === 'help') state = helpReturn;
    else if (state === 'debrief') state = 'title';
    return;
  }
  if (action === 'restart') {
    if (state === 'flying' || state === 'paused' || state === 'debrief') startMission(missionIndex);
    return;
  }
  if (action === 'drop' && state === 'flying') dropParcel(sortie);
  if (action === 'wheel' && state === 'flying') {
    sortie.throttle = Math.max(0, Math.min(1, sortie.throttle - Math.sign(arg) * 0.06));
  }
  if (action === 'pointer') {
    if (state === 'help') { state = helpReturn; return; }
    if (state === 'title') {
      const rects = missionCardRects(W, H);
      const hit = rects.findIndex((r) =>
        arg.clientX >= r.x && arg.clientX <= r.x + r.w &&
        arg.clientY >= r.y && arg.clientY <= r.y + r.h);
      if (hit >= 0) startMission(hit);
    } else if (state === 'debrief') {
      startMission(missionIndex);
    }
  }
});

// Drain sortie events into toasts and sound cues.
function pumpEvents() {
  for (const e of sortie.events.splice(0)) {
    toasts.push({ ...e, at: clock });
    if (e.kind === 'perfect') { sound.perfectChime(e.combo); spawnBurst('perfect', e.pos, clock); }
    else if (e.kind === 'good') {
      sound.ringChime(e.combo);
      spawnBurst(e.text.startsWith('Touchdown') ? 'snow'
        : e.text.startsWith('Delivered') ? 'parcel' : 'ring', e.pos, clock);
      if (e.text.startsWith('Touchdown')) sound.touchdown();
    }
    else if (e.kind === 'stamp') { sound.stampChime(); spawnBurst('stamp', e.pos, clock); }
    else if (e.kind === 'gate') { sound.gateChime(); spawnBurst('gate', e.pos, clock); }
    else if (e.kind === 'skim') { sound.skimSound(); spawnBurst('skim', e.pos, clock); }
    else if (e.kind === 'surge') { sound.surgeChime(); spawnBurst('surge', e.pos || sortie.pos, clock); }
    else if (e.kind === 'surgeEnd') sound.surgeEndChime();
    else if (e.kind === 'near') { sound.nearMissSound(); spawnBurst('near', e.pos, clock); }
    else if (e.kind === 'drop') sound.parcelThud();
    else if (e.kind === 'warn') sound.warning();
    else if (e.kind === 'bad') { sound.scrape(); spawnBurst('scrape', e.pos, clock); }
    statusEl.textContent = e.text;
  }
  toasts = toasts.filter((t) => clock - t.at < 3.6);
}

// Screenshot poses (?shot=1..4): fixed clock, plane placed mid-sortie with
// the HUD lit, so the maker's screenshots show real gameplay frames.
const shotParam = new URLSearchParams(location.search).get('shot');
function poseForShot(n) {
  // Poses are composed over the open water of the fjord channel (not against
  // a ridge face), with fuel burnt down to match the clock on the HUD.
  const poses = [
    null,
    // Cover: over the open channel mid-Aurora-Surge — sky ignited, motes
    // falling, a goose flock crossing the ring line, PERFECT sparks from
    // the ring just threaded still trailing her. Points are the real
    // award maths doubled by the Surge: (dead-centre base 1100 + combo-3
    // bonus 396 + PERFECT 250) ×2 = 3492.
    { mission: 0, objective: 3, pos: [40, 235, -520], heading: -0.63, pitch: 0.1, roll: 0.14, speed: 58, score: 6126, time: 52, fuel: 83, throttle: 0.72, combo: 3, stampsGot: 2, gatesGot: 2, parcelsLeft: 2, surge: 9.4, surges: 1, toast: 'PERFECT · COMBO ×3 · SURGE ×2', points: 3492, burst: 'perfect', burstAt: [25, 238, -545] },
    // Northbound over Nordlys at first light: dotted arc ending in a
    // green cross inside the lantern circle, aurora fading over the
    // fjord beyond. Two drops done, this one to come, two spare.
    { mission: 3, objective: 5, pos: [-585, 110, -1302], heading: 0.05, pitch: -0.15, roll: 0.12, speed: 58, camBack: 50, camUp: 6, score: 3600, time: 66, fuel: 63, throttle: 0.55, combo: 3, stampsGot: 3, parcelsLeft: 3, surgeCharge: 72, toast: 'Nordlys below — green cross in the lanterns', points: 0 },
    // Final approach to Nordlys through the last glidepath gate, strip
    // and approach lights large ahead, tank honestly part-spent at 2:12.
    { mission: 0, objective: 5, pos: [-565, 72, -1085], heading: 0.05, pitch: -0.07, roll: -0.05, speed: 41, score: 4710, time: 132, fuel: 60, throttle: 0.44, combo: 5, stampsGot: 4, parcelsLeft: 2, surgeCharge: 88, surges: 1, toast: 'Final approach — through the glidepath gates', points: 0 },
    // Aurora Crown finale, southbound: lining up on the second gold
    // slipstream gate with Lumen Bay's lanterns beyond it, twilight
    // aurora overhead. Two drops done (Pine Hollow, Ember Cove),
    // three parcels still aboard for the villages ahead.
    { mission: 4, objective: 5, pos: [328, 296, -1062], heading: 2.45, pitch: -0.03, roll: 0.14, speed: 66, score: 4970, time: 112, fuel: 66, throttle: 0.72, combo: 4, stampsGot: 3, gatesGot: 1, parcelsLeft: 3, surge: 6.8, surges: 2, toast: '⚡ AURORA SURGE — in-air + touchdown ×2', points: 0 },
  ];
  const p = poses[n];
  if (!p) return false;
  missionIndex = p.mission;
  sortie = newSortie(MISSIONS[p.mission]);
  sortie.objective = p.objective;
  sortie.pos = { x: p.pos[0], y: p.pos[1], z: p.pos[2] };
  sortie.heading = p.heading;
  sortie.pitch = p.pitch;
  sortie.roll = p.roll;
  sortie.speed = p.speed;
  sortie.score = p.score;
  sortie.time = p.time;
  sortie.fuel = p.fuel;
  sortie.throttle = p.throttle;
  if (p.parcel) {
    sortie.parcels.push({
      x: p.parcel[0], y: p.parcel[1], z: p.parcel[2],
      vx: 20, vy: -14, vz: -16, spin: 1.2, targetIdx: p.objective,
    });
  }
  if (p.parcelsLeft !== undefined) sortie.parcelsLeft = p.parcelsLeft;
  if (p.camUp !== undefined) sortie.camUp = p.camUp;
  if (p.camBack !== undefined) sortie.camBack = p.camBack;
  sortie.combo = p.combo || 0;
  sortie.comboTimer = p.combo ? 38 : 0;
  sortie.maxCombo = p.combo || 0;
  sortie.stampsGot = p.stampsGot || 0;
  sortie.stamps.forEach((st, i) => { st.got = i < (p.stampsGot || 0); });
  sortie.gatesGot = p.gatesGot || 0;
  sortie.gates.forEach((g, i) => { g.got = i < (p.gatesGot || 0); });
  sortie.boost = p.boost || 0;
  sortie.skims = p.skims || 0;
  sortie.surge = p.surge || 0;
  sortie.surgeGlow = p.surge ? 1 : 0;
  sortie.surgeCharge = p.surgeCharge || 0;
  sortie.surges = p.surges || 0;
  view = p.cockpit ? 'cockpit' : 'chase';
  state = 'flying';
  clock = 14.35;
  if (p.burst && p.burstAt) {
    // Pre-age the burst into the frozen shot clock so the still shows
    // sparks mid-flight instead of a burst long dead by first draw.
    spawnBurst(p.burst, { x: p.burstAt[0], y: p.burstAt[1], z: p.burstAt[2] }, clock, 0.18);
  }
  toasts = [{ kind: p.burst === 'perfect' ? 'perfect' : 'good', text: p.toast, points: p.points, at: clock - 0.4 }];
  return true;
}
const shotMode = shotParam ? poseForShot(Number(shotParam)) : false;

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.04, (now - last) / 1000);
  last = now;
  if (!shotMode) clock += dt;

  if (state === 'title') {
    const backdrop = backdropSortie(clock);
    renderScene(ctx, W, H, backdrop, 'chase', clock);
    drawTitle(ctx, W, H, best, clock,
      { earned: earnedBadges.size, total: BADGES.length });
    sound.updateFlight(0, 0, false);
  } else if (state === 'help') {
    const under = helpReturn === 'title' ? backdropSortie(clock) : sortie;
    const cam = renderScene(ctx, W, H, under, view, clock);
    if (helpReturn !== 'title') drawHud(ctx, W, H, sortie, cam, view);
    drawHelp(ctx, W, H);
    sound.updateFlight(0, 0, false); // handbook open = engine hushed, like pause
  } else {
    if (state === 'flying' && !shotMode) {
      const controls = input.read();
      const steps = 2;
      for (let i = 0; i < steps; i++) stepFlight(sortie, controls, dt / steps);
      pumpEvents();
      if (sortie.finished) finishToDebrief();
    }
    const cam = renderScene(ctx, W, H, sortie, view, clock);
    // The debrief stands alone over the scene — no HUD tapes or toasts
    // peeking out from behind its panel.
    if (state !== 'debrief') {
      drawHud(ctx, W, H, sortie, cam, view);
      drawToasts(ctx, W, H, toasts, clock);
    }
    if (state === 'paused') drawPause(ctx, W, H);
    if (state === 'debrief') drawDebrief(ctx, W, H, sortie, debriefIsBest, debriefBadges);
    sound.updateFlight(sortie.throttle, sortie.speed, state === 'flying');
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A small handle for the maker's own headless checks.
window.__aurora = {
  get state() { return state; },
  get sortie() { return sortie; },
  startMission,
};
