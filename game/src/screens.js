// Menu screens drawn over the live fjord: title with mission cards, the
// pilot's handbook (help), pause, and the sortie debrief with its grade.

import { MISSIONS } from './world.js';
import { gradeFor } from './flight.js';

const INK = '#eef6ff';
const DIM = 'rgba(195,218,245,0.88)';
const AMBER = '#ffb84a';
const MINT = '#3dffc0';

function shade(ctx, W, H, alpha) {
  ctx.fillStyle = `rgba(5,10,26,${alpha})`;
  ctx.fillRect(0, 0, W, H);
}

function card(ctx, x, y, w, h, alpha) {
  ctx.fillStyle = `rgba(10,20,42,${alpha ?? 0.78})`;
  ctx.strokeStyle = 'rgba(140,200,250,0.45)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 16);
  ctx.fill();
  ctx.stroke();
}

// Mission card rectangles on the title screen, shared with click handling.
export function missionCardRects(W, H) {
  const w = Math.min(372, (W - 96) / 3);
  const h = Math.min(218, H * 0.3);
  const total = w * 3 + 36;
  const x0 = W / 2 - total / 2;
  const y = H - h - Math.max(54, H * 0.075);
  return MISSIONS.map((m, i) => ({ x: x0 + i * (w + 18), y, w, h, mission: m }));
}

export function drawTitle(ctx, W, H, best, t) {
  shade(ctx, W, H, 0.18);
  // Extra dusk behind the masthead so an aurora band never cuts across the
  // title text; the curtains still show at the sides and below.
  const mast = ctx.createLinearGradient(0, 0, 0, H * 0.44);
  mast.addColorStop(0, 'rgba(5,10,26,0.52)');
  mast.addColorStop(1, 'rgba(5,10,26,0)');
  ctx.fillStyle = mast;
  ctx.fillRect(0, 0, W, H * 0.44);
  ctx.textAlign = 'center';
  ctx.fillStyle = AMBER;
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText('✉  P O L A R   P O S T   ·   E S T .   U N D E R   T H E   A U R O R A', W / 2, H * 0.1);
  ctx.shadowColor = 'rgba(61,255,192,0.55)';
  ctx.shadowBlur = 26;
  ctx.fillStyle = INK;
  ctx.font = `900 ${Math.round(Math.min(92, W * 0.072))}px Georgia, 'Times New Roman', serif`;
  ctx.fillText('Aurora Mail Runner', W / 2, H * 0.1 + Math.min(92, W * 0.072) + 14);
  ctx.shadowBlur = 0;
  ctx.fillStyle = DIM;
  ctx.font = '600 19px system-ui, sans-serif';
  ctx.fillText('Thread the aurora rings, drop parcels to the fjord villages, and land on the ice — before the tank runs dry.', W / 2, H * 0.1 + Math.min(92, W * 0.072) + 52);

  const rects = missionCardRects(W, H);
  rects.forEach((r, i) => {
    const m = r.mission;
    card(ctx, r.x, r.y, r.w, r.h, 0.82);
    ctx.textAlign = 'left';
    ctx.fillStyle = MINT;
    ctx.font = '800 21px system-ui, sans-serif';
    ctx.fillText(m.title, r.x + 20, r.y + 38);
    ctx.fillStyle = INK;
    ctx.font = '500 15.5px system-ui, sans-serif';
    wrapText(ctx, m.brief, r.x + 20, r.y + 66, r.w - 40, 21);
    ctx.fillStyle = DIM;
    ctx.font = '600 14px system-ui, sans-serif';
    const meta = `${m.objectives.length} objectives · fuel ${m.fuel}%` +
      (m.wind ? ` · wind ${Math.abs(m.wind)} m/s` : ' · calm air') +
      (m.storm > 0.6 ? ' · storm' : '');
    ctx.fillText(meta, r.x + 20, r.y + r.h - 52);
    const bestScore = best[m.id];
    ctx.fillStyle = bestScore ? AMBER : DIM;
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillText(bestScore ? `Best score ${bestScore}` : 'Not flown yet', r.x + 20, r.y + r.h - 26);
    ctx.fillStyle = AMBER;
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`FLY  [${i + 1}]`, r.x + r.w - 20, r.y + r.h - 26);
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = DIM;
  ctx.font = '600 15px system-ui, sans-serif';
  const pulse = 0.65 + 0.35 * Math.sin(t * 2.6);
  ctx.globalAlpha = pulse;
  ctx.fillText('Click a mission or press 1–3 · H for the pilot’s handbook · C swaps chase / cockpit', W / 2, H - 26);
  ctx.globalAlpha = 1;
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '', cy = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, cy);
      line = word;
      cy += lineHeight;
    } else line = trial;
  }
  if (line) ctx.fillText(line, x, cy);
  return cy;
}

const CONTROLS = [
  ['↑ / ↓', 'Pitch trim — hold to wind the nose, release to hold it'],
  ['← →  or  A / D', 'Bank — the bank is what turns her'],
  ['W / S  (or Shift / Ctrl)', 'Throttle up / down'],
  ['Mouse drag', 'Steer like a yoke'],
  ['Mouse wheel', 'Trim the throttle'],
  ['SPACE', 'Drop a mail parcel'],
  ['C', 'Chase view ⇄ cockpit view'],
  ['P or Esc', 'Pause'],
  ['R', 'Restart the sortie'],
  ['M', 'Mute'],
  ['H', 'This handbook'],
];

