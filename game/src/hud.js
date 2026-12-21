// Heads-up display: compass ribbon, speed and altitude tapes, objective
// banner with a bearing pointer, fuel/throttle/hull bars and a fjord minimap.
// Drawn over the 3D scene in both chase and cockpit views.

import { clamp, VILLAGES, RUNWAYS, fjordCentreX } from './world.js';
import { objectiveInfo, sinkRate, STALL_SPEED } from './flight.js';

const INK = '#eaf4ff';
const DIM = 'rgba(190,214,240,0.82)';
const AMBER = '#ffb84a';
const MINT = '#3dffc0';

function panel(ctx, x, y, w, h, alpha) {
  ctx.fillStyle = `rgba(8,16,34,${alpha ?? 0.62})`;
  ctx.strokeStyle = 'rgba(140,190,240,0.4)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
}

// Objective banner width, shared so the compass ribbon can keep clear of it.
function bannerWidth(W) { return Math.min(372, Math.max(260, W * 0.36)); }

// Set ctx.font to `weight px`, shrinking px until the text fits maxWidth,
// so banner lines scale down instead of running under the bearing arrow.
// On a wide window nothing shrinks.
function fitFont(ctx, text, weight, px, maxWidth) {
  let size = px;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  const width = ctx.measureText(text).width;
  if (width > maxWidth && width > 0) {
    size = Math.max(9, Math.floor(px * (maxWidth / width) * 10) / 10);
    ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  }
  return size;
}

function compassRibbon(ctx, W, headingDeg) {
  // Never slide under the objective banner on the left: on a narrow
  // window the centred ribbon would start inside the banner (at 800 px
  // the banner ends at 304 but the ribbon began at 300, hiding the N
  // of NW), so nudge the whole ribbon right until it clears it. The
  // caret and heading readout move with it; wide windows are untouched.
  const w = Math.min(520, Math.max(200, W - 2 * (bannerWidth(W) + 48)));
  const x = Math.max(W / 2 - w / 2, 16 + bannerWidth(W) + 12), y = 14, h = 40;
  const cx = x + w / 2;
  panel(ctx, x, y, w, h, 0.55);
  ctx.save();
  ctx.beginPath(); ctx.rect(x + 4, y, w - 8, h); ctx.clip();
  const pxPerDeg = w / 110;
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  ctx.textAlign = 'center';
  for (let d = -70; d <= 70; d += 5) {
    const deg = ((Math.round(headingDeg / 5) * 5 + d) % 360 + 360) % 360;
    let rel = deg - headingDeg;
    while (rel > 180) rel -= 360;
    while (rel < -180) rel += 360;
    const px = cx + rel * pxPerDeg;
    if (px < x + 8 || px > x + w - 8) continue;
    const major = deg % 45 === 0;
    ctx.strokeStyle = major ? INK : DIM;
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(px, y + h - 6);
    ctx.lineTo(px, y + h - (major ? 16 : 11));
    ctx.stroke();
    if (major) {
      ctx.fillStyle = deg === 0 ? MINT : INK;
      ctx.font = '700 17px system-ui, sans-serif';
      // Clamp two-letter labels inside the ribbon so a point sitting at
      // the edge (NW at heading 003°) is not half-clipped by the panel.
      ctx.fillText(names[deg], clamp(px, x + 18, x + w - 18), y + 20);
    } else if (deg % 30 === 0) {
      ctx.fillStyle = DIM;
      ctx.font = '600 12px system-ui, sans-serif';
      ctx.fillText(String(deg / 10).padStart(2, '0'),
        clamp(px, x + 12, x + w - 12), y + 19);
    }
  }
  ctx.restore();
  // Centre caret and digital heading.
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(cx - 8, y + h + 2);
  ctx.lineTo(cx + 8, y + h + 2);
  ctx.lineTo(cx, y + h + 13);
  ctx.closePath();
  ctx.fill();
  ctx.font = '800 19px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  ctx.fillText(String(Math.round(headingDeg)).padStart(3, '0') + '°', cx, y + h + 34);
}

