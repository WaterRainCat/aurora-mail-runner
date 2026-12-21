// Flight model and sortie rules: throttle, pitch and bank with stall and
// fuel, ring threading, parcel drops, landings, damage and scoring. Pure
// simulation — rendering and sound only read the state this module keeps.

import { clamp, terrainHeight, runwayAt } from './world.js';

export const STALL_SPEED = 26;      // m/s; below this the nose drops
export const MAX_SPEED = 108;       // reachable only in a dive or a slipstream

export function newSortie(mission) {
  return {
    mission,
    pos: { x: mission.start.x, y: mission.start.y, z: mission.start.z },
    heading: mission.start.heading, // radians, 0 = north, clockwise from above
    pitch: 0,                       // radians, + nose up
    roll: 0,                        // radians, + banked right
    speed: mission.start.speed,     // m/s along the flight path
    throttle: 0.62,                 // 0..1
    fuel: mission.fuel,             // percent
    hull: 100,                      // percent; hard arrivals and terrain cost hull
    objective: 0,                   // index into mission.objectives
    score: 0,
    time: 0,
    parcels: [],                    // falling mail parcels {x,y,z,vx,vy,vz}
    parcelsLeft: mission.objectives.filter((o) => o.type === 'drop').length + 2,
    events: [],                     // one-shot messages for HUD/sound: {kind, text}
    finished: false,
    crashed: false,
    landed: false,
    stallWarned: false,
    dropCooldown: 0,
    scrapeCooldown: 0, // grace after a scrape so one ridge cannot triple-hit
    combo: 0,            // consecutive objectives banked inside the combo clock
    comboTimer: 0,       // seconds left to keep the chain alive
    maxCombo: 0,
    perfects: 0,         // dead-centre rings / bullseye drops / greased landings
    stamps: (mission.stamps || []).map((st) => ({ ...st, got: false })),
    stampsGot: 0,
    gates: (mission.gates || []).map((g) => ({ ...g, got: false })),
    gatesGot: 0,
    boost: 0,            // seconds of slipstream shove left
    skims: 0,            // low snow-skim passes banked this sortie
    skimTime: 0,         // seconds held in the skim band on this pass
    skimArmed: true,     // a skim must be re-armed by climbing away
    surgeCharge: 0,      // 0..100 aurora charge; full charge ignites a Surge
    surge: 0,            // seconds of Aurora Surge left (in-air + touchdown ×2)
    surgeGlow: 0,        // 0..1 smoothed glow the renderer reads
    surges: 0,           // Surges ignited this sortie
    surgeBonus: 0,       // extra points the ×2 has paid this sortie
    surgeEarned: 0,      // extra points from the Surge currently burning
    landingBreakdown: null, // sink/speed/centre split of the touchdown
  };
}

export function forwardVector(s) {
  const cp = Math.cos(s.pitch);
  return {
    x: Math.sin(s.heading) * cp,
    y: Math.sin(s.pitch),
    z: -Math.cos(s.heading) * cp,
  };
}

// Vertical speed in m/s, for the HUD and the landing judgement.
export function sinkRate(s) { return Math.sin(s.pitch) * s.speed; }

// Distance and bearing to the current objective, for the HUD pointer.
export function objectiveInfo(s) {
  const o = s.mission.objectives[s.objective];
  if (!o) return null;
  const dx = o.x - s.pos.x, dy = o.y - s.pos.y, dz = o.z - s.pos.z;
  const dist = Math.hypot(dx, dy, dz);
  let bearing = Math.atan2(dx, -dz) - s.heading;
  while (bearing > Math.PI) bearing -= Math.PI * 2;
  while (bearing < -Math.PI) bearing += Math.PI * 2;
  return { objective: o, dist, bearing, dy };
}

function pushEvent(s, kind, text, points, pos) {
  s.events.push({ kind, text, points: points || 0, pos: pos || null, combo: s.combo });
  if (points) s.score += points;
}

