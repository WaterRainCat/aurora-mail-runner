// Software 3D renderer on a 2D canvas: aurora sky, a heightfield fjord with
// snow ridges and open water, lit villages, pine forest, ice runways, glowing
// mail rings and drop circles. Painter's algorithm throughout — far things
// first, fog blending everything into the polar night.

import {
  clamp, lerp, hashRand, terrainHeight, fjordCentreX,
  VILLAGES, RUNWAYS, housesOf, treeInCell,
} from './world.js';
import { drawMailPlane, drawCockpit } from './planeArt.js';

const FOG_NIGHT = [43, 58, 102]; // horizon haze the terrain melts into
const FOG_DAWN = [108, 96, 118];
let FOG = FOG_NIGHT;             // set per frame from the mission's dawn factor
let DAWN = 0;
let SURGE = 0;                   // 0..1 Aurora Surge glow, set per frame
const WATER = [22, 54, 98];

function mixArr(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

function mixRgb(a, b, t) {
  return `rgb(${Math.round(lerp(a[0], b[0], t))},${Math.round(lerp(a[1], b[1], t))},${Math.round(lerp(a[2], b[2], t))})`;
}

// Camera basis from heading/pitch/roll; project() maps world -> screen.
export class Camera {
  constructor(W, H) {
    this.W = W; this.H = H;
    this.focal = H * 1.12;
  }
  place(pos, heading, pitch, roll) {
    this.pos = pos;
    const cp = Math.cos(pitch);
    this.fwd = { x: Math.sin(heading) * cp, y: Math.sin(pitch), z: -Math.cos(heading) * cp };
    let right = { x: -this.fwd.z, y: 0, z: this.fwd.x };
    const rl = Math.hypot(right.x, right.z) || 1;
    right = { x: right.x / rl, y: 0, z: right.z / rl };
    const up0 = {
      x: right.y * this.fwd.z - right.z * this.fwd.y,
      y: right.z * this.fwd.x - right.x * this.fwd.z,
      z: right.x * this.fwd.y - right.y * this.fwd.x,
    };
    const cr = Math.cos(roll), sr = Math.sin(roll);
    this.right = {
      x: right.x * cr - up0.x * sr,
      y: right.y * cr - up0.y * sr,
      z: right.z * cr - up0.z * sr,
    };
    this.up = {
      x: right.x * sr + up0.x * cr,
      y: right.y * sr + up0.y * cr,
      z: right.z * sr + up0.z * cr,
    };
    this.heading = heading;
    this.pitch = pitch;
  }
  // Returns {x, y, z(depth), s(px per metre)} or null behind the camera.
  project(p) {
    const dx = p.x - this.pos.x, dy = p.y - this.pos.y, dz = p.z - this.pos.z;
    const cz = dx * this.fwd.x + dy * this.fwd.y + dz * this.fwd.z;
    if (cz < 4) return null;
    const cx = dx * this.right.x + dy * this.right.y + dz * this.right.z;
    const cy = dx * this.up.x + dy * this.up.y + dz * this.up.z;
    return {
      x: this.W / 2 + (cx / cz) * this.focal,
      y: this.H / 2 - (cy / cz) * this.focal,
      z: cz,
      s: this.focal / cz,
    };
  }
}

function drawSky(ctx, cam, t, storm) {
  const { W, H } = cam;
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  const skyStops = [
    [0, [6, 13, 46], [38, 44, 92]],
    [0.42, [18, 36, 77], [96, 84, 128]],
    [0.7, [43, 58, 102], [196, 116, 108]],
    [0.88, [61, 74, 120], [246, 168, 104]],
    [1, [74, 88, 132], [252, 196, 128]],
  ];
  for (const [at, night, dawn] of skyStops) {
    const c = mixArr(night, dawn, DAWN);
    grad.addColorStop(at, `rgb(${c[0]|0},${c[1]|0},${c[2]|0})`);
  }
  if (storm > 0.6) { /* storm greys the top via the star/aurora dimming */ }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // The rising sun, low in the east, on the dawn sortie: a warm disc with a
  // broad halo that gilds the horizon the aurora is fading into.
  if (DAWN > 0.25) {
    let sunRel = Math.PI / 2 - cam.heading;
    while (sunRel > Math.PI) sunRel -= Math.PI * 2;
    while (sunRel < -Math.PI) sunRel += Math.PI * 2;
    if (Math.abs(sunRel) < 1.45) {
      const sx = W / 2 + Math.tan(sunRel) * cam.focal;
      const sy = H / 2 - Math.tan(0.045 - cam.pitch) * cam.focal;
      const halo = ctx.createRadialGradient(sx, sy, 6, sx, sy, H * 0.85);
      halo.addColorStop(0, `rgba(255,214,150,${0.75 * DAWN})`);
      halo.addColorStop(0.25, `rgba(255,160,100,${0.34 * DAWN})`);
      halo.addColorStop(1, 'rgba(255,140,90,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(sx - H * 0.85, sy - H * 0.85, H * 1.7, H * 1.7);
      ctx.beginPath(); ctx.arc(sx, sy, 30, 0, Math.PI * 2);
      ctx.fillStyle = '#fff3d6'; ctx.fill();
      ctx.beginPath(); ctx.arc(sx, sy, 38, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,220,160,${0.5 * DAWN})`;
      ctx.lineWidth = 3; ctx.stroke();
    }
  }

  // Stars fixed to the sky dome: they slide as the heading turns.
  const starAlpha = (1 - storm * 0.75) * (1 - DAWN * 0.72);
  // Milky-way band: a faint river of tiny stars arcing overhead.
  for (let i = 0; i < 340; i++) {
    const az = hashRand(i * 19 + 5) * Math.PI * 2;
    let rel = az - cam.heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    if (Math.abs(rel) > 1.15) continue;
    const bandCentre = 0.62 + Math.sin(az * 1.3 + 0.8) * 0.3;
    const elev = bandCentre + (hashRand(i * 23 + 6) - 0.5) * 0.34;
    const x = W / 2 + Math.tan(rel) * cam.focal;
    const y = H / 2 - Math.tan(elev - cam.pitch) * cam.focal;
    if (y < 0 || y > H * 0.7) continue;
    ctx.globalAlpha = starAlpha * 0.16 * (0.4 + hashRand(i * 29) * 0.6);
    ctx.fillStyle = '#dfeaff';
    ctx.fillRect(x, y, 1.3, 1.3);
  }
  for (let i = 0; i < 380; i++) {
    const az = hashRand(i * 3 + 1) * Math.PI * 2;
    let rel = az - cam.heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    if (Math.abs(rel) > 1.15) continue;
    const elev = 0.06 + Math.pow(hashRand(i * 7 + 2), 1.6) * 0.95;
    const x = W / 2 + Math.tan(rel) * cam.focal;
    const y = H / 2 - Math.tan(elev - cam.pitch) * cam.focal;
    if (y < 0 || y > H * 0.75) continue;
    const tw = 0.55 + 0.45 * Math.sin(t * (1 + hashRand(i) * 2) + i);
    ctx.globalAlpha = starAlpha * tw * (0.35 + hashRand(i * 11) * 0.65);
    ctx.fillStyle = hashRand(i * 13) > 0.8 ? '#ffe9c4' : '#eaf2ff';
    const r = hashRand(i * 17) > 0.92 ? 2.1 : 1.2;
    ctx.fillRect(x - r / 2, y - r / 2, r, r);
  }
  ctx.globalAlpha = 1;

  // Shooting stars: one every few seconds, streaking down the dome.
  if (starAlpha > 0.35) {
    for (let k = 0; k < 2; k++) {
      const cycle = 6.5 + k * 4.7;
      const ph = ((t + k * 3.1) % cycle) / cycle;
      if (ph > 0.09) continue;
      const seed = Math.floor((t + k * 3.1) / cycle) * 7 + k * 131;
      const az = cam.heading + (hashRand(seed) - 0.5) * 1.7;
      let rel = az - cam.heading;
      const elev = 0.55 + hashRand(seed + 1) * 0.45 - ph * 2.4;
      const x = W / 2 + Math.tan(rel + ph * 0.55) * cam.focal;
      const y = H / 2 - Math.tan(elev - cam.pitch) * cam.focal;
      const fade = Math.sin((ph / 0.09) * Math.PI);
      const tail = ctx.createLinearGradient(x, y, x - 90, y - 46);
      tail.addColorStop(0, `rgba(255,252,240,${0.9 * fade * starAlpha})`);
      tail.addColorStop(1, 'rgba(255,252,240,0)');
      ctx.strokeStyle = tail;
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 90, y - 46); ctx.stroke();
      ctx.fillStyle = `rgba(255,255,250,${fade * starAlpha})`;
      ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2); ctx.fill();
    }
  }

  // The moon, low over the northern ridges.
  let moonRel = 0.66 - cam.heading;
  while (moonRel > Math.PI) moonRel -= Math.PI * 2;
  while (moonRel < -Math.PI) moonRel += Math.PI * 2;
  if (Math.abs(moonRel) < 1.2) {
    const mx = W / 2 + Math.tan(moonRel) * cam.focal;
    const my = H / 2 - Math.tan(0.34 - cam.pitch) * cam.focal;
    const glow = ctx.createRadialGradient(mx, my, 4, mx, my, 90);
    glow.addColorStop(0, 'rgba(240,246,255,0.55)');
    glow.addColorStop(1, 'rgba(240,246,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(mx - 90, my - 90, 180, 180);
    ctx.beginPath(); ctx.arc(mx, my, 26, 0, Math.PI * 2);
    ctx.fillStyle = '#f4f7ff'; ctx.fill();
    ctx.beginPath(); ctx.arc(mx - 8, my - 6, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#d7deee'; ctx.fill();
    ctx.beginPath(); ctx.arc(mx + 9, my + 8, 4, 0, Math.PI * 2); ctx.fill();
  }

  drawAurora(ctx, cam, t, storm);
}

// Three waving aurora curtains: translucent ribbons with ray striations.
function drawAurora(ctx, cam, t, storm) {
  const { W, H } = cam;
  // The aurora is the game's namesake — keep it a visual lead even when the
  // storm mission dims it a little. During an Aurora Surge the whole sky
  // ignites: curtains more than double in strength and swell wider, so a
  // screenshot taken mid-Surge could never be mistaken for a quiet frame.
  const strength = (1 - storm * 0.3) * (1 - DAWN * 0.45) * (1 + SURGE * 1.25);
  const bands = [
    { base: 0.34, amp: 0.05, hue: 'rgba(64,255,170,', width: 0.3, speed: 0.11, phase: 0 },
    { base: 0.44, amp: 0.065, hue: 'rgba(48,230,205,', width: 0.23, speed: 0.07, phase: 2.2 },
    { base: 0.54, amp: 0.045, hue: 'rgba(110,255,150,', width: 0.17, speed: 0.09, phase: 1.1 },
    { base: 0.63, amp: 0.04, hue: 'rgba(160,120,255,', width: 0.14, speed: 0.05, phase: 4.1 },
    { base: 0.74, amp: 0.035, hue: 'rgba(255,130,200,', width: 0.1, speed: 0.04, phase: 5.6 },
  ];
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const b of bands) {
    const steps = 42;
    const top = [], bottom = [];
    for (let i = 0; i <= steps; i++) {
      const fx = i / steps;
      const az = cam.heading + (fx - 0.5) * 2.0;
      const wave = Math.sin(az * 2.6 + t * b.speed * 6 + b.phase) * b.amp
        + Math.sin(az * 5.7 - t * b.speed * 4 + b.phase) * b.amp * 0.45;
      const elev = b.base + wave;
      const x = fx * W;
      const y = H / 2 - Math.tan(elev - cam.pitch) * cam.focal;
      top.push([x, y]);
      bottom.push([x, y + H * b.width * (1 + SURGE * 0.55)
        * (0.75 + 0.35 * Math.sin(az * 3.4 + t * 0.4 + b.phase))]);
    }
    // Curtains glow brightest along their lower edge, like the real thing.
    // Curtain body fades upward; the lower edge carries the glow. The
    // gradient is anchored to this band's own top/bottom so curtains stay
    // translucent veils instead of hard-edged ribbons.
    const yTop = Math.min(...top.map((p) => p[1]));
    const yBot = Math.max(...bottom.map((p) => p[1]));
    const grad = ctx.createLinearGradient(0, yTop, 0, yBot);
    grad.addColorStop(0, b.hue + '0)');
    grad.addColorStop(0.45, b.hue + (0.13 * strength) + ')');
    grad.addColorStop(0.82, b.hue + (0.3 * strength) + ')');
    grad.addColorStop(0.97, b.hue + (0.42 * strength) + ')');
    grad.addColorStop(1, b.hue + '0)');
    ctx.beginPath();
    ctx.moveTo(top[0][0], top[0][1]);
    for (const p of top) ctx.lineTo(p[0], p[1]);
    for (let i = steps; i >= 0; i--) ctx.lineTo(bottom[i][0], bottom[i][1]);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    // Bright lower rim, the classic aurora edge.
    ctx.globalAlpha = 0.5 * strength;
    ctx.strokeStyle = b.hue + '1)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bottom[0][0], bottom[0][1]);
    for (const p of bottom) ctx.lineTo(p[0], p[1]);
    ctx.stroke();
    ctx.globalAlpha = 1;
    // Vertical rays shimmering inside the curtain.
    ctx.globalAlpha = 0.05 * strength;
    ctx.strokeStyle = b.hue + '1)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i <= steps; i += 2) {
      const shimmer = 0.5 + 0.5 * Math.sin(t * 1.6 + i * 1.7 + b.phase);
      ctx.globalAlpha = 0.015 + 0.05 * strength * shimmer;
      ctx.beginPath();
      ctx.moveTo(top[i][0], top[i][1]);
      ctx.lineTo(bottom[i][0], bottom[i][1]);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  // Aurora motes raining slowly through the curtains while a Surge burns —
  // charged air made visible, drifting down past the plane.
  if (SURGE > 0.03) {
    for (let i = 0; i < 90; i++) {
      const fx = hashRand(i * 37 + 3);
      const fall = (hashRand(i * 41 + 5) + t * (0.028 + hashRand(i * 43) * 0.03)) % 1;
      const x = fx * W + Math.sin(t * 0.7 + i) * 14;
      const y = fall * H * 0.72;
      const tw = 0.5 + 0.5 * Math.sin(t * 2.6 + i * 1.9);
      ctx.globalAlpha = SURGE * 0.5 * tw * (1 - fall * 0.55);
      ctx.fillStyle = i % 4 === 0 ? '#ffd65a' : '#7dffd8';
      ctx.beginPath();
      ctx.arc(x, y, 1.1 + hashRand(i * 47) * 1.9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

// Colour of one terrain quad from its height, slope and a hash variation.
// Height bands blend smoothly into each other (blue-white snow country, so
// the warm village windows carry the contrast) and the per-quad variation
// is kept faint — a strong hash reads as a checkerboard, not as snow.
const TERRAIN_STOPS = [
  [1.5, WATER],
  [10, [112, 134, 158]],        // icy shore
  [42, [82, 116, 140]],         // blue-grey lowland under the pines
  [95, [132, 160, 190]],        // snowfields
  [170, [182, 202, 228]],       // high snow
  [260, [222, 234, 250]],       // peaks
];
function terrainColour(h, slope, seed, dist) {
  let base = TERRAIN_STOPS[TERRAIN_STOPS.length - 1][1];
  for (let i = 0; i < TERRAIN_STOPS.length - 1; i++) {
    const [h0, c0] = TERRAIN_STOPS[i];
    const [h1, c1] = TERRAIN_STOPS[i + 1];
    if (h <= h1) {
      const t = clamp((h - h0) / (h1 - h0), 0, 1);
      base = [lerp(c0[0], c1[0], t), lerp(c0[1], c1[1], t), lerp(c0[2], c1[2], t)];
      break;
    }
  }
  const vary = 0.97 + hashRand(seed) * 0.06;
  const shade = clamp(1.04 - slope * 0.2, 0.83, 1.07) * vary;
  let lit = [base[0] * shade, base[1] * shade, base[2] * shade];
  if (DAWN > 0) lit = mixArr(lit, [lit[0] * 1.18 + 18, lit[1] * 0.99 + 5, lit[2] * 0.9], DAWN * 0.38);
  const fogT = clamp((dist - 650) / 3800, 0, 0.92);
  return mixRgb(lit, FOG, fogT);
}

function drawTerrainGrid(ctx, cam, step, extent) {
  const cx = Math.round(cam.pos.x / step) * step;
  const cz = Math.round(cam.pos.z / step) * step;
  const quads = [];
  const n = Math.floor(extent / step);
  // Sample heights once into a lattice, then emit quads far-to-near.
  const hs = [];
  for (let j = -n; j <= n + 1; j++) {
    hs[j + n] = [];
    for (let i = -n; i <= n + 1; i++) {
      hs[j + n][i + n] = terrainHeight(cx + i * step, cz + j * step);
    }
  }
  for (let j = -n; j < n; j++) {
    for (let i = -n; i < n; i++) {
      const x = cx + i * step, z = cz + j * step;
      const mx = x + step / 2, mz = z + step / 2;
      const dist = Math.hypot(mx - cam.pos.x, mz - cam.pos.z);
      if (dist > extent) continue;
      // Skip quads entirely behind the camera.
      const rel = (mx - cam.pos.x) * cam.fwd.x + (mz - cam.pos.z) * cam.fwd.z;
      if (rel < -step * 2) continue;
      quads.push({ i, j, x, z, dist });
    }
  }
  quads.sort((a, b) => b.dist - a.dist);
  for (const q of quads) {
    const h00 = hs[q.j + n][q.i + n], h10 = hs[q.j + n][q.i + n + 1];
    const h01 = hs[q.j + n + 1][q.i + n], h11 = hs[q.j + n + 1][q.i + n + 1];
    const pts = [
      cam.project({ x: q.x, y: h00, z: q.z }),
      cam.project({ x: q.x + step, y: h10, z: q.z }),
      cam.project({ x: q.x + step, y: h11, z: q.z + step }),
      cam.project({ x: q.x, y: h01, z: q.z + step }),
    ];
    if (pts.some((p) => !p)) continue;
    const hAvg = (h00 + h10 + h01 + h11) / 4;
    const slope = (Math.abs(h10 - h00) + Math.abs(h01 - h00)) / step;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let k = 1; k < 4; k++) ctx.lineTo(pts[k].x, pts[k].y);
    ctx.closePath();
    ctx.fillStyle = terrainColour(hAvg, slope, (q.x / step) * 31 + (q.z / step) * 57, q.dist);
    ctx.fill();
  }
}

// --- world objects, collected then drawn far-to-near ---

function collectHouses(cam, out, t) {
  for (const v of VILLAGES) {
    const vDist = Math.hypot(v.x - cam.pos.x, v.z - cam.pos.z);
    if (vDist > 3200) continue;
    // A pool of lamplight on the snow, visible long before the cabins are.
    out.push({ dist: vDist + 30, draw: (ctx) => {
      const c = cam.project({ x: v.x, y: v.pad + 2, z: v.z });
      if (!c) return;
      const r = clamp(240 * c.s, 14, 340);
      const g = ctx.createRadialGradient(c.x, c.y, 2, c.x, c.y, r);
      g.addColorStop(0, 'rgba(255,190,100,0.30)');
      g.addColorStop(0.55, 'rgba(255,170,80,0.12)');
      g.addColorStop(1, 'rgba(255,170,80,0)');
      ctx.save();
      ctx.translate(c.x, c.y); ctx.scale(1, 0.32); ctx.translate(-c.x, -c.y);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } });
    for (const house of housesOf(v)) {
      const dist = Math.hypot(house.x - cam.pos.x, house.z - cam.pos.z);
      if (dist > 2400) continue;
      out.push({ dist, draw: (ctx) => drawHouse(ctx, cam, house, v.hue, t) });
    }
  }
}

function drawHouse(ctx, cam, house, hue, t) {
  const c = Math.cos(house.rot), s = Math.sin(house.rot);
  const corner = (lx, ly, lz) => ({
    x: house.x + lx * c - lz * s, y: house.y + ly, z: house.z + lx * s + lz * c,
  });
  const w = house.w / 2, d = house.w * 0.38, h = house.h;
  const base = [corner(-w, 0, -d), corner(w, 0, -d), corner(w, 0, d), corner(-w, 0, d)];
  const eave = base.map((p) => ({ ...p, y: p.y + h }));
  const ridgeL = corner(-w, h + house.w * 0.3, 0);
  const ridgeR = corner(w, h + house.w * 0.3, 0);
  const faces = [
    { pts: [base[0], base[1], eave[1], eave[0]], col: `hsl(${hue},32%,26%)` },
    { pts: [base[1], base[2], eave[2], eave[1]], col: `hsl(${hue},30%,20%)` },
    { pts: [base[2], base[3], eave[3], eave[2]], col: `hsl(${hue},32%,23%)` },
    { pts: [base[3], base[0], eave[0], eave[3]], col: `hsl(${hue},30%,18%)` },
    { pts: [eave[0], eave[1], ridgeR, ridgeL], col: '#dfe8f4' },   // snowy roof
    { pts: [eave[2], eave[3], ridgeL, ridgeR], col: '#c3d2e6' },
  ];
  const projected = faces.map((f) => ({
    col: f.col,
    pts: f.pts.map((p) => cam.project(p)),
    z: Math.max(...f.pts.map((p) => Math.hypot(p.x - cam.pos.x, p.z - cam.pos.z))),
  })).filter((f) => f.pts.every(Boolean));
  projected.sort((a, b) => b.z - a.z);
  for (const f of projected) {
    ctx.beginPath();
    ctx.moveTo(f.pts[0].x, f.pts[0].y);
    for (let i = 1; i < f.pts.length; i++) ctx.lineTo(f.pts[i].x, f.pts[i].y);
    ctx.closePath();
    ctx.fillStyle = f.col;
    ctx.fill();
  }
  // Warm windows: two glowing dots on the cabin.
  const win = cam.project({ x: house.x, y: house.y + h * 0.55, z: house.z });
  if (win && win.z < 1500) {
    const r = Math.max(1.6, win.s * 1.5);
    ctx.globalAlpha = house.lit;
    ctx.fillStyle = '#ffca6a';
    ctx.beginPath(); ctx.arc(win.x - r * 1.6, win.y, r, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(win.x + r * 1.6, win.y, r, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.25 * house.lit;
    ctx.beginPath(); ctx.arc(win.x, win.y, r * 4.2, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.1 * house.lit;
    ctx.beginPath(); ctx.arc(win.x, win.y, r * 9, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  // Woodsmoke curling from the chimney when she's close enough to see it.
  if (t !== undefined) {
    const chim = cam.project({ x: house.x, y: house.y + h + house.w * 0.3, z: house.z });
    if (chim && chim.z < 950) {
      for (let i = 0; i < 4; i++) {
        const ph = (t * 0.16 + i / 4 + house.lit) % 1;
        const px = chim.x + ph * chim.s * 9;
        const py = chim.y - ph * chim.s * 15;
        ctx.globalAlpha = 0.2 * (1 - ph);
        ctx.fillStyle = '#dfe9f5';
        ctx.beginPath();
        ctx.arc(px, py, Math.max(1.5, chim.s * (1.6 + ph * 4.5)), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }
}

function collectTrees(cam, out) {
  const cell = 90;
  const ccx = Math.floor(cam.pos.x / cell), ccz = Math.floor(cam.pos.z / cell);
  const R = 15;
  for (let j = -R; j <= R; j++) {
    for (let i = -R; i <= R; i++) {
      const tree = treeInCell(ccx + i, ccz + j);
      if (!tree) continue;
      const dist = Math.hypot(tree.x - cam.pos.x, tree.z - cam.pos.z);
      if (dist > 1500 || dist < 25) continue;
      out.push({ dist, draw: (ctx) => drawTree(ctx, cam, tree) });
    }
  }
}

function drawTree(ctx, cam, tree) {
  const base = cam.project(tree);
  const top = cam.project({ x: tree.x, y: tree.y + 17 * tree.s, z: tree.z });
  if (!base || !top) return;
  const w = Math.max(1.5, base.s * 5.5 * tree.s);
  const fogT = clamp((base.z - 700) / 1400, 0, 0.8);
  ctx.fillStyle = mixRgb([18, 46, 44], FOG, fogT);
  for (let tier = 0; tier < 3; tier++) {
    const ty = lerp(base.y, top.y, tier / 3);
    const tw = w * (1 - tier * 0.26);
    ctx.beginPath();
    ctx.moveTo(base.x - tw, ty);
    ctx.lineTo(base.x + tw, ty);
    ctx.lineTo(base.x, lerp(base.y, top.y, (tier + 1.25) / 3));
    ctx.closePath();
    ctx.fill();
  }
  // Snow cap.
  ctx.fillStyle = mixRgb([210, 224, 242], FOG, fogT);
  ctx.beginPath();
  ctx.moveTo(base.x - w * 0.34, lerp(base.y, top.y, 0.78));
  ctx.lineTo(base.x + w * 0.34, lerp(base.y, top.y, 0.78));
  ctx.lineTo(base.x, top.y);
  ctx.closePath();
  ctx.fill();
}

function collectRunways(cam, out, t) {
  for (const r of RUNWAYS) {
    const dist = Math.hypot(r.x - cam.pos.x, r.z - cam.pos.z);
    if (dist > 4200) continue;
    out.push({ dist: dist + 40, draw: (ctx) => drawRunway(ctx, cam, r, t) });
  }
}

function drawRunway(ctx, cam, r, t) {
  const sin = Math.sin(r.heading), cos = Math.cos(r.heading);
  const pt = (along, across, y) => ({
    x: r.x + sin * along + cos * across,
    y: (y ?? r.y) + 0.6,
    z: r.z - cos * along + sin * across,
  });
  const L = r.length / 2, Wd = r.width / 2;
  const quad = (pts, fill) => {
    const p = pts.map((q) => cam.project(q));
    if (p.some((q) => !q)) return;
    ctx.beginPath();
    ctx.moveTo(p[0].x, p[0].y);
    for (let i = 1; i < p.length; i++) ctx.lineTo(p[i].x, p[i].y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  // Ploughed ice strip, darker than the snow around it.
  quad([pt(-L, -Wd), pt(L, -Wd), pt(L, Wd), pt(-L, Wd)], '#5a6d8c');
  quad([pt(-L, -Wd * 0.82), pt(L, -Wd * 0.82), pt(L, Wd * 0.82), pt(-L, Wd * 0.82)], '#7286a6');
  // Centreline dashes and threshold bars.
  for (let a = -L + 30; a < L - 20; a += 55) {
    quad([pt(a, -1.6), pt(a + 26, -1.6), pt(a + 26, 1.6), pt(a, 1.6)], '#f2f6ff');
  }
  for (const end of [-L + 12, L - 12]) {
    for (let k = -2; k <= 2; k++) {
      quad([pt(end - 9, k * 8 - 2.4), pt(end + 9, k * 8 - 2.4), pt(end + 9, k * 8 + 2.4), pt(end - 9, k * 8 + 2.4)], '#ffe9b0');
    }
  }
  // Edge lanterns, amber, with a green pair at each threshold.
  for (let a = -L; a <= L; a += 62) {
    for (const side of [-Wd - 4, Wd + 4]) {
      const p = cam.project(pt(a, side, r.y + 2.5));
      if (!p) continue;
      const rad = clamp(p.s * 1.7, 1.4, 7);
      ctx.globalAlpha = 0.32;
      ctx.fillStyle = '#ffb84a';
      ctx.beginPath(); ctx.arc(p.x, p.y, rad * 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#ffd98a';
      ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0, Math.PI * 2); ctx.fill();
    }
  }
  const pulse = 0.6 + 0.4 * Math.sin(t * 3);
  for (const end of [-L, L]) {
    for (const side of [-Wd, Wd]) {
      const p = cam.project(pt(end, side, r.y + 3));
      if (!p) continue;
      ctx.globalAlpha = pulse;
      ctx.fillStyle = '#3dff8e';
      ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.s * 2.2, 2, 9), 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
}

// The current objective, drawn big and glowing so it reads at a glance:
// a ring to thread, a lantern circle to drop on, or a beacon over the strip.
function drawObjective(ctx, cam, objective, t, alpha) {
  if (!objective) return;
  ctx.save();
  if (alpha !== undefined) ctx.globalAlpha = alpha;
  if (objective.type === 'ring') {
    const centre = cam.project(objective);
    if (!centre) return;
    const rPx = objective.r * centre.s;
    // Ring faces the pilot's route: draw it as a circle in screen space with
    // a soft glow, inner guide ring and four lantern studs.
    const glow = ctx.createRadialGradient(centre.x, centre.y, rPx * 0.7, centre.x, centre.y, rPx * 1.5);
    glow.addColorStop(0, 'rgba(64,255,190,0)');
    glow.addColorStop(0.72, 'rgba(64,255,190,0.20)');
    glow.addColorStop(1, 'rgba(64,255,190,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(centre.x, centre.y, rPx * 1.5, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = Math.max(3, rPx * 0.09);
    ctx.strokeStyle = '#3dffc0';
    ctx.beginPath(); ctx.arc(centre.x, centre.y, rPx, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = Math.max(1.5, rPx * 0.035);
    ctx.strokeStyle = 'rgba(220,255,240,0.85)';
    ctx.beginPath(); ctx.arc(centre.x, centre.y, rPx * 0.86, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const a = t * 0.9 + (i * Math.PI) / 2;
      ctx.fillStyle = '#ffe9b0';
      ctx.beginPath();
      ctx.arc(centre.x + Math.cos(a) * rPx, centre.y + Math.sin(a) * rPx, Math.max(2.5, rPx * 0.07), 0, Math.PI * 2);
      ctx.fill();
    }
    // Light pillar so the ring is findable from far off.
    const foot = cam.project({ x: objective.x, y: terrainHeight(objective.x, objective.z), z: objective.z });
    if (foot) {
      ctx.globalAlpha = 0.16 + 0.07 * Math.sin(t * 2.4);
      ctx.strokeStyle = '#3dffc0';
      ctx.lineWidth = Math.max(2, rPx * 0.16);
      ctx.beginPath(); ctx.moveTo(foot.x, foot.y); ctx.lineTo(centre.x, centre.y); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  } else {
    // Drop circle / landing beacon. The lantern ring is drawn at exactly
    // the judged radius (flight.js scores d <= o.r), so a cross inside the
    // painted circle always delivers; the dashed inner ring marks the
    // PERFECT bullseye (quality >= 0.68, i.e. d <= 0.32 r). A landing
    // objective paints no ground ellipse — the strip, its lanterns, the
    // approach lights and the glidepath gates are the marker.
    const y = objective.y + 1;
    if (objective.type === 'drop') {
      for (const [rr, style, width, dash] of [
        [objective.r, '#ffb84a', 4, []],
        [objective.r * 0.32, 'rgba(255,240,200,0.9)', 2.4, [7, 7]],
      ]) {
        const pts = [];
        for (let i = 0; i <= 44; i++) {
          const a = (i / 44) * Math.PI * 2;
          const p = cam.project({
            x: objective.x + Math.cos(a) * rr,
            y, z: objective.z + Math.sin(a) * rr,
          });
          if (p) pts.push(p);
        }
        if (pts.length > 4) {
          ctx.setLineDash(dash);
          ctx.lineWidth = width;
          ctx.strokeStyle = style;
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (const p of pts) ctx.lineTo(p.x, p.y);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
      // Lantern studs around the rim so the circle reads as lit ground.
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + t * 0.25;
        const p = cam.project({
          x: objective.x + Math.cos(a) * objective.r,
          y: y + 1.5, z: objective.z + Math.sin(a) * objective.r,
        });
        if (!p) continue;
        ctx.fillStyle = '#ffd98a';
        ctx.beginPath();
        ctx.arc(p.x, p.y, clamp(p.s * 1.6, 1.6, 6), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const top = cam.project({ x: objective.x, y: y + 190, z: objective.z });
    const foot = cam.project({ x: objective.x, y, z: objective.z });
    if (top && foot) {
      const grad = ctx.createLinearGradient(foot.x, foot.y, top.x, top.y);
      const col = objective.type === 'drop' ? '255,184,74' : '61,255,142';
      grad.addColorStop(0, `rgba(${col},0.26)`);
      grad.addColorStop(1, `rgba(${col},0)`);
      ctx.strokeStyle = grad;
      ctx.lineWidth = clamp(foot.s * 4.5, 2, 13);
      ctx.beginPath(); ctx.moveTo(foot.x, foot.y); ctx.lineTo(top.x, top.y); ctx.stroke();
    }
  }
  ctx.restore();
}

// Golden star stamps still waiting to be collected: a spinning star in a
// halo, bobbing gently so it reads as a pick-up, not scenery.
function drawStamps(ctx, cam, s, t) {
  for (const st of s.stamps || []) {
    if (st.got) continue;
    const bob = Math.sin(t * 1.8 + st.x * 0.01) * 3;
    const c = cam.project({ x: st.x, y: st.y + bob, z: st.z });
    if (!c || c.z > 3200) continue;
    const R = clamp(13 * c.s, 5, 46);
    const glow = ctx.createRadialGradient(c.x, c.y, 1, c.x, c.y, R * 2.1);
    glow.addColorStop(0, 'rgba(255,214,90,0.5)');
    glow.addColorStop(1, 'rgba(255,214,90,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(c.x, c.y, R * 2.1, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(t * 1.4 + st.z * 0.01);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const rr = i % 2 === 0 ? R : R * 0.45;
      const px = Math.cos(a) * rr, py = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#ffd65a';
    ctx.fill();
    ctx.strokeStyle = '#fff3c4';
    ctx.lineWidth = Math.max(1, R * 0.09);
    ctx.stroke();
    ctx.restore();
    // Faint pillar so a stamp is findable from down the fjord.
    const foot = cam.project({ x: st.x, y: terrainHeight(st.x, st.z), z: st.z });
    if (foot && c.z > 500) {
      ctx.globalAlpha = 0.1;
      ctx.strokeStyle = '#ffd65a';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(foot.x, foot.y); ctx.lineTo(c.x, c.y); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
}

// Slipstream gates still waiting: a gold double chevron hoop, visibly
// different from the mint mail rings — chevrons point the way the wind
// shoves, and the whole gate breathes so it reads as moving air.
function drawGates(ctx, cam, s, t) {
  for (const g of s.gates || []) {
    if (g.got) continue;
    const c = cam.project(g);
    if (!c || c.z > 3400) continue;
    const R = clamp(30 * c.s, 6, 190);
    const pulse = 0.78 + 0.22 * Math.sin(t * 3.4 + g.z * 0.01);
    const glow = ctx.createRadialGradient(c.x, c.y, R * 0.4, c.x, c.y, R * 1.7);
    glow.addColorStop(0, 'rgba(255,196,64,0)');
    glow.addColorStop(0.75, `rgba(255,196,64,${0.22 * pulse})`);
    glow.addColorStop(1, 'rgba(255,196,64,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(c.x, c.y, R * 1.7, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = pulse;
    ctx.strokeStyle = '#ffc440';
    ctx.lineWidth = Math.max(3, R * 0.1);
    ctx.beginPath(); ctx.arc(c.x, c.y, R, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,240,200,0.9)';
    ctx.lineWidth = Math.max(1.6, R * 0.045);
    ctx.beginPath(); ctx.arc(c.x, c.y, R * 0.8, 0, Math.PI * 2); ctx.stroke();
    // Three chevrons stacked inside, nudging upward as the wind streams.
    ctx.strokeStyle = '#ffe9a8';
    ctx.lineWidth = Math.max(2.2, R * 0.09);
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const drift = ((t * 0.9 + i / 3) % 1 - 0.5) * R * 0.5;
      const cy = c.y + (i - 1) * R * 0.42 - drift;
      const cw = R * 0.42, ch = R * 0.3;
      ctx.globalAlpha = pulse * (0.55 + 0.45 * Math.cos(drift / R * Math.PI));
      ctx.beginPath();
      ctx.moveTo(c.x - cw, cy + ch / 2);
      ctx.lineTo(c.x, cy - ch / 2);
      ctx.lineTo(c.x + cw, cy + ch / 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.lineCap = 'butt';
    // Faint pillar, gold like the stamp pillars but taller, so the racing
    // line can be picked out from down the fjord.
    const foot = cam.project({ x: g.x, y: terrainHeight(g.x, g.z), z: g.z });
    if (foot && c.z > 500) {
      ctx.globalAlpha = 0.12;
      ctx.strokeStyle = '#ffc440';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(foot.x, foot.y); ctx.lineTo(c.x, c.y); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
}

// Snow-goose flocks working the fjord: V formations circling the villages
// and the open channel, wings beating. Pure scenery with a heartbeat —
// they make the sky feel inhabited, and a flock crossing the ring line is
// the kind of frame a pilot remembers. Deterministic orbits, no state.
const FLOCKS = [
  { x: -20, y: 258, z: -760, r: 120, sp: 0.055, ph: 2.2 },
  { x: -470, y: 168, z: -1520, r: 95, sp: 0.065, ph: 0.6 },
  { x: 520, y: 332, z: -900, r: 90, sp: 0.05, ph: -0.7 },
  { x: -720, y: 150, z: 420, r: 110, sp: 0.06, ph: 1.4 },
  { x: 760, y: 180, z: -460, r: 105, sp: 0.058, ph: 3.6 },
  { x: 60, y: 300, z: 980, r: 130, sp: 0.048, ph: 5.1 },
  { x: -300, y: 340, z: -2050, r: 115, sp: 0.052, ph: 4.3 },
];
function drawBirds(ctx, cam, t) {
  ctx.save();
  ctx.lineCap = 'round';
  for (const f of FLOCKS) {
    const a = t * f.sp + f.ph;
    const cx = f.x + Math.cos(a) * f.r;
    const cz = f.z + Math.sin(a) * f.r * 0.72;
    const cy = f.y + Math.sin(t * 0.32 + f.ph) * 11;
    // Tangent of the orbit is the flock's heading; the V trails behind it.
    let dx = -Math.sin(a), dz = Math.cos(a) * 0.72;
    const dl = Math.hypot(dx, dz) || 1;
    dx /= dl; dz /= dl;
    const px = -dz, pz = dx; // lateral axis
    for (let i = 0; i < 9; i++) {
      const row = Math.ceil(i / 2);
      const side = i === 0 ? 0 : (i % 2 ? 1 : -1);
      const bx = cx - dx * row * 17 + px * side * row * 14;
      const bz = cz - dz * row * 17 + pz * side * row * 14;
      const by = cy + row * 1.6 + Math.sin(t * 2.1 + i * 1.3) * 1.2;
      const p = cam.project({ x: bx, y: by, z: bz });
      if (!p || p.z > 2700 || p.z < 45) continue;
      const span = clamp(7.5 * p.s, 3, 30);
      const flap = Math.sin(t * 7.5 + i * 0.85 + f.ph) * span * 0.34;
      const fogFade = clamp(1.15 - p.z / 2700, 0.25, 1);
      // Dark silhouette wings with a pale body — readable against aurora,
      // dawn sky and snow alike.
      ctx.globalAlpha = 0.88 * fogFade;
      ctx.strokeStyle = '#16263e';
      ctx.lineWidth = clamp(span * 0.15, 1.2, 3.6);
      ctx.beginPath();
      ctx.moveTo(p.x - span, p.y - flap);
      ctx.quadraticCurveTo(p.x - span * 0.45, p.y + span * 0.1, p.x, p.y);
      ctx.quadraticCurveTo(p.x + span * 0.45, p.y + span * 0.1, p.x + span, p.y - flap);
      ctx.stroke();
      ctx.fillStyle = '#e8eef6';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + span * 0.05, span * 0.24, span * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

// Speed streaks at the frame edges when she is truly moving — a dive or a
// slipstream boost should feel faster than cruise, not just read faster.
function drawSpeedStreaks(ctx, W, H, s, t) {
  const heat = clamp((s.speed - 70) / 38, 0, 1) + (s.boost > 0 ? 0.35 : 0);
  if (heat <= 0.03) return;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    const a = hashRand(i * 41 + 7) * Math.PI * 2;
    const phase = (t * (0.9 + hashRand(i * 13) * 0.7) + hashRand(i * 29)) % 1;
    const r0 = (0.34 + phase * 0.62) * Math.max(W, H) * 0.52;
    const len = (26 + phase * 90) * heat;
    const cx = W / 2 + Math.cos(a) * r0;
    const cy = H / 2 + Math.sin(a) * r0 * 0.72;
    ctx.globalAlpha = heat * 0.4 * Math.sin(phase * Math.PI);
    ctx.strokeStyle = s.boost > 0 ? '#ffe9a8' : '#eaf6ff';
    ctx.lineWidth = 1.6 + phase * 1.6;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len * 0.72);
    ctx.stroke();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

// Where a parcel dropped *now* would land: the same physics flight.js will
// apply, drawn as a dotted arc ending in a target cross — green inside the
// lantern circle, amber outside. Turns the drop from guesswork into flying.
function drawDropPredictor(ctx, cam, s) {
  const o = s.mission.objectives[s.objective];
  if (!o || o.type !== 'drop' || s.parcelsLeft <= 0) return;
  const cp = Math.cos(s.pitch);
  let px = s.pos.x, py = s.pos.y - 3, pz = s.pos.z;
  let vx = Math.sin(s.heading) * cp * s.speed;
  let vy = Math.sin(s.pitch) * s.speed - 2;
  let vz = -Math.cos(s.heading) * cp * s.speed;
  const pts = [];
  // Fine steps with the touchdown interpolated between the last two, so
  // the cross sits where flight.js will actually judge the landing —
  // a coarse dt overshoots the circle edge by metres at speed.
  const dt = 0.02;
  for (let i = 0; i < 900; i++) {
    const ox = px, oy = py, oz = pz;
    vy = Math.max(vy - 9.8 * dt, -17);
    vx *= (1 - 0.3 * dt); vz *= (1 - 0.3 * dt);
    vx += s.mission.wind * 0.35 * dt;
    px += vx * dt; py += vy * dt; pz += vz * dt;
    const ground = Math.max(terrainHeight(px, pz), 0) + 1;
    if (py <= ground) {
      const f = oy > py ? clamp((oy - ground) / (oy - py), 0, 1) : 0;
      px = ox + (px - ox) * f;
      pz = oz + (pz - oz) * f;
      py = ground;
      pts.push({ x: px, y: py, z: pz });
      break;
    }
    if (i % 8 === 0) pts.push({ x: px, y: py, z: pz });
  }
  const inside = Math.hypot(px - o.x, pz - o.z) <= o.r;
  ctx.save();
  ctx.lineCap = 'round';
  // Two passes: a dark underlay so the dots read against bright snow,
  // then the coloured dotted arc itself.
  for (const [style, width] of [['rgba(8,16,34,0.8)', 9],
      [inside ? '#3dffa0' : '#ffc86e', 5.6]]) {
    ctx.setLineDash([0.1, 11]);
    ctx.lineWidth = width;
    ctx.strokeStyle = style;
    ctx.beginPath();
    let started = false;
    for (const p of pts) {
      const q = cam.project(p);
      if (!q) continue;
      if (!started) { ctx.moveTo(q.x, q.y); started = true; } else ctx.lineTo(q.x, q.y);
    }
    ctx.stroke();
  }
  ctx.setLineDash([]);
  const land = cam.project({ x: px, y: Math.max(terrainHeight(px, pz), 0) + 1.5, z: pz });
  if (land) {
    const R = clamp(11 * land.s, 10, 40);
    ctx.strokeStyle = inside ? '#3dffa0' : '#ffc86e';
    ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.arc(land.x, land.y, R, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(land.x - R * 0.6, land.y); ctx.lineTo(land.x + R * 0.6, land.y);
    ctx.moveTo(land.x, land.y - R * 0.6); ctx.lineTo(land.x, land.y + R * 0.6);
    ctx.stroke();
  }
  ctx.restore();
}

// Glidepath gates on both approaches to the landing strip: fly through the
// shrinking green hoops and the descent angle is right — no more arriving
// over the threshold at 200 m wondering how to get down.
function drawGlideGates(ctx, cam, s, t) {
  const o = s.mission.objectives[s.objective];
  if (!o || o.type !== 'land') return;
  const r = o.runway;
  // Only the approach she is actually flying: gates beyond the far
  // threshold read as a stray string of little rings over the village.
  const along = (s.pos.x - r.x) * Math.sin(r.heading)
    - (s.pos.z - r.z) * Math.cos(r.heading);
  const side = along >= 0 ? 1 : -1;
  // Approach light row: sequenced white lanterns down the extended
  // centreline to the threshold, so the strip's line reads from far off.
  for (let k = 1; k <= 7; k++) {
    const dist = r.length / 2 + k * 78;
    const lx = r.x + Math.sin(r.heading) * dist * side;
    const lz = r.z - Math.cos(r.heading) * dist * side;
    const p = cam.project({ x: lx, y: r.y + 2.5, z: lz });
    if (!p || p.z > 3000) continue;
    const seq = 0.45 + 0.55 * Math.max(0, Math.sin(t * 5 - k * 0.9));
    ctx.globalAlpha = seq;
    ctx.fillStyle = '#fff6da';
    ctx.beginPath();
    ctx.arc(p.x, p.y, clamp(p.s * 2.1, 1.8, 8), 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = seq * 0.3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, clamp(p.s * 5.2, 4, 20), 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  for (let k = 1; k <= 3; k++) {
    const dist = r.length / 2 + k * 330;
    const gx = r.x + Math.sin(r.heading) * dist * side;
    const gz = r.z - Math.cos(r.heading) * dist * side;
    const gy = r.y + 4 + k * 330 * 0.085;
    const c = cam.project({ x: gx, y: gy, z: gz });
    if (!c || c.z > 2600) continue;
    const R = clamp((34 - k * 3) * c.s, 5, 150);
    const pulse = 0.62 + 0.2 * Math.sin(t * 2.6 - k);
    ctx.globalAlpha = pulse;
    ctx.strokeStyle = '#3dff8e';
    ctx.lineWidth = Math.max(2.6, R * 0.085);
    ctx.beginPath(); ctx.arc(c.x, c.y, R, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = pulse * 0.75;
    ctx.lineWidth = Math.max(1.6, R * 0.04);
    ctx.strokeStyle = 'rgba(220,255,238,0.9)';
    ctx.beginPath(); ctx.arc(c.x, c.y, R * 0.82, 0, Math.PI * 2); ctx.stroke();
    // Lantern studs on the hoop, like the mail rings, so it reads as a
    // gate to fly through rather than a target drawn on the snow.
    ctx.globalAlpha = Math.min(1, pulse + 0.25);
    ctx.fillStyle = '#ffe9b0';
    for (let i = 0; i < 6; i++) {
      const a = t * 0.7 + (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.arc(c.x + Math.cos(a) * R, c.y + Math.sin(a) * R,
        Math.max(2.2, R * 0.06), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

// Aurora and lamplight glittering on the fjord water: deterministic glints
// scattered along the channel, twinkling as she passes.
function drawWaterGlitter(ctx, cam, t) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const cellZ = 130;
  const z0 = Math.floor((cam.pos.z - 2600) / cellZ), z1 = Math.ceil((cam.pos.z + 2600) / cellZ);
  for (let j = z0; j <= z1; j++) {
    for (let i = 0; i < 7; i++) {
      const seed = j * 57 + i * 131;
      const z = j * cellZ + hashRand(seed) * cellZ;
      const x = fjordCentreX(z) + (hashRand(seed + 1) - 0.5) * 460;
      if (terrainHeight(x, z) > 1.5) continue;
      const p = cam.project({ x, y: 0.4, z });
      if (!p || p.z > 3000 || p.z < 60) continue;
      const tw = 0.5 + 0.5 * Math.sin(t * (1.6 + hashRand(seed + 2) * 2.4) + seed);
      const w = clamp(p.s * (5 + hashRand(seed + 3) * 9), 2, 26);
      const warm = hashRand(seed + 4) > 0.78;
      ctx.globalAlpha = (0.16 * tw * clamp(1 - p.z / 3000, 0, 1) + 0.03)
        * (1 + SURGE * 1.6); // surge light dances on the water
      ctx.fillStyle = DAWN > 0.4 ? '#ffb37a' : warm ? '#ffca6a' : '#4dffc8';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, w, Math.max(0.8, w * 0.16), 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

// --- particles: ring sparks, stamp bursts, snow spray, scrape embers ---
const particles = [];
let particleClock = 0;
// `now` is the render clock the burst is born into and `age` pre-ages it
// (screenshot poses freeze the clock, so a burst born at particleClock=0
// would otherwise be long dead on its first drawn frame).
export function spawnBurst(kind, pos, now, age) {
  if (!pos) return;
  const conf = {
    ring:    { n: 42, col: ['#3dffc0', '#ffe9b0', '#b8fff0'], speed: 26, life: 1.1, grav: -6, size: 2.6 },
    perfect: { n: 80, col: ['#ffd65a', '#3dffc0', '#ffffff'], speed: 38, life: 1.5, grav: -4, size: 3.2 },
    stamp:   { n: 46, col: ['#ffd65a', '#fff3c4', '#ffb84a'], speed: 22, life: 1.2, grav: -3, size: 3 },
    gate:    { n: 64, col: ['#ffc440', '#ffe9a8', '#3dffc0'], speed: 34, life: 1.2, grav: -2, size: 3.2 },
    skim:    { n: 54, col: ['#ffffff', '#eaf4ff', '#bfe0ff'], speed: 17, life: 1.1, grav: -12, size: 3.4 },
    parcel:  { n: 36, col: ['#ffffff', '#dfeaff', '#ffd98a'], speed: 13, life: 1.3, grav: -9, size: 3.4 },
    snow:    { n: 60, col: ['#ffffff', '#eaf4ff'], speed: 20, life: 1.4, grav: -11, size: 3.6 },
    scrape:  { n: 40, col: ['#ff9a5a', '#ffd65a', '#ff6a5a'], speed: 24, life: 0.8, grav: -14, size: 2.6 },
    surge:   { n: 110, col: ['#7dffd8', '#ffd65a', '#c9a0ff', '#ffffff'], speed: 44, life: 1.7, grav: -2, size: 3.4 },
    near:    { n: 30, col: ['#ffe9b0', '#eaf6ff'], speed: 20, life: 0.9, grav: -5, size: 2.6 },
  }[kind];
  if (!conf) return;
  if (now !== undefined) particleClock = now;
  const preAge = age || 0;
  for (let i = 0; i < conf.n; i++) {
    const a = Math.random() * Math.PI * 2;
    const up = Math.random() * 0.9 - 0.25;
    const sp = conf.speed * (0.35 + Math.random() * 0.85);
    const vx = Math.cos(a) * sp, vz = Math.sin(a) * sp;
    const vy = up * sp + conf.grav * preAge;
    particles.push({
      x: pos.x + vx * preAge,
      y: pos.y + up * sp * preAge + 0.5 * conf.grav * preAge * preAge,
      z: pos.z + vz * preAge,
      vx, vy, vz,
      born: particleClock - preAge, life: conf.life * (0.6 + Math.random() * 0.7),
      col: conf.col[i % conf.col.length], grav: conf.grav,
      size: conf.size * (0.6 + Math.random() * 0.9),
    });
  }
  if (particles.length > 900) particles.splice(0, particles.length - 900);
}

function drawParticles(ctx, cam, t) {
  const dt = clamp(t - particleClock, 0, 0.05);
  particleClock = t;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    const age = t - p.born;
    if (age > p.life) { particles.splice(i, 1); continue; }
    p.vy += p.grav * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    const q = cam.project(p);
    if (!q) continue;
    const fade = 1 - age / p.life;
    ctx.globalAlpha = fade * 0.9;
    ctx.fillStyle = p.col;
    const r = clamp(p.size * q.s * 0.42, 1, 5) * (0.5 + fade * 0.7);
    ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

// Wingtip vapour trails in chase view, fading behind her.
const trail = [];
function drawTrail(ctx, cam, s) {
  const rightX = Math.cos(s.heading), rightZ = Math.sin(s.heading);
  const spread = 5.4 * Math.cos(s.roll);
  const lift = -Math.sin(s.roll) * 5.4;
  const l = { x: s.pos.x - rightX * spread, y: s.pos.y - lift, z: s.pos.z - rightZ * spread };
  const r = { x: s.pos.x + rightX * spread, y: s.pos.y + lift, z: s.pos.z + rightZ * spread };
  const last = trail[trail.length - 1];
  if (!last || Math.hypot(s.pos.x - last.cx, s.pos.z - last.cz) > 7) {
    trail.push({ l, r, cx: s.pos.x, cz: s.pos.z });
    if (trail.length > 46) trail.shift();
  }
  if (last && Math.hypot(s.pos.x - last.cx, s.pos.z - last.cz) > 260) trail.length = 0;
  ctx.save();
  ctx.lineCap = 'round';
  for (const key of ['l', 'r']) {
    for (let i = 1; i < trail.length; i++) {
      const a = cam.project(trail[i - 1][key]);
      const b = cam.project(trail[i][key]);
      if (!a || !b) continue;
      const f = i / trail.length;
      ctx.globalAlpha = f * (0.34 + SURGE * 0.4);
      ctx.strokeStyle = SURGE > 0.25 ? '#7dffd8' : '#eaf6ff';
      ctx.lineWidth = 1 + f * (3.2 + SURGE * 2.4);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawParcels(ctx, cam, parcels) {
  for (const p of parcels) {
    const s = cam.project(p);
    if (!s) continue;
    const w = clamp(s.s * 5.2, 3, 42);
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(Math.sin(p.spin) * 0.5);
    ctx.fillStyle = '#c98d4e';
    ctx.fillRect(-w / 2, -w / 2, w, w);
    ctx.strokeStyle = '#7a4a26';
    ctx.lineWidth = Math.max(1, w * 0.12);
    ctx.beginPath();
    ctx.moveTo(-w / 2, 0); ctx.lineTo(w / 2, 0);
    ctx.moveTo(0, -w / 2); ctx.lineTo(0, w / 2);
    ctx.stroke();
    // Little red parachute canopy above the parcel.
    ctx.fillStyle = '#d84a4a';
    ctx.beginPath();
    ctx.arc(0, -w * 0.85, w * 0.85, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

// Snowfall streaks, denser in the storm mission.
function drawSnow(ctx, cam, t, storm) {
  const count = Math.round(26 + storm * 150);
  ctx.strokeStyle = 'rgba(240,248,255,0.5)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const speed = 130 + hashRand(i * 3) * 190 + storm * 260;
    const x = ((hashRand(i * 7) * cam.W + t * (30 + storm * 190) * (0.5 + hashRand(i))) % (cam.W + 60)) - 30;
    const y = ((hashRand(i * 11) * cam.H + t * speed) % (cam.H + 40)) - 20;
    const len = 4 + storm * 9 + hashRand(i * 13) * 5;
    ctx.moveTo(x, y);
    ctx.lineTo(x - len * (0.25 + storm * 0.8), y + len);
  }
  ctx.stroke();
}

// Full frame: sky, terrain, objects, objective, plane or cockpit, snow.
// view is 'chase' or 'cockpit'; s is the sortie state from flight.js.
export function renderScene(ctx, W, H, s, view, t) {
  const cam = new Camera(W, H);
  // The lens opens up as she speeds up: a dive or a slipstream boost
  // widens the field of view instead of only moving the needle. Screen
  // offset scales with focal length, so a wider view means a *shorter*
  // focal — divide, don't multiply.
  cam.focal /= 1 + clamp((s.speed - 62) / 46, 0, 1) * 0.15 + (s.boost > 0 ? 0.05 : 0);
  const storm = s.mission.storm;
  DAWN = s.mission.dawn || 0;
  SURGE = clamp(s.surgeGlow || 0, 0, 1);
  FOG = mixArr(FOG_NIGHT, FOG_DAWN, DAWN);
  if (view === 'cockpit') {
    cam.place(
      { x: s.pos.x, y: s.pos.y + 2.2, z: s.pos.z },
      s.heading, s.pitch * 0.92, s.roll * 0.85,
    );
  } else {
    const back = s.camBack ?? 30, up = s.camUp ?? 9;
    const cp = Math.cos(s.pitch * 0.65);
    cam.place(
      {
        x: s.pos.x - Math.sin(s.heading) * cp * back,
        y: s.pos.y - Math.sin(s.pitch * 0.65) * back + up,
        z: s.pos.z + Math.cos(s.heading) * cp * back,
      },
      s.heading, s.pitch * 0.62 - 0.045, s.roll * 0.5,
    );
  }

  drawSky(ctx, cam, t, storm);
  drawTerrainGrid(ctx, cam, 260, 5600);   // far ridges
  drawTerrainGrid(ctx, cam, 68, 2100);    // detailed near ground

  drawWaterGlitter(ctx, cam, t);

  const objects = [];
  collectRunways(cam, objects, t);
  collectHouses(cam, objects, t);
  collectTrees(cam, objects);
  objects.sort((a, b) => b.dist - a.dist);
  for (const o of objects) o.draw(ctx);
  drawBirds(ctx, cam, t);

  // Next objective faint behind the current one, so the route reads ahead.
  drawObjective(ctx, cam, s.mission.objectives[s.objective + 1], t, 0.3);
  const objective = s.mission.objectives[s.objective];
  drawObjective(ctx, cam, objective, t);
  drawGates(ctx, cam, s, t);
  drawStamps(ctx, cam, s, t);
  drawGlideGates(ctx, cam, s, t);
  drawDropPredictor(ctx, cam, s);
  drawParcels(ctx, cam, s.parcels);
  drawParticles(ctx, cam, t);
  if (view !== 'cockpit') drawTrail(ctx, cam, s);

  if (view === 'cockpit') {
    drawCockpit(ctx, W, H, s, t);
  } else {
    const planeAt = cam.project(s.pos);
    if (planeAt) {
      const scale = clamp(planeAt.s * 1.3, H * 0.034, H * 0.108);
      drawMailPlane(ctx, planeAt.x, planeAt.y, scale, s.roll, s.pitch, t, s.throttle);
    }
  }
  drawSnow(ctx, cam, t, storm);
  drawSpeedStreaks(ctx, W, H, s, t);
  return cam;
}
