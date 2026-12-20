// Aurora Mail Runner — boot, game states and the frame loop. States: title
// (missions over a live fjord backdrop), flying, paused, handbook, debrief.
// A ?shot=1..4 URL poses the plane for the maker's screenshots.

import { MISSIONS, fjordCentreX } from './world.js';
import { newSortie, stepFlight, dropParcel } from './flight.js';
import { renderScene } from './render3d.js';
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
try { best = JSON.parse(localStorage.getItem(BEST_KEY) || '{}'); } catch { best = {}; }
function saveBest(missionId, score) {
  if (score <= (best[missionId] || 0)) return false;
  best[missionId] = score;
  try { localStorage.setItem(BEST_KEY, JSON.stringify(best)); } catch { /* private mode */ }
  return true;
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
  state = 'flying';
  sound.wake();
  statusEl.textContent = MISSIONS[index].title + ' — ' + MISSIONS[index].brief;
}

function finishToDebrief() {
  debriefIsBest = sortie.success && saveBest(sortie.mission.id, sortie.score);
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
  s.camBack = 44;
  s.camUp = -4;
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
    if (e.kind === 'good') sound.ringChime();
    else if (e.kind === 'drop') sound.parcelThud();
    else if (e.kind === 'warn') sound.warning();
    else if (e.kind === 'bad') sound.scrape();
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
    // Cover: over the channel, ring ahead against aurora sky and water.
    { mission: 0, objective: 3, pos: [-60, 272, -425], heading: -0.3, pitch: 0.09, roll: 0.16, speed: 58, score: 1840, time: 47, fuel: 85, throttle: 0.72, toast: 'Through the ring', points: 920 },
    // Parcel under its parachute beside her, Lumen Bay and its drop circle
    // large and unobstructed below.
    { mission: 1, objective: 2, pos: [360, 172, -13], heading: 0.73, pitch: -0.11, roll: -0.1, speed: 52, score: 2210, time: 96, fuel: 59, throttle: 0.58, parcel: [512, 144, -90], toast: 'Parcel away — drift her onto the lanterns', points: 0 },
    // Final approach to Nordlys, tank honestly part-spent at 2:12.
    { mission: 0, objective: 5, pos: [-552, 150, -1020], heading: 0.02, pitch: -0.06, roll: 0.04, speed: 43, score: 3980, time: 132, fuel: 60, throttle: 0.46, toast: 'Final approach — slow, flat, along the lanterns', points: 0 },
    // Storm cockpit: ring ahead over the channel, aurora and water to port,
    // village lights below the snow slope to starboard.
    { mission: 2, objective: 3, pos: [92, 346, -255], heading: 0.28, pitch: 0.04, roll: 0.16, speed: 59, score: 2620, time: 76, fuel: 39, throttle: 0.74, cockpit: true, toast: 'Gusts over the fjord — steady hands', points: 0 },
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
      vx: 18, vy: -16, vz: -30, spin: 1.2,
    });
    sortie.parcelsLeft = 3;
  }
  view = p.cockpit ? 'cockpit' : 'chase';
  state = 'flying';
  clock = 14.35;
  toasts = [{ kind: 'good', text: p.toast, points: p.points, at: clock - 0.4 }];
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
    drawTitle(ctx, W, H, best, clock);
    sound.updateFlight(0, 0, false);
  } else if (state === 'help') {
    const under = helpReturn === 'title' ? backdropSortie(clock) : sortie;
    renderScene(ctx, W, H, under, view, clock);
    if (helpReturn !== 'title') drawHud(ctx, W, H, sortie);
    drawHelp(ctx, W, H);
  } else {
    if (state === 'flying' && !shotMode) {
      const controls = input.read();
      const steps = 2;
      for (let i = 0; i < steps; i++) stepFlight(sortie, controls, dt / steps);
      pumpEvents();
      if (sortie.finished) finishToDebrief();
    }
    renderScene(ctx, W, H, sortie, view, clock);
    // The debrief stands alone over the scene — no HUD tapes or toasts
    // peeking out from behind its panel.
    if (state !== 'debrief') {
      drawHud(ctx, W, H, sortie);
      drawToasts(ctx, W, toasts, clock);
    }
    if (state === 'paused') drawPause(ctx, W, H);
    if (state === 'debrief') drawDebrief(ctx, W, H, sortie, debriefIsBest);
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