function tape(ctx, x, y, h, label, value, unit, frac, warn) {
  const w = 92;
  panel(ctx, x, y, w, h, 0.58);
  ctx.textAlign = 'center';
  ctx.fillStyle = DIM;
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText(label, x + w / 2, y + 20);
  ctx.fillStyle = warn ? '#ff6a5a' : INK;
  ctx.font = '800 31px system-ui, sans-serif';
  ctx.fillText(value, x + w / 2, y + 56);
  ctx.fillStyle = DIM;
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillText(unit, x + w / 2, y + 74);
  // Vertical bar showing where in the range we are.
  const bx = x + w / 2 - 5, by = y + 86, bh = h - 104;
  ctx.fillStyle = 'rgba(120,160,210,0.25)';
  ctx.fillRect(bx, by, 10, bh);
  const fh = clamp(frac, 0, 1) * bh;
  ctx.fillStyle = warn ? '#ff6a5a' : MINT;
  ctx.fillRect(bx, by + bh - fh, 10, fh);
}

function bar(ctx, x, y, w, label, frac, colour, text) {
  ctx.textAlign = 'left';
  ctx.fillStyle = DIM;
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText(label, x, y + 4);
  const bx = x + 74, bw = w - 74 - 52;
  ctx.fillStyle = 'rgba(120,160,210,0.25)';
  ctx.beginPath(); ctx.roundRect(bx, y - 7, bw, 13, 6); ctx.fill();
  ctx.fillStyle = colour;
  if (frac > 0.01) {
    ctx.beginPath(); ctx.roundRect(bx, y - 7, Math.max(12, bw * clamp(frac, 0, 1)), 13, 6); ctx.fill();
  }
  ctx.fillStyle = INK;
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText(text, bx + bw + 8, y + 4);
}