// Bank an objective: quality 0..1 (1 = dead centre). Chaining objectives
// inside the combo clock multiplies the take, and a near-perfect pass pays
// a flat bonus — the reason to fly the line, not just near it.
function awardObjective(s, base, label, quality, pos, opts) {
  s.combo = s.comboTimer > 0 ? s.combo + 1 : 1;
  s.comboTimer = 50;
  s.maxCombo = Math.max(s.maxCombo, s.combo);
  const perfect = quality >= 0.68;
  if (perfect) s.perfects += 1;
  const comboBonus = Math.round(base * 0.18 * Math.min(s.combo - 1, 6));
  const perfectBonus = perfect ? 250 : 0;
  const tags = [];
  if (perfect) tags.push('PERFECT');
  if (s.combo >= 2) tags.push('COMBO ×' + s.combo);
  if (s.surge > 0) tags.push('SURGE ×2');
  const pts = payWithSurge(s, base + comboBonus + perfectBonus);
  pushEvent(s, perfect ? 'perfect' : 'good',
    label + (tags.length ? ' — ' + tags.join(' · ') : ''), pts, pos);
  // The objective that fills the meter pays normal points, then ignites
  // the Surge for whatever she flies next. The touchdown opts out: the
  // sortie ends on the strip, so charge banked there could only ignite
  // a Surge with nothing left to score — a free "1 ignited · +0 bonus"
  // (and a free Surge Rider badge) on the debrief.
  if (!opts || !opts.noCharge) addCharge(s, perfect ? 45 : 35, pos);
  return pts;
}

function breakCombo(s) { s.combo = 0; s.comboTimer = 0; }

// --- Aurora Surge: flying the line charges the sky -----------------------
// Airborne objectives, stamps, gates and skims feed the charge meter; at
// 100 the aurora ignites for 12 seconds and in-air points burn double —
// and so does the touchdown, if she lands while it still burns (only the
// finish bonuses — time, fuel & hull, stamp set, gates — pay face
// value). The charge does not decay and does not refill mid-Surge, so
// the play is to time the ignition just before a rich stretch, or save
// it for the landing — a PERFECT ring inside a Surge is the biggest
// single payday on the fjord.
export const SURGE_SECONDS = 12;

function payWithSurge(s, base) {
  if (s.surge <= 0) return base;
  s.surgeBonus += base;
  s.surgeEarned += base;
  return base * 2;
}

function addCharge(s, amount, pos) {
  if (s.surge > 0 || s.finished) return;
  s.surgeCharge = Math.min(100, s.surgeCharge + amount);
  if (s.surgeCharge >= 100) {
    s.surgeCharge = 0;
    s.surge = SURGE_SECONDS;
    s.surges += 1;
    s.surgeEarned = 0;
    pushEvent(s, 'surge',
      '⚡ AURORA SURGE — in-air + touchdown points ×2 for ' + SURGE_SECONDS + ' s', 0, pos);
  }
}

