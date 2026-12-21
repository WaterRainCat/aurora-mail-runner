// The polar fjord the mail plane flies over: a deterministic heightfield with a
// winding water channel, snow ridges, lit villages and two ice runways, plus
// the three mail missions flown across it. Coordinates are metres: x east,
// z south (so north is -z), y up. A heading of 0 points north.

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function smoothstep(a, b, v) {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
// Small deterministic hash so trees, houses and stars never move between frames.
export function hashRand(n) {
  let x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

// Villages hug the fjord shore; each is flattened into a pad with houses and
// warm windows. `pad` is the ground height the terrain blends to nearby.
export const VILLAGES = [
  { name: 'Skarvik',    x: -720, z:  420, pad: 16, houses: 14, hue: 28 },
  { name: 'Lumen Bay',  x:  760, z: -460, pad: 14, houses: 17, hue: 42 },
  { name: 'Nordlys',    x: -560, z: -1480, pad: 18, houses: 19, hue: 18 },
  { name: 'Ember Cove', x:  920, z: -2050, pad: 15, houses: 13, hue: 8 },
  { name: 'Pine Hollow',x: -1180, z: -2380, pad: 22, houses: 11, hue: 36 },
  { name: 'Home Field', x:  210, z:  1560, pad: 14, houses: 8, hue: 48 },
];

// Ice strips. heading is the direction of the strip's long axis (radians,
// 0 = north); landing either way along it counts.
export const RUNWAYS = [
  { name: 'Home Field strip', x: 0,    z: 1400,  y: 14, heading: 0, length: 560, width: 48 },
  { name: 'Nordlys strip',    x: -560, z: -1850, y: 18, heading: 0, length: 500, width: 44 },
];

// The fjord's centre line wanders east-west as it runs north.
export function fjordCentreX(z) {
  return 620 * Math.sin(z / 1750) + 240 * Math.sin(z / 640 + 1.7);
}

// Raw height before village/runway flattening: open water in the channel,
// snowy shoulders, then steep ridges, and a ring of far peaks at the map edge.
function rawHeight(x, z) {
  const dFjord = Math.abs(x - fjordCentreX(z));
  const ridge = Math.pow(Math.max(0, (dFjord - 330) / 950), 1.55) * 300;
  const hills = 26 * Math.sin(x / 430 + z / 610)
    + 17 * Math.sin(x / 215 - z / 330 + 2.1)
    + 9 * Math.sin((x + z) / 128 + 0.6);
  const shore = smoothstep(240, 760, dFjord);
  let h = -9 + ridge + hills * (0.25 + 0.75 * shore) + 34 * shore;
  const rEdge = Math.hypot(x, z + 400);
  h += Math.pow(Math.max(0, (rEdge - 4300) / 1600), 2) * 420;
  return h;
}

const PADS = [
  // Village pads blend wide and gentle, so a parcel run over the lanterns
  // is not also a brush with a mountainside.
  ...VILLAGES.map((v) => ({ x: v.x, z: v.z, y: v.pad, r: 380 })),
  ...RUNWAYS.map((r) => ({ x: r.x, z: r.z, y: r.y, r: 360 })),
];

// Ground height at a point, with pads blended in so villages and strips sit flat.
export function terrainHeight(x, z) {
  let h = rawHeight(x, z);
  for (const p of PADS) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < p.r) h = lerp(p.y, h, smoothstep(p.r * 0.45, p.r, d));
  }
  return h;
}

// Is this point on a runway surface (with a little margin)? Returns the strip.
export function runwayAt(x, z) {
  for (const r of RUNWAYS) {
    const dx = x - r.x, dz = z - r.z;
    const along = -dz * Math.cos(r.heading) + dx * Math.sin(r.heading);
    const across = dx * Math.cos(r.heading) + dz * Math.sin(r.heading);
    if (Math.abs(along) <= r.length / 2 && Math.abs(across) <= r.width / 2) return r;
  }
  return null;
}