function objectiveBanner(ctx, W, s) {
  const info = objectiveInfo(s);
  const w = bannerWidth(W), x = 16, y = 16;
  panel(ctx, x, y, w, 104, 0.62);
  ctx.textAlign = 'left';
  ctx.fillStyle = AMBER;
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillText(s.mission.title.toUpperCase(), x + 16, y + 26);
  ctx.fillStyle = INK;
  let line = 'Sortie complete';
  if (info) {
    const o = info.objective;
    const n = `${s.objective + 1}/${s.mission.objectives.length}`;
    if (o.type === 'ring') line = `${n}  Thread the aurora ring`;
    else if (o.type === 'drop') line = `${n}  Drop on ${o.label} (SPACE)`;
    else line = `${n}  Land on the ${o.label}`;
  }
  // Keep clear of the bearing arrow (centred at x + w - 44) and its
  // distance readout: on a narrow banner the 16 px objective line used
  // to run underneath the arrow, so shrink it to the space left of it.
  fitFont(ctx, line, 600, 16, w - 80);
  ctx.fillText(line, x + 16, y + 52);
  ctx.fillStyle = DIM;
  const mins = Math.floor(s.time / 60), secs = Math.floor(s.time % 60);
  const scoreLine =
    `Score ${s.score}   ·   ${mins}:${String(secs).padStart(2, '0')}   ·   Parcels ${s.parcelsLeft}` +
    (s.stamps && s.stamps.length ? `   ·   ✦ ${s.stampsGot}/${s.stamps.length}` : '') +
    (s.gates && s.gates.length ? `   ·   ◇ ${s.gatesGot}/${s.gates.length}` : '');
  fitFont(ctx, scoreLine, 600, 14, w - 72);
  ctx.fillText(scoreLine, x + 16, y + 78);
  // Aurora Surge meter: always visible under the banner so the charge is
  // part of every decision — igniting it before a rich stretch (or the
  // landing) doubles everything she scores in the air, and the
  // touchdown itself, for 12 seconds.
  let stackY = y + 114;
  {
    const sw = 302, sx = x, sy = stackY;
    const active = (s.surge || 0) > 0;
    panel(ctx, sx, sy, sw, 40, active ? 0.78 : 0.62);
    if (active) {
      ctx.strokeStyle = '#7dffd8';
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.roundRect(sx, sy, sw, 40, 10); ctx.stroke();
    }
    ctx.fillStyle = active ? '#7dffd8' : DIM;
    ctx.font = '900 15px system-ui, sans-serif';
    ctx.fillText(active ? '⚡ AURORA SURGE ×2' : '⚡ AURORA CHARGE', sx + 14, sy + 26);
    const bx = sx + 178, bw = 72;
    ctx.fillStyle = 'rgba(120,160,210,0.3)';
    ctx.beginPath(); ctx.roundRect(bx, sy + 14, bw, 11, 5); ctx.fill();
    const frac = active ? clamp(s.surge / 12, 0, 1)
      : clamp((s.surgeCharge || 0) / 100, 0, 1);
    if (frac > 0.02) {
      ctx.fillStyle = active ? '#7dffd8' : (frac > 0.7 ? '#ffd65a' : MINT);
      ctx.beginPath();
      ctx.roundRect(bx, sy + 14, Math.max(9, bw * frac), 11, 5); ctx.fill();
    }
    ctx.fillStyle = INK;
    ctx.font = '800 14px system-ui, sans-serif';
    ctx.fillText(active ? s.surge.toFixed(1) + 's'
      : Math.round(s.surgeCharge || 0) + '%', bx + bw + 7, sy + 26);
    stackY += 48;
  }
  // Combo chain: how hot the streak is and how long is left to feed it.
  if (s.combo >= 2 && s.comboTimer > 0) {
    const cw = 186, cx = x, cy = stackY;
    stackY += 48;
    panel(ctx, cx, cy, cw, 40, 0.66);
    ctx.fillStyle = s.combo >= 4 ? '#ffd65a' : AMBER;
    ctx.font = '900 19px system-ui, sans-serif';
    ctx.fillText('COMBO ×' + s.combo, cx + 14, cy + 26);
    ctx.fillStyle = 'rgba(120,160,210,0.3)';
    ctx.beginPath(); ctx.roundRect(cx + 124, cy + 14, 48, 9, 4); ctx.fill();
    ctx.fillStyle = MINT;
    const frac = clamp(s.comboTimer / 50, 0, 1);
    if (frac > 0.02) {
      ctx.beginPath(); ctx.roundRect(cx + 124, cy + 14, Math.max(8, 48 * frac), 9, 4); ctx.fill();
    }
  }
  // Slipstream boost: how much free shove is left in the tank of wind.
  if (s.boost > 0) {
    const bw = 252, bx = x, by = stackY;
    stackY += 48;
    panel(ctx, bx, by, bw, 40, 0.66);
    ctx.fillStyle = '#ffc440';
    ctx.font = '900 16px system-ui, sans-serif';
    ctx.fillText('◇ SLIPSTREAM BOOST', bx + 14, by + 26);
    ctx.fillStyle = 'rgba(120,160,210,0.3)';
    ctx.beginPath(); ctx.roundRect(bx + 196, by + 14, 42, 9, 4); ctx.fill();
    ctx.fillStyle = '#ffc440';
    const frac = clamp(s.boost / 4.5, 0, 1);
    if (frac > 0.02) {
      ctx.beginPath(); ctx.roundRect(bx + 196, by + 14, Math.max(7, 42 * frac), 9, 4); ctx.fill();
    }
  }
  if (info) {
    // Bearing pointer: an arrow rotated to the objective relative to nose.
    const ax = x + w - 44, ay = y + 52;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(info.bearing);
    ctx.fillStyle = MINT;
    ctx.beginPath();
    ctx.moveTo(0, -19); ctx.lineTo(11, 12); ctx.lineTo(0, 5); ctx.lineTo(-11, 12);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = INK;
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(info.dist >= 1000 ? (info.dist / 1000).toFixed(1) + ' km' : Math.round(info.dist) + ' m', ax, y + 92);
  }
  // Bottom of the left-hand stack, so the tapes can keep clear of it
  // on short windows instead of sliding under the combo panel.
  return stackY;
}