// Advance the sortie by dt seconds under the pilot's input
// {pitch, roll, throttleDelta} each in -1..1 (throttleDelta scaled by dt).
export function stepFlight(s, input, dt) {
  if (s.finished) return;
  s.time += dt;
  s.dropCooldown = Math.max(0, s.dropCooldown - dt);
  s.scrapeCooldown = Math.max(0, s.scrapeCooldown - dt);
  if (s.comboTimer > 0) {
    s.comboTimer -= dt;
    if (s.comboTimer <= 0) s.combo = 0;
  }
  if (s.surge > 0) {
    s.surge -= dt;
    if (s.surge <= 0) {
      s.surge = 0;
      pushEvent(s, 'surgeEnd',
        'Aurora Surge fades — +' + s.surgeEarned + ' bonus banked');
    }
  }
  // The sky brightens and dims smoothly around the Surge, never snapping.
  const glowTarget = s.surge > 0 ? 1 : 0;
  s.surgeGlow = clamp((s.surgeGlow || 0)
    + clamp(glowTarget - (s.surgeGlow || 0), -dt * 0.9, dt * 1.8), 0, 1);
  const m = s.mission;

  // --- controls: bank turns the plane, pitch trades speed for height ---
  const authority = clamp(s.speed / 55, 0.35, 1.15); // sluggish when slow
  s.roll += (input.roll * 0.95 - s.roll) * Math.min(1, dt * 3.2);
  s.heading += Math.sin(s.roll) * 0.62 * authority * dt;
  // Pitch is a trim, not a spring: holding ↑/↓ (or dragging the yoke) winds
  // the nose up or down gradually and releasing holds that attitude, so a
  // short tap sets a gentle descent a keyboard pilot can actually land with
  // instead of slamming to full deflection and sinking past the limit.
  s.pitch = clamp(s.pitch + input.pitch * 0.38 * authority * dt, -0.42, 0.42);
  s.throttle = clamp(s.throttle + input.throttleDelta * dt * 0.55, 0, 1);

  // --- engine, drag, gravity along the flight path, fuel burn ---
  // A slipstream gate's shove is free thrust: no fuel, just aurora wind.
  s.boost = Math.max(0, s.boost - dt);
  const thrust = (s.fuel > 0 ? s.throttle * 21 : 0) + (s.boost > 0 ? 10 : 0);
  const drag = 0.0038 * s.speed * s.speed + 1.2;
  s.speed += (thrust - drag - Math.sin(s.pitch) * 9.8) * dt;
  s.speed = clamp(s.speed, 8, MAX_SPEED);
  if (s.fuel > 0) s.fuel = Math.max(0, s.fuel - dt * (0.1 + s.throttle * 0.34));

  // --- stall: too slow and the nose falls until speed recovers ---
  if (s.speed < STALL_SPEED) {
    s.pitch = Math.max(-0.5, s.pitch - dt * 0.95);
    if (!s.stallWarned) { pushEvent(s, 'warn', 'STALL — nose down, add power'); s.stallWarned = true; }
  } else if (s.speed > STALL_SPEED + 6) s.stallWarned = false;

  // --- move, with crosswind and storm gusts pushing the airframe ---
  const f = forwardVector(s);
  const gust = m.gust * Math.sin(s.time * 1.7 + s.pos.z / 300) * 3.2;
  s.pos.x += (f.x * s.speed + m.wind + gust) * dt;
  s.pos.y += f.y * s.speed * dt + m.gust * Math.sin(s.time * 2.3) * 1.6 * dt;
  s.pos.z += f.z * s.speed * dt;
  s.pos.y = Math.min(s.pos.y, 900);

  stepParcels(s, dt);
  checkObjective(s);
  checkParcelsExhausted(s);
  checkStamps(s);
  checkGates(s);
  checkSkim(s, dt);
  checkGround(s);
}

// Release a parcel: it keeps the plane's velocity, then gravity and drag
// take it. Judged where it lands against the current drop circle.
export function dropParcel(s) {
  if (s.finished || s.dropCooldown > 0) return false;
  if (s.parcelsLeft <= 0) {
    s.dropCooldown = 0.9; // throttle the warning, not a silent dead key
    pushEvent(s, 'warn', 'No parcels left in the hold');
    return false;
  }
  s.dropCooldown = 1.1;
  s.parcelsLeft -= 1;
  const f = forwardVector(s);
  const cur = s.mission.objectives[s.objective];
  s.parcels.push({
    x: s.pos.x, y: s.pos.y - 3, z: s.pos.z,
    vx: f.x * s.speed, vy: f.y * s.speed - 2, vz: f.z * s.speed,
    spin: 0,
    // Judged against the objective that was current at release, never
    // against whatever objective happens to be current when it lands —
    // a second parcel in the air must not be scored on the next village.
    targetIdx: cur && cur.type === 'drop' ? s.objective : -1,
  });
  pushEvent(s, 'drop', 'Parcel away');
  return true;
}

