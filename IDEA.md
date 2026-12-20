# Aurora Mail Runner — design note

A polar-post flight game: one cream-and-crimson mail plane on skis, a fjord
of snow ridges and lit villages under the aurora, and four sorties that mix
ring-threading, parcel drops and ice-strip landings — the last at dawn,
with the sun rising over the ridge and the aurora fading.

## Why this shape

- **Readable at a glance.** Chase view with the aircraft in frame, a glowing
  ring or lantern circle ahead, and altitude / speed / heading always on the
  HUD — plus a cockpit view (C) with lit gauges for the same instruments.
- **Decisions, not just steering.** Throttle trades against fuel, bank is
  what turns her, slow flight stalls, parcels keep your speed and drift with
  the wind, and a landing is judged on speed, sink and alignment. Hull
  damage makes rough arrivals cost something without ending every mistake.
- **Four different sorties.** Calm ring run → crosswind parcel drops →
  gusting storm rings on a short tank → a dawn express mixing low canyon
  rings with three village drops, each ending on a lantern-lit strip.
- **Reasons to fly the line.** Dead-centre passes pay PERFECT, chaining
  objectives inside the combo clock multiplies the take, and golden star
  stamps off the direct route pay points and refresh the clock — so the
  fast line, the precise line and the greedy line are different flights.
- **Guidance, not guesswork.** A dotted arc predicts where a parcel dropped
  now would land; glidepath gates plus a high/low/on-profile readout fix
  the classic "over the threshold at 200 m" arrival; the next objective is
  previewed beyond the current one and an edge chevron catches the rest.
- **No dependencies.** A small software 3D renderer on a 2D canvas
  (heightfield terrain, painter's algorithm, fog), synthesised WebAudio
  engine/wind/chimes, and source split by job: `world`, `flight`,
  `render3d`, `planeArt`, `hud`, `screens`, `input`, `audio`, `main`.

## Scoring

Rings and drops pay more the nearer their centre you pass or land (judged
by closest approach, not rim entry); PERFECT, combo and stamp bonuses stack
on top, and a clean finish adds time, remaining-fuel and hull bonuses and a
grade from D to S. Best score per mission is kept in `localStorage`.