// House plots for a village: a loose ring of cabins with lit windows, laid
// out once from the hash so every frame draws the same village.
const houseCache = new Map();
export function housesOf(village) {
  if (houseCache.has(village.name)) return houseCache.get(village.name);
  const houses = [];
  for (let i = 0; i < village.houses; i++) {
    const a = hashRand(village.x + i * 13) * Math.PI * 2;
    const dist = 55 + hashRand(village.z + i * 29) * 150;
    const hx = village.x + Math.cos(a) * dist;
    const hz = village.z + Math.sin(a) * dist * 0.8;
    houses.push({
      x: hx, z: hz, y: terrainHeight(hx, hz),
      w: 11 + hashRand(i * 7 + village.x) * 8,
      h: 7.5 + hashRand(i * 11 + village.z) * 5,
      rot: hashRand(i * 17) * Math.PI,
      lit: 0.55 + hashRand(i * 23) * 0.45,
    });
  }
  houseCache.set(village.name, houses);
  return houses;
}

// Pine trees on a jittered grid cell, only where the ground suits them.
export function treeInCell(cx, cz) {
  const seed = cx * 73856093 ^ cz * 19349663;
  if (hashRand(seed) < 0.42) return null;
  const x = cx * 90 + hashRand(seed + 1) * 70;
  const z = cz * 90 + hashRand(seed + 2) * 70;
  const y = terrainHeight(x, z);
  if (y < 10 || y > 190) return null;
  if (Math.abs(x - fjordCentreX(z)) < 300) return null;
  for (const p of PADS) if (Math.hypot(x - p.x, z - p.z) < 190) return null;
  return { x, y, z, s: 0.8 + hashRand(seed + 3) * 0.9 };
}

function ring(x, y, z, r) { return { type: 'ring', x, y, z, r }; }
// A golden star stamp floating off the direct line: optional, worth points,
// and it keeps the combo clock alive if you detour for it.
function stamp(x, y, z) { return { x, y, z }; }
// A slipstream gate on the racing line between objectives: thread the gold
// chevrons and the aurora wind shoves her faster for a few seconds — speed
// you can spend on the combo clock, if you dare fly the line to take it.
function gate(x, y, z) { return { x, y, z }; }
function drop(villageName) {
  const v = VILLAGES.find((s) => s.name === villageName);
  return { type: 'drop', x: v.x, y: v.pad, z: v.z, r: 95, label: villageName };
}
function land(runwayName) {
  const r = RUNWAYS.find((s) => s.name === runwayName);
  return { type: 'land', x: r.x, y: r.y, z: r.z, r: r.length / 2, label: runwayName, runway: r };
}