function stepParcels(s, dt) {
  for (const p of s.parcels) {
    p.vy = Math.max(p.vy - 9.8 * dt, -17); // parachute terminal descent
    p.vx *= (1 - 0.3 * dt); p.vz *= (1 - 0.3 * dt);
    p.vx += s.mission.wind * 0.35 * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    p.spin += dt * 4;
    const ground = Math.max(terrainHeight(p.x, p.z), 0);
    if (p.y <= ground + 1 && !p.done) {
      p.done = true; p.y = ground + 1;
      // Only the parcel released for the still-current drop objective is
      // judged. One released earlier (its village already delivered by a
      // sister parcel, or released during a ring) just thuds into the snow
      // with no award and no combo penalty.
      const o = p.targetIdx === s.objective
        ? s.mission.objectives[s.objective] : null;
      if (o && o.type === 'drop') {
        const d = Math.hypot(p.x - o.x, p.z - o.z);
        if (d <= o.r) {
          const base = Math.round(600 + 500 * (1 - d / o.r));
          awardObjective(s, base,
            `Delivered to ${o.label} — ${Math.round(d)} m from the lanterns`,
            1 - d / o.r, { x: p.x, y: p.y, z: p.z });
          s.objective += 1;
        } else {
          breakCombo(s);
          pushEvent(s, 'bad', `Parcel missed ${o.label} by ${Math.round(d - o.r)} m`,
            0, { x: p.x, y: p.y, z: p.z });
        }
      }
    }
  }
  s.parcels = s.parcels.filter((p) => !p.done || s.time - (p.doneAt ??= s.time) < 6);
}

// No soft-lock: if the current objective needs a drop but the hold is
// empty and no parcel still in the air was released for it, the sortie
// cannot be completed — end it plainly instead of leaving her circling.
function checkParcelsExhausted(s) {
  if (s.finished) return;
  const o = s.mission.objectives[s.objective];
  if (!o || o.type !== 'drop' || s.parcelsLeft > 0) return;
  const inbound = s.parcels.some((p) => !p.done && p.targetIdx === s.objective);
  if (inbound) return;
  s.failReason = `Out of parcels for ${o.label} — the mail stays aboard`;
  pushEvent(s, 'bad', s.failReason + ' · R to refly');
  finishSortie(s, false);
}

function checkObjective(s) {
  const o = s.mission.objectives[s.objective];
  if (!o || o.type !== 'ring') { s._ringBest = null; return; }
  const d = Math.hypot(s.pos.x - o.x, s.pos.y - o.y, s.pos.z - o.z);
  // Judge the pass by the closest approach to the centre, not by the
  // distance at the rim where she first enters the ring's sphere.
  if (d < o.r * 1.7) {
    if (!s._ringBest || s._ringBest.idx !== s.objective) {
      s._ringBest = { idx: s.objective, minD: d };
    } else if (d < s._ringBest.minD) {
      s._ringBest.minD = d;
    }
    const best = s._ringBest.minD;
    // Near miss: she clipped past the rim without threading it. One small
    // consolation per ring (and a sip of aurora charge) so a brave line
    // that just misses still feels read by the game, not ignored.
    if (best >= o.r && best < o.r * 1.45 && d > best + 10
        && s._nearMissIdx !== s.objective) {
      s._nearMissIdx = s.objective; // once per ring, however often she circles
      const pts = payWithSurge(s, 75);
      pushEvent(s, 'near',
        `Near miss — ${Math.round(best - o.r)} m outside the rim`
        + (s.surge > 0 ? ' · SURGE ×2' : ''),
        pts, { x: o.x, y: o.y, z: o.z });
      addCharge(s, 10, { x: o.x, y: o.y, z: o.z });
    }
    const passed = best < o.r && (d > best + 7 || d > o.r * 1.15);
    if (passed) {
      const base = Math.round(500 + 600 * (1 - best / o.r));
      awardObjective(s, base,
        best < o.r * 0.35 ? 'Dead centre through the ring' : 'Through the ring',
        1 - best / o.r, { x: o.x, y: o.y, z: o.z });
      s.objective += 1;
      s._ringBest = null;
    }
  } else if (s._ringBest && s._ringBest.idx === s.objective && s._ringBest.minD >= o.r) {
    s._ringBest = null; // flew past outside the rim; a fresh approach re-arms
  }
}

