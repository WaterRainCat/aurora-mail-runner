# Aurora Mail Runner — design note

A polar-post flight game: one cream-and-crimson mail plane on skis, a fjord
of snow ridges and lit villages under the aurora, and three sorties that mix
ring-threading, parcel drops and ice-strip landings.

## Why this shape

- **Readable at a glance.** Chase view with the aircraft in frame, a glowing
  ring or lantern circle ahead, and altitude / speed / heading always on the
  HUD — plus a cockpit view (C) with lit gauges for the same instruments.
- **Decisions, not just steering.** Throttle trades against fuel, bank is
  what turns her, slow flight stalls, parcels keep your speed and drift with
  the wind, and a landing is judged on speed, sink and alignment. Hull
  damage makes rough arrivals cost something without ending every mistake.
- **Three different sorties.** Calm ring run → crosswind parcel drops →
  gusting storm rings on a short tank, each ending on a lantern-lit strip.
- **No dependencies.** A small software 3D renderer on a 2D canvas
  (heightfield terrain, painter's algorithm, fog), synthesised WebAudio
  engine/wind/chimes, and source split by job: `world`, `flight`,
  `render3d`, `planeArt`, `hud`, `screens`, `input`, `audio`, `main`.

## Scoring

Rings and drops pay more the nearer their centre you pass or land; a clean
finish adds time, remaining-fuel and hull bonuses, and a grade from D to S.
Best score per mission is kept in `localStorage`.
