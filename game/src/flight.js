// Flight model and sortie rules: throttle, pitch and bank with stall and
// fuel, ring threading, parcel drops, landings, damage and scoring. Pure
// simulation — rendering and sound only read the state this module keeps.

import { clamp, terrainHeight, runwayAt } from './world.js';

export const STALL_SPEED = 26;      // m/s; below this the nose drops
export const MAX_SPEED = 96;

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

function pushEvent(s, kind, text, points) {
  s.events.push({ kind, text, points: points || 0 });
  if (points) s.score += points;
}

// Advance the sortie by dt seconds under the pilot's input
// {pitch, roll, throttleDelta} each in -1..1 (throttleDelta scaled by dt).
export function stepFlight(s, input, dt) {
  if (s.finished) return;
  s.time += dt;
  s.dropCooldown = Math.max(0, s.dropCooldown - dt);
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
  const thrust = s.fuel > 0 ? s.throttle * 21 : 0;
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
  checkGround(s);
}

// Release a parcel: it keeps the plane's velocity, then gravity and drag
// take it. Judged where it lands against the current drop circle.
export function dropParcel(s) {
  if (s.finished || s.dropCooldown > 0 || s.parcelsLeft <= 0) return false;
  s.dropCooldown = 1.1;
  s.parcelsLeft -= 1;
  const f = forwardVector(s);
  s.parcels.push({
    x: s.pos.x, y: s.pos.y - 3, z: s.pos.z,
    vx: f.x * s.speed, vy: f.y * s.speed - 2, vz: f.z * s.speed,
    spin: 0,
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
      const o = s.mission.objectives[s.objective];
      if (o && o.type === 'drop') {
        const d = Math.hypot(p.x - o.x, p.z - o.z);
        if (d <= o.r) {
          const pts = Math.round(600 + 500 * (1 - d / o.r));
          pushEvent(s, 'good', `Delivered to ${o.label} — ${Math.round(d)} m from the lanterns`, pts);
          s.objective += 1;
        } else {
          pushEvent(s, 'bad', `Parcel missed ${o.label} by ${Math.round(d - o.r)} m`);
        }
      }
    }
  }
  s.parcels = s.parcels.filter((p) => !p.done || s.time - (p.doneAt ??= s.time) < 6);
}

function checkObjective(s) {
  const o = s.mission.objectives[s.objective];
  if (!o || o.type !== 'ring') return;
  const d = Math.hypot(s.pos.x - o.x, s.pos.y - o.y, s.pos.z - o.z);
  if (d < o.r) {
    const pts = Math.round(500 + 600 * (1 - d / o.r));
    pushEvent(s, 'good', d < o.r * 0.35 ? 'Dead centre through the ring' : 'Through the ring', pts);
    s.objective += 1;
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
      const softness = Math.round(500 + 500 * clamp(1 + sink / 7, 0, 1));
      pushEvent(s, 'good', `Touchdown on the ${strip.name}`, softness);
      s.objective += 1;
      finishSortie(s, true);
    } else {
      pushEvent(s, 'warn', `Down at ${strip.name} — mail still aboard, take off again`);
      s.speed = Math.max(s.speed, 30); // roll on and lift off again
      s.pitch = Math.max(s.pitch, 0.06);
    }
    return;
  }
  // Rough arrival.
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
    pushEvent(s, 'bad', `Scraped the ground — hull ${s.hull}%`);
  }
}

// Score the sortie: objective points already banked, plus time, fuel and
// hull bonuses on a clean finish.
export function finishSortie(s, success) {
  if (s.finished) return;
  s.finished = true;
  s.success = success;
  if (success) {
    const timeBonus = Math.max(0, Math.round((s.mission.par - s.time) * 6));
    const careBonus = Math.round(s.fuel * 4 + s.hull * 4);
    s.score += timeBonus + careBonus;
    s.bonus = { timeBonus, careBonus };
  }
}

export function gradeFor(s) {
  if (!s.success) return '—';
  const ratio = s.score / (s.mission.objectives.length * 950);
  if (ratio > 0.92) return 'S';
  if (ratio > 0.78) return 'A';
  if (ratio > 0.62) return 'B';
  if (ratio > 0.45) return 'C';
  return 'D';
}