function minimap(ctx, W, H, s) {
  const size = Math.min(196, H * 0.27);
  const x = W - size - 16, y = H - size - 16;
  panel(ctx, x, y, size, size, 0.6);
  // World window: x -1900..1900, z -3100..2700 (north up).
  const mx = (wx) => x + ((wx + 1900) / 3800) * size;
  const mz = (wz) => y + ((wz + 3100) / 5800) * size;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 3, y + 3, size - 6, size - 6, 8); ctx.clip();
  ctx.fillStyle = 'rgba(24,44,80,0.9)';
  ctx.fillRect(x, y, size, size);
  // Fjord water ribbon.
  ctx.strokeStyle = 'rgba(70,140,220,0.85)';
  ctx.lineWidth = size * 0.045;
  ctx.beginPath();
  for (let z = -3100; z <= 2700; z += 160) {
    const px = mx(fjordCentreX(z)), py = mz(z);
    if (z === -3100) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();
  // Villages as warm dots, strips as pale ticks.
  for (const v of VILLAGES) {
    ctx.fillStyle = '#ffca6a';
    ctx.beginPath(); ctx.arc(mx(v.x), mz(v.z), 3.2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = '#dfeaff';
  ctx.lineWidth = 3;
  for (const r of RUNWAYS) {
    ctx.beginPath();
    ctx.moveTo(mx(r.x), mz(r.z - r.length / 2));
    ctx.lineTo(mx(r.x), mz(r.z + r.length / 2));
    ctx.stroke();
  }
  // Remaining objectives, current one pulsing mint.
  s.mission.objectives.forEach((o, i) => {
    if (i < s.objective) return;
    ctx.fillStyle = i === s.objective ? MINT : 'rgba(160,220,255,0.75)';
    ctx.beginPath();
    ctx.arc(mx(o.x), mz(o.z), i === s.objective ? 5 : 3.4, 0, Math.PI * 2);
    ctx.fill();
  });
  // Slipstream gates still open, gold diamonds on the racing line.
  for (const g of s.gates || []) {
    if (g.got) continue;
    ctx.save();
    ctx.translate(mx(g.x), mz(g.z));
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#ffc440';
    ctx.fillRect(-3.4, -3.4, 6.8, 6.8);
    ctx.restore();
  }
  // The plane, a little amber arrow.
  ctx.save();
  ctx.translate(mx(s.pos.x), mz(s.pos.z));
  ctx.rotate(s.heading);
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3.5); ctx.lineTo(-6, 7);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.restore();
  ctx.fillStyle = DIM;
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('N ↑  FJORD CHART', x + 10, y + 17);
}

// Transient event toasts stacked under the compass. On a small window
// the centred toast would sit on the Surge meter / combo stack, so it
// drops below that stack and shrinks to fit between the tapes.
export function drawToasts(ctx, W, H, toasts, now) {
  const small = W < 1000 || H < 680;
  ctx.textAlign = 'center';
  let y = small ? 258 : 156;
  for (const toast of toasts) {
    const age = now - toast.at;
    if (age > 3.4) continue;
    const alpha = age < 0.18 ? age / 0.18 : age > 2.8 ? (3.4 - age) / 0.6 : 1;
    ctx.globalAlpha = clamp(alpha, 0, 1);
    const text = toast.points ? `${toast.text}  +${toast.points}` : toast.text;
    let px = 24;
    ctx.font = `800 ${px}px system-ui, sans-serif`;
    if (small) {
      const maxText = W - 284; // clear of both 92 px tapes plus margins
      const tw = ctx.measureText(text).width;
      if (tw > maxText && tw > 0) {
        px = Math.max(15, Math.floor(px * (maxText / tw) * 10) / 10);
        ctx.font = `800 ${px}px system-ui, sans-serif`;
      }
    }
    const w = ctx.measureText(text).width + 44;
    panel(ctx, W / 2 - w / 2, y - 30, w, 44, 0.66);
    ctx.fillStyle = toast.kind === 'bad' ? '#ff8a7a' : toast.kind === 'warn' ? AMBER : toast.kind === 'surge' || toast.kind === 'surgeEnd' ? '#7dffd8' : toast.kind === 'stamp' || toast.kind === 'perfect' || toast.kind === 'gate' ? '#ffd65a' : toast.kind === 'skim' || toast.kind === 'near' ? '#d8ecff' : MINT;
    ctx.fillText(text, W / 2, y);
    y += 54;
  }
  ctx.globalAlpha = 1;
}

// Approach guidance on a landing objective: are we high, low or on the
// glidepath the green gates mark out, and what to do about it.
function approachPanel(ctx, W, H, s, view) {
  const o = s.mission.objectives[s.objective];
  if (!o || o.type !== 'land') return;
  const r = o.runway;
  const distH = Math.hypot(s.pos.x - r.x, s.pos.z - r.z);
  const ideal = r.y + 4 + Math.max(0, distH - r.length / 2) * 0.085;
  const dev = s.pos.y - ideal;
  let head, sub, col;
  if (distH < r.length / 2 + 160 && dev > 55) {
    head = 'TOO HIGH FOR THE STRIP';
    sub = 'Circle once to lose height — bank ← →, ease the throttle';
    col = '#ff8a7a';
  } else if (dev > 42) {
    head = 'ABOVE GLIDEPATH ▲';
    sub = 'Ease throttle, tap ↓ for a gentle descent through the gates';
    col = AMBER;
  } else if (dev < -42) {
    head = 'BELOW GLIDEPATH ▼';
    sub = 'Add power, tap ↑ — do not drag her in low over the ridges';
    col = AMBER;
  } else {
    head = 'ON GLIDEPATH ●';
    sub = s.speed > 52 ? 'On profile — bleed speed toward 40 m/s for touchdown'
      : 'On profile — slow, flat, along the lanterns';
    col = MINT;
  }
  const w = Math.min(520, W - 850), x = W / 2 - w / 2, y = view === 'cockpit' ? H * 0.6 : H - 92;
  if (w < 300) return;
  panel(ctx, x, y, w, 66, 0.68);
  ctx.textAlign = 'center';
  ctx.fillStyle = col;
  ctx.font = '900 19px system-ui, sans-serif';
  ctx.fillText(head, W / 2, y + 27);
  ctx.fillStyle = DIM;
  ctx.font = '600 14.5px system-ui, sans-serif';
  ctx.fillText(sub, W / 2, y + 51);
}

// A chevron pinned to the screen edge when the objective is out of frame,
// so the next ring/village/strip is never simply "somewhere behind you".
function objectiveEdgeArrow(ctx, W, H, s, cam) {
  if (!cam) return;
  const o = s.mission.objectives[s.objective];
  if (!o) return;
  const p = cam.project(o);
  const margin = 54;
  if (p && p.x > margin && p.x < W - margin && p.y > margin && p.y < H - margin) return;
  let dx, dy;
  if (p) { dx = p.x - W / 2; dy = p.y - H / 2; }
  else {
    const info = objectiveInfo(s);
    dx = Math.sin(info ? info.bearing : 0);
    dy = 0.35;
  }
  const len = Math.hypot(dx, dy) || 1;
  dx /= len; dy /= len;
  const ex = clamp(W / 2 + dx * (W / 2 - margin), margin, W - margin);
  const ey = clamp(H / 2 + dy * (H / 2 - margin), margin + 60, H - margin);
  ctx.save();
  ctx.translate(ex, ey);
  ctx.rotate(Math.atan2(dy, dx) + Math.PI / 2);
  ctx.fillStyle = MINT;
  ctx.globalAlpha = 0.92;
  ctx.beginPath();
  ctx.moveTo(0, -20); ctx.lineTo(13, 12); ctx.lineTo(0, 5); ctx.lineTo(-13, 12);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.globalAlpha = 1;
}

// Contextual coaching bar: the one hint that matters right now.
function hintBar(ctx, W, H, s, view) {
  const o = s.mission.objectives[s.objective];
  let hint = null;
  if (s.mission.id === 'first-light' && s.objective === 0 && s.time < 40) {
    hint = '← → bank to turn · ↑ ↓ trim pitch · W / S throttle — through the mint ring';
  } else if (o && o.type === 'drop') {
    const info = objectiveInfo(s);
    if (info && info.dist < 1150) {
      hint = 'SPACE drops — dotted arc = landing spot · green cross = inside';
    }
  } else if ((s.surge || 0) > 0 && !(o && o.type === 'land')) {
    // On final approach the glidepath panel owns the bottom centre.
    hint = '⚡ SURGE ×2 — in-air + touchdown points double; score before the sky dims';
  } else if ((s.surgeCharge || 0) >= 65 && !(o && o.type === 'land')) {
    hint = '⚡ Aurora charge ' + Math.round(s.surgeCharge)
      + '% — one more objective may ignite a ×2 Surge';
  } else if (o && o.type === 'ring' && s.combo >= 3) {
    hint = 'Combo ×' + s.combo + ' — chain the next objective in time';
  }
  // On a landing objective the approach panel owns the bottom centre;
  // a gate hint there would overprint it, and the glidepath matters more.
  if (!hint && s.gates && !(o && o.type === 'land')) {
    const near = s.gates.find((g) => !g.got
      && Math.hypot(g.x - s.pos.x, g.y - s.pos.y, g.z - s.pos.z) < 780);
    if (near) hint = '◇ Gold slipstream gate ahead — thread it for a speed boost';
  }
  if (!hint && s.mission.id === 'first-light' && s.objective >= 1
      && s.skims === 0 && s.skimArmed && s.speed >= 48) {
    hint = 'Dive low over the snow or water and hold it — snow skims pay';
  }
  if (!hint) return;
  // Small window: the bottom-centre hint would overprint the systems
  // panel (left) and the fjord chart (right), so it rides above both,
  // centred and shrunk to the gap between them.
  const small = W < 1000 || H < 680;
  let px = 15.5;
  ctx.font = `700 ${px}px system-ui, sans-serif`;
  if (small) {
    const maxText = Math.min(400, W - 360);
    const tw = ctx.measureText(hint).width;
    if (tw > maxText && tw > 0) {
      px = Math.max(12, Math.floor(px * (maxText / tw) * 10) / 10);
      ctx.font = `700 ${px}px system-ui, sans-serif`;
    }
  }
  const w = ctx.measureText(hint).width + 40;
  const cx = small ? W / 2 : W / 2 + 44;
  const y = view === 'cockpit' ? H * 0.7 : small ? H - 164 : H - 44;
  panel(ctx, cx - w / 2, y - 24, w, 38, 0.62);
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  ctx.fillText(hint, cx, y);
}

// The whole HUD for one frame of flight.
export function drawHud(ctx, W, H, s, cam, view) {
  const headingDeg = ((s.heading * 180) / Math.PI % 360 + 360) % 360;
  compassRibbon(ctx, W, headingDeg);
  const stackBottom = objectiveBanner(ctx, W, s);
  if (view === 'cockpit') {
    // The lit panel already carries airspeed, altitude, fuel and throttle
    // gauges; stacking the external tapes, systems panel and chart over
    // the glareshield just hides the fjord. Keep only guidance.
    objectiveEdgeArrow(ctx, W, H, s, cam);
    approachPanel(ctx, W, H, s, view);
    hintBar(ctx, W, H, s, view);
    if (s.fuel <= 0) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ff6a5a';
      ctx.font = '800 22px system-ui, sans-serif';
      ctx.fillText('TANK DRY — glide her in', W / 2, H * 0.2);
    }
    return;
  }

  // Small window: start the tapes below the banner/Surge/combo stack
  // (the combo panel used to cover the AIRSPEED header) and cap their
  // height so they end above the fjord chart and systems panel.
  const small = W < 1000 || H < 680;
  let tapeH = Math.min(258, H * 0.37);
  let tapeY = H / 2 - tapeH / 2;
  if (small) {
    tapeY = Math.max(tapeY, stackBottom + 8);
    const chartTop = H - Math.min(196, H * 0.27) - 16;
    tapeH = Math.max(132, Math.min(tapeH, chartTop - 8 - tapeY));
  }
  tape(ctx, 16, tapeY, tapeH, 'AIRSPEED',
    String(Math.round(s.speed * 1.94)), 'knots · ' + Math.round(s.speed) + ' m/s',
    s.speed / 100, s.speed < STALL_SPEED + 4);
  tape(ctx, W - 108, tapeY, tapeH, 'ALTITUDE',
    String(Math.round(s.pos.y * 3.28)), 'feet · ' + Math.round(s.pos.y) + ' m',
    s.pos.y / 700, false);

  // Vertical speed under the airspeed tape. On a landing objective the
  // touchdown limit is a sink of 7 m/s, so the readout turns red past it
  // (amber when sinking hard anywhere else) — trim with short ↑/↓ taps.
  const sink = sinkRate(s);
  const landing = s.mission.objectives[s.objective]?.type === 'land';
  const vsColour = landing && sink < -7 ? '#ff6a5a' : sink < -9 ? AMBER : INK;
  const vsY = tapeY + tapeH + 10;
  if (vsY + 72 <= H - 128) {
  panel(ctx, 16, vsY, 92, 72, 0.58);
  ctx.textAlign = 'center';
  ctx.fillStyle = DIM;
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText('VERT SPEED', 62, vsY + 20);
  ctx.fillStyle = vsColour;
  ctx.font = '800 27px system-ui, sans-serif';
  ctx.fillText((sink > 0 ? '+' : '') + sink.toFixed(1), 62, vsY + 50);
  ctx.fillStyle = landing ? (sink < -7 ? '#ff6a5a' : MINT) : DIM;
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.fillText(landing ? 'm/s · land > −7' : 'm/s', 62, vsY + 66);
  }

  // Bottom-left systems panel.
  const pw = 372, ph = 126, px = 16, py = H - ph - 16;
  panel(ctx, px, py, pw, ph, 0.62);
  bar(ctx, px + 16, py + 25, pw - 32, 'THROTTLE', s.throttle, AMBER, Math.round(s.throttle * 100) + '%');
  bar(ctx, px + 16, py + 52, pw - 32, 'FUEL', s.fuel / 100, s.fuel < 18 ? '#ff6a5a' : MINT, Math.round(s.fuel) + '%');
  bar(ctx, px + 16, py + 79, pw - 32, 'HULL', s.hull / 100, s.hull < 40 ? '#ff6a5a' : '#8fd0ff', Math.round(s.hull) + '%');
  // Wind readout: which way the air itself is pushing her (and the parcels).
  ctx.textAlign = 'left';
  ctx.fillStyle = DIM;
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText('WIND', px + 16, py + 108);
  const wind = s.mission.wind;
  ctx.fillStyle = INK;
  ctx.font = '700 14px system-ui, sans-serif';
  const windText = wind === 0 ? 'calm'
    : `${wind > 0 ? '→ blowing east' : '← blowing west'} ${Math.abs(wind)} m/s` +
      (s.mission.gust > 0.6 ? ' · gusting' : s.mission.gust > 0.2 ? ' · bumpy' : '');
  ctx.fillText(windText, px + 90, py + 108);

  minimap(ctx, W, H, s);
  objectiveEdgeArrow(ctx, W, H, s, cam);
  approachPanel(ctx, W, H, s, view);
  hintBar(ctx, W, H, s, view);

  if (s.fuel <= 0) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff6a5a';
    ctx.font = '800 22px system-ui, sans-serif';
    ctx.fillText('TANK DRY — glide her in', W / 2, H * 0.2);
  }
}