// Five sorties of rising difficulty. wind is a steady crosswind (m/s, +east),
// gust adds turbulence; fuel is in percent at take-off.
export const MISSIONS = [
  {
    id: 'first-light',
    title: '1 · First Light Run',
    brief: 'Thread five aurora rings up the fjord, then put her down on the Nordlys ice strip.',
    start: { x: 0, y: 250, z: 2050, heading: 0, speed: 52 },
    fuel: 100, wind: 0, gust: 0, storm: 0, dawn: 0, par: 150,
    stamps: [stamp(210, 265, 820), stamp(-430, 300, 140), stamp(90, 275, -500),
             stamp(-360, 320, -1080), stamp(-300, 250, -1560)],
    gates: [gate(0, 255, 760), gate(-40, 285, -480), gate(-380, 270, -1100)],
    objectives: [
      ring(60, 240, 1150, 46),
      ring(-260, 285, 480, 44),
      ring(300, 250, -160, 42),
      ring(-180, 310, -820, 40),
      ring(-520, 230, -1380, 38),
      land('Nordlys strip'),
    ],
  },
  {
    id: 'fjord-parcels',
    title: '2 · Fjord Parcels',
    brief: 'Drop a parcel on each lit village circle (SPACE), mind the crosswind, and land back home.',
    start: { x: 0, y: 300, z: 2150, heading: 0, speed: 55 },
    fuel: 88, wind: 6, gust: 0.35, storm: 0.25, dawn: 0.12, par: 210,
    stamps: [stamp(-380, 290, 900), stamp(430, 300, -300), stamp(620, 400, -1250),
             stamp(-240, 320, -700), stamp(160, 270, 700)],
    // The Ember Cove gates ride high: the straight line from Lumen Bay
    // crosses a 395 m ridge, and the return leg tops 331 m, so a gate at
    // cruising height would guide her straight into the mountainside.
    gates: [gate(-350, 285, 150), gate(500, 430, -950), gate(420, 395, -1600)],
    objectives: [
      drop('Skarvik'),
      ring(240, 270, -60, 40),
      drop('Lumen Bay'),
      drop('Ember Cove'),
      ring(-80, 300, -1150, 38),
      land('Home Field strip'),
    ],
  },
  {
    id: 'storm-lanterns',
    title: '3 · Storm Lanterns',
    brief: 'Seven small rings in gusting snow on a short tank. Gentle hands, steady throttle.',
    start: { x: 120, y: 330, z: 2250, heading: 0, speed: 58 },
    fuel: 64, wind: -9, gust: 1, storm: 1, dawn: 0, par: 200,
    stamps: [stamp(60, 340, 960), stamp(-180, 330, 320), stamp(120, 350, -260),
             stamp(-260, 340, -1420), stamp(-120, 300, -1880)],
    gates: [gate(-80, 330, 950), gate(-120, 335, -850), gate(-140, 300, -1900)],
    objectives: [
      ring(-140, 300, 1300, 34),
      ring(360, 360, 640, 32),
      ring(-420, 280, 60, 32),
      ring(180, 390, -560, 30),
      ring(-560, 300, -1120, 30),
      ring(240, 350, -1680, 28),
      ring(-480, 250, -2050, 28),
      land('Nordlys strip'),
    ],
  },
  {
    id: 'dawn-express',
    title: '4 · Dawn Express',
    brief: 'First light: low canyon rings, three village drops in a freshening breeze, down at Nordlys by sunrise.',
    start: { x: 0, y: 320, z: 2300, heading: 0, speed: 60 },
    fuel: 86, wind: 4, gust: 0.5, storm: 0.08, dawn: 1, par: 285,
    stamps: [stamp(-220, 300, 1750), stamp(300, 280, 760), stamp(-520, 260, -60),
             stamp(420, 320, -760), stamp(-60, 300, -1380), stamp(-760, 280, -1720)],
    gates: [gate(-40, 285, 700), gate(40, 270, -560), gate(-80, 275, -1450)],
    objectives: [
      ring(120, 290, 1420, 42),
      drop('Skarvik'),
      ring(-140, 235, -60, 36),       // low through the canyon narrows
      drop('Lumen Bay'),
      ring(180, 300, -1080, 34),
      drop('Nordlys'),
      ring(-320, 245, -1740, 32),
      land('Nordlys strip'),
    ],
  },
  {
    // The finale flies the fjord the other way: southbound from beyond
    // Nordlys at aurora peak, every shore village on the route — Pine
    // Hollow included at last — and home to the Home Field strip.
    id: 'aurora-crown',
    title: '5 · Aurora Crown',
    brief: 'Grand tour south under the aurora crown: four drops, Pine Hollow to Skarvik, rings between, then home.',
    start: { x: -650, y: 330, z: -2700, heading: Math.PI, speed: 60 },
    fuel: 96, wind: -5, gust: 0.55, storm: 0.18, dawn: 0.35, par: 300,
    stamps: [stamp(-980, 315, -2520), stamp(-80, 400, -2050), stamp(680, 432, -1620),
             stamp(-260, 300, -760), stamp(360, 275, 300), stamp(-420, 285, 1180)],
    // The Ember Cove crossing is flown high on purpose: the ridge between
    // the ring, the cove and the next ring tops out at 329–345 m on the
    // straight line, but she only turns for home once she is over the cove,
    // and that natural turn arc bulges out over 385–394 m ground. So the
    // gate, the stamps on this leg and the return ring all ride at
    // 400–435 m: following the markers — over the village, then turning —
    // keeps a positive margin over the arc as well as the straight line.
    gates: [gate(280, 435, -1980), gate(520, 275, -830),
            gate(-380, 260, 240), gate(-360, 250, 920)],
    objectives: [
      ring(-760, 300, -2280, 34),
      drop('Pine Hollow'),
      ring(-350, 370, -1850, 34),
      drop('Ember Cove'),
      ring(250, 430, -1200, 32),
      drop('Lumen Bay'),
      ring(-60, 245, 60, 32),        // low through the canyon, southbound
      drop('Skarvik'),
      land('Home Field strip'),
    ],
  },
];