export function drawHelp(ctx, W, H) {
  shade(ctx, W, H, 0.55);
  const w = Math.min(720, W - 80), h = Math.min(640, H - 70);
  const x = W / 2 - w / 2, y = H / 2 - h / 2;
  card(ctx, x, y, w, h, 0.92);
  ctx.textAlign = 'center';
  ctx.fillStyle = MINT;
  ctx.font = '800 30px Georgia, serif';
  ctx.fillText('Pilot’s Handbook', W / 2, y + 52);
  ctx.fillStyle = DIM;
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText('Fly the objectives in order — the mint arrow and fjord chart always point at the next one.', W / 2, y + 80);

  ctx.textAlign = 'left';
  let cy = y + 122;
  for (const [key, what] of CONTROLS) {
    ctx.fillStyle = AMBER;
    ctx.font = '800 16px system-ui, sans-serif';
    ctx.fillText(key, x + 52, cy);
    ctx.fillStyle = INK;
    ctx.font = '500 16px system-ui, sans-serif';
    ctx.fillText(what, x + 300, cy);
    cy += 31;
  }
  cy += 8;
  ctx.fillStyle = DIM;
  ctx.font = '500 15px system-ui, sans-serif';
  const tips = [
    'Rings score more the nearer their centre you pass. Parcels keep your speed —',
    'release early, into the wind, and watch the little parachute drift.',
    'Land slow, flat and along the lanterns — watch VERT SPEED, sink under 7 m/s.',
    'Too slow in the air and she stalls:',
    'nose down, add power. Fuel and a whole hull are worth points at the debrief.',
  ];
  for (const line of tips) { ctx.fillText(line, x + 52, cy); cy += 23; }
  ctx.textAlign = 'center';
  ctx.fillStyle = AMBER;
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillText('Press H or click to close', W / 2, y + h - 26);
}

export function drawPause(ctx, W, H) {
  shade(ctx, W, H, 0.5);
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  ctx.font = '900 54px Georgia, serif';
  ctx.fillText('Holding pattern', W / 2, H / 2 - 30);
  ctx.fillStyle = DIM;
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillText('P or Esc to fly on · R to restart the sortie · H for the handbook', W / 2, H / 2 + 14);
}

export function drawDebrief(ctx, W, H, s, isBest) {
  shade(ctx, W, H, 0.55);
  const w = Math.min(620, W - 80), h = Math.min(520, H - 80);
  const x = W / 2 - w / 2, y = H / 2 - h / 2;
  card(ctx, x, y, w, h, 0.97);
  ctx.textAlign = 'center';
  ctx.fillStyle = s.success ? MINT : '#ff8a7a';
  ctx.font = '900 42px Georgia, serif';
  ctx.fillText(s.success ? 'Mail delivered!' : s.crashed ? 'Down in the snow' : 'Sortie over', W / 2, y + 66);
  ctx.fillStyle = DIM;
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText(s.mission.title, W / 2, y + 94);

  // Grade stamp, tucked into the top-right corner clear of the stat rows
  // (its lowest point stays above the first row's text).
  const grade = gradeFor(s);
  ctx.save();
  ctx.translate(x + w - 82, y + 76);
  ctx.rotate(-0.16);
  ctx.strokeStyle = s.success ? AMBER : '#ff8a7a';
  ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.arc(0, 0, 37, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = s.success ? AMBER : '#ff8a7a';
  ctx.font = '900 45px Georgia, serif';
  ctx.fillText(grade, 0, 16);
  ctx.restore();

  const mins = Math.floor(s.time / 60), secs = Math.floor(s.time % 60);
  const rows = [
    ['Objectives flown', `${Math.min(s.objective, s.mission.objectives.length)} / ${s.mission.objectives.length}`],
    ['Flight time', `${mins}:${String(secs).padStart(2, '0')}  (par ${Math.floor(s.mission.par / 60)}:${String(s.mission.par % 60).padStart(2, '0')})`],
    ['Fuel remaining', Math.round(s.fuel) + '%'],
    ['Hull', Math.round(s.hull) + '%'],
  ];
  if (s.bonus) {
    rows.push(['Time bonus', '+' + s.bonus.timeBonus]);
    rows.push(['Fuel & hull bonus', '+' + s.bonus.careBonus]);
  }
  ctx.textAlign = 'left';
  let cy = y + 150;
  for (const [label, value] of rows) {
    ctx.fillStyle = DIM;
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillText(label, x + 64, cy);
    ctx.fillStyle = INK;
    ctx.font = '800 17px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(value, x + w - 64, cy);
    ctx.textAlign = 'left';
    cy += 36;
  }
  cy += 10;
  ctx.strokeStyle = 'rgba(140,200,250,0.4)';
  ctx.beginPath(); ctx.moveTo(x + 64, cy - 24); ctx.lineTo(x + w - 64, cy - 24); ctx.stroke();
  ctx.fillStyle = AMBER;
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SCORE  ' + s.score + (isBest ? '   ·   NEW BEST' : ''), W / 2, cy + 22);
  ctx.fillStyle = DIM;
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText('Enter — fly it again · 1–3 — another mission · Esc — title', W / 2, y + h - 30);
}
