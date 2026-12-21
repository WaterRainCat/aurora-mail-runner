# Aurora Mail Runner — design note

A polar-post flight game: one cream-and-crimson mail plane on skis, a fjord
of snow ridges and lit villages under the aurora, and five sorties that mix
ring-threading, parcel drops and ice-strip landings — the fourth at dawn,
the finale a grand tour back south under a crown of aurora.

## Why this shape

- **Readable at a glance.** Chase view with the aircraft in frame, a glowing
  ring or lantern circle ahead, and altitude / speed / heading always on the
  HUD — plus a cockpit view (C) with lit gauges for the same instruments.
- **Decisions, not just steering.** Throttle trades against fuel, bank is
  what turns her, slow flight stalls, parcels keep your speed and drift with
  the wind, and a landing is judged on speed, sink and alignment. Hull
  damage makes rough arrivals cost something without ending every mistake.
- **Five different sorties.** Calm ring run → crosswind parcel drops →
  gusting storm rings on a short tank → a dawn express mixing low canyon
  rings with three village drops → a southbound grand tour of four drops
  from Pine Hollow to Skarvik, each ending on a lantern-lit strip.
- **Reasons to fly the line.** Dead-centre passes pay PERFECT, chaining
  objectives inside the combo clock multiplies the take, golden star
  stamps off the direct route pay points and refresh the clock, gold
  slipstream gates on the racing line pay points and free boost speed,
  and holding her fast and low banks snow skims — so the fast line, the
  precise line and the greedy line are different flights. Seven pilot-log
  badges keep the feats between visits.
- **The sky is a resource.** Scoring in the air charges the Aurora Surge
  meter; at 100% the aurora ignites for 12 seconds — curtains swell,
  motes rain, water glitters — and in-air points and the touchdown
  itself double (only the finish bonuses — time, fuel & hull, full
  stamp set, every gate — pay face value). The meter never
  decays, so *when* you ignite it (just before a PERFECT ring, a drop, a
  gate chain, or the landing itself) is a routing decision on top of
  the flying. Near misses pay
  a little consolation and charge, and the touchdown is judged in three
  visible parts (sink / speed / centreline) shown on the debrief.
  Snow-goose flocks circling the villages keep the sky inhabited.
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