// Golden star stamps: fly within 36 m to collect. They refresh the combo
// clock without advancing the objective list — a detour that pays.
function checkStamps(s) {
  for (const st of s.stamps) {
    if (st.got) continue;
    const d = Math.hypot(s.pos.x - st.x, s.pos.y - st.y, s.pos.z - st.z);
    if (d < 36) {
      st.got = true;
      s.stampsGot += 1;
      if (s.combo > 0) s.comboTimer = Math.max(s.comboTimer, 35);
      pushEvent(s, 'stamp',
        `Star stamp collected (${s.stampsGot}/${s.stamps.length})`
        + (s.surge > 0 ? ' · SURGE ×2' : ''),
        payWithSurge(s, 200), { x: st.x, y: st.y, z: st.z });
      addCharge(s, 25, { x: st.x, y: st.y, z: st.z });
    }
  }
}

// Slipstream gates: thread the gold chevrons (within 42 m of centre) for
// points, a burst of free speed and a refreshed combo clock. They sit on
// the racing line, so taking one is a choice to fly fast and exact.
function checkGates(s) {
  for (const g of s.gates) {
    if (g.got) continue;
    const d = Math.hypot(s.pos.x - g.x, s.pos.y - g.y, s.pos.z - g.z);
    if (d < 42) {
      g.got = true;
      s.gatesGot += 1;
      s.boost = 4.5;
      s.speed = Math.min(MAX_SPEED, s.speed + 11);
      if (s.combo > 0) s.comboTimer = Math.max(s.comboTimer, 32);
      pushEvent(s, 'gate',
        `Slipstream gate (${s.gatesGot}/${s.gates.length}) — boost!`
        + (s.surge > 0 ? ' · SURGE ×2' : ''),
        payWithSurge(s, 150), { x: g.x, y: g.y, z: g.z });
      addCharge(s, 20, { x: g.x, y: g.y, z: g.z });
    }
  }
}

// Snow skim: hold her fast and low — 6..30 m over snow or water at
// 48+ m/s — for a breath and the spray off her skis pays. Climbing past
// 48 m re-arms it, so the rhythm is dive, skim, climb, dive again; it
// never pays on a landing approach or over a strip, where low is just
// called landing.
function checkSkim(s, dt) {
  const agl = s.pos.y - Math.max(terrainHeight(s.pos.x, s.pos.z), 0);
  if (agl > 48) s.skimArmed = true;
  const o = s.mission.objectives[s.objective];
  const inBand = s.skimArmed && s.time > 5 && agl >= 6 && agl <= 30
    && s.speed >= 48 && (!o || o.type !== 'land') && !runwayAt(s.pos.x, s.pos.z);
  if (!inBand) { s.skimTime = Math.max(0, s.skimTime - dt * 2); return; }
  s.skimTime += dt;
  if (s.skimTime >= 1.5) {
    s.skimTime = 0;
    s.skimArmed = false;
    s.skims += 1;
    if (s.combo > 0) s.comboTimer = Math.max(s.comboTimer, 28);
    pushEvent(s, 'skim', `Snow skim ×${s.skims} — spray off the skis`
      + (s.surge > 0 ? ' · SURGE ×2' : ''),
      payWithSurge(s, 100), { x: s.pos.x, y: s.pos.y - 4, z: s.pos.z });
    addCharge(s, 15, { x: s.pos.x, y: s.pos.y, z: s.pos.z });
  }
}

// Ground contact: a gentle arrival on the right strip finishes the sortie;
// anything else is a scrape, a bounce, or the end of the mail run.
function checkGround(s) {
  const ground = Math.max(terrainHeight(s.pos.x, s.pos.z), 0);
  if (s.pos.y > ground + 2.2) return;
  const strip = runwayAt(s.pos.x, s.pos.z);
  const sink = sinkRate(s);
  const o = s.mission.objectives[s.objective];
  const aligned = strip && Math.abs(Math.sin(s.heading - strip.heading)) < 0.35;
  if (strip && aligned && s.speed < 58 && sink > -7 && Math.abs(s.roll) < 0.3) {
    s.pos.y = strip.y + 2.2;
    s.landed = true;
    if (o && o.type === 'land' && o.runway === strip) {
      // The touchdown is judged in three visible parts — how softly she
      // sank, how slowly she arrived, and how close to the centreline —
      // so the debrief can show exactly what a better arrival is worth.
      // Same 1000-point ceiling the old softness-only score had.
      const across = (s.pos.x - strip.x) * Math.cos(strip.heading)
        + (s.pos.z - strip.z) * Math.sin(strip.heading);
      const sinkQ = clamp(1 + sink / 7, 0, 1);
      const speedQ = clamp(1 - (s.speed - 30) / 28, 0, 1);
      const centreQ = clamp(1 - Math.abs(across) / (strip.width / 2), 0, 1);
      s.landingBreakdown = {
        sinkPts: Math.round(400 * sinkQ),
        speedPts: Math.round(300 * speedQ),
        centrePts: Math.round(300 * centreQ),
        sink, speed: s.speed, offset: Math.abs(across),
      };
      const base = s.landingBreakdown.sinkPts
        + s.landingBreakdown.speedPts + s.landingBreakdown.centrePts;
      awardObjective(s, base, `Touchdown on the ${strip.name}`,
        base / 1000, { x: s.pos.x, y: s.pos.y, z: s.pos.z }, { noCharge: true });
      s.objective += 1;
      finishSortie(s, true);
    } else {
      pushEvent(s, 'warn', `Down at ${strip.name} — mail still aboard, take off again`);
      s.speed = Math.max(s.speed, 30); // roll on and lift off again
      s.pitch = Math.max(s.pitch, 0.06);
    }
    return;
  }
  // Rough arrival. A short grace period after each scrape: bouncing along
  // a rising ridge must not stack three hull hits inside a second.
  if (s.scrapeCooldown > 0) {
    s.pos.y = ground + 4;
    s.pitch = Math.max(s.pitch, 0.1);
    return;
  }
  s.scrapeCooldown = 1.2;
  const severity = clamp((-sink - 4) / 14, 0, 1) + (strip ? 0 : 0.35);
  s.hull -= Math.round(18 + severity * 70);
  s.pos.y = ground + 3;
  s.pitch = Math.abs(s.pitch) * 0.4 + 0.08;
  s.speed *= 0.72;
  if (s.hull <= 0 || sink < -17) {
    s.hull = Math.max(0, s.hull);
    s.crashed = true;
    pushEvent(s, 'bad', strip ? 'Heavy arrival — the mail plane is done' : 'Into the snow — the mail plane is done');
    finishSortie(s, false);
  } else {
    breakCombo(s);
    pushEvent(s, 'bad', `Scraped the ground — hull ${s.hull}%`,
      0, { x: s.pos.x, y: s.pos.y, z: s.pos.z });
  }
}

// Score the sortie: objective points already banked, plus time, fuel &
// hull, stamp-set and gate finish bonuses on a clean finish — these
// always pay face value, Surge or no Surge.
export function finishSortie(s, success) {
  if (s.finished) return;
  s.finished = true;
  s.success = success;
  if (success) {
    const timeBonus = Math.max(0, Math.round((s.mission.par - s.time) * 6));
    const careBonus = Math.round(s.fuel * 4 + s.hull * 4);
    const stampBonus = s.stampsGot === s.stamps.length && s.stamps.length > 0 ? 500 : 0;
    const gateBonus = s.gatesGot === s.gates.length && s.gates.length > 0 ? 400 : 0;
    s.score += timeBonus + careBonus + stampBonus + gateBonus;
    s.bonus = { timeBonus, careBonus, stampBonus, gateBonus };
  }
}

export function gradeFor(s) {
  if (!s.success) return '—';
  const ratio = s.score / (s.mission.objectives.length * 950 + (s.gates || []).length * 120);
  if (ratio > 0.92) return 'S';
  if (ratio > 0.78) return 'A';
  if (ratio > 0.62) return 'B';
  if (ratio > 0.45) return 'C';
  return 'D';
}
