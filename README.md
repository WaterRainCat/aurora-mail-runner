# Aurora Mail Runner

[![make.fun](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/WaterRainCat/aurora-mail-runner/rank.svg)](https://make.fun/badge/best-flight-game-20261220-1200/WaterRainCat/aurora-mail-runner/rank.svg)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/WaterRainCat/aurora-mail-runner/reward.svg)](https://make.fun/badge/best-flight-game-20261220-1200/WaterRainCat/aurora-mail-runner/reward.svg)

A polar-post flight game for the desktop browser. You fly a cream-and-crimson
mail plane on skis over a snow fjord under the aurora: thread glowing rings,
drop parcels onto the lantern circles of lit villages, collect the golden
star stamps, ride the gold slipstream gates for a burst of speed, skim the
snow low and fast, chain objectives into combos, charge the sky itself into
an **Aurora Surge** that doubles everything you score in the air — and
the touchdown itself, if you land while it still burns — and put
her down on an ice strip — before the tank runs dry. Snow-goose flocks work
the fjord alongside you. Five sorties from polar night to first light,
ending with a grand tour back south under the aurora crown.
Pure static files, no network, no libraries: a small software 3D renderer
on a 2D canvas and synthesised WebAudio sound.

![Mid-Aurora-Surge: sky ignited, a goose flock crossing the ring line, PERFECT ring doubled](screenshots/1-aurora-ring.jpg)

## The sorties

1. **First Light Run** — five aurora rings up the fjord in calm air, then a
   landing on the Nordlys ice strip.
2. **Fjord Parcels** — three parcel drops, one on each lit village
   circle in a crosswind, thread two rings, and land back at Home Field.
3. **Storm Lanterns** — seven small rings in gusting snow on a short tank.
4. **Dawn Express** — first light over the fjord: low canyon rings, three
   village drops in a freshening breeze, down at Nordlys by sunrise.
5. **Aurora Crown** — the finale flies the fjord the other way: southbound
   from beyond Nordlys at aurora peak, four village drops from Pine Hollow
   to Skarvik with rings between, and home to the Home Field strip.

Rings and drops pay more the nearer their centre you pass or land — dead
centre is **PERFECT** (+250), and even clipping past a ring's rim pays a
**near miss** (+75) once per ring. Chaining objectives inside the combo clock
builds a multiplier, and the ✦ star stamps floating off the direct line pay
200 each and refresh that clock (collect the full set for +500). The ◇ gold
**slipstream gates** on the racing line pay 150 and shove her faster for a
few seconds of free boost (thread every gate for +400), and holding her
fast and low over snow or water banks a **snow skim** (+100) — climb away
to re-arm it, then dive again.

Scoring in the air also charges the **⚡ Aurora Surge** meter under the
objective banner: ring/drop objectives +35 (PERFECT +45), stamps +25,
gates +20, skims +15, near misses +10. At 100% the sky ignites — curtains
swell and brighten, aurora motes rain past the plane, the water dances —
and **everything you score in the air — and the touchdown itself, if you
land while it still burns — doubles for 12 seconds** (only the finish
bonuses — time, fuel & hull, full stamp set, every gate — pay face
value). The meter never decays, so the craft is in
timing the ignition just before a rich stretch, or saving it so the
landing lands inside it: a PERFECT ring inside a
Surge is the biggest single payday on the fjord. The touchdown itself is
judged in three visible parts (sink, speed, centreline) and the debrief
shows the split, your Surge count and the bonus it banked. A clean finish
adds time, remaining-fuel and hull bonuses and a grade from D to S. Best
score per mission and seven pilot-log badges (Dead Centre, Combo ×5, Full
Stamp Set, Slipstream Rider, Snow Skimmer, Aurora Crown, Surge Rider) are
saved in your browser.

New pilot aids: a dotted arc shows exactly where a parcel dropped *now*
would land (green cross = inside the lanterns), green glidepath gates mark
the descent to each strip with an on-screen high/low/on-profile readout,
the next objective is previewed faintly beyond the current one, and an
edge chevron points at anything out of frame.

![Dropping on Nordlys at first light, dotted aim arc ending in a green cross inside the lantern circle](screenshots/2-parcel-drop.jpg)
![Final approach to the Nordlys strip, on glidepath through the gates](screenshots/3-final-approach.jpg)
![Aurora Crown finale mid-Surge, southbound: lining up on a gold slipstream gate with Lumen Bay beyond](screenshots/4-aurora-crown.jpg)

## Controls

| Input | Action |
|---|---|
| ↑ / ↓ | Pitch trim — hold to wind the nose up/down, release to hold the attitude (short taps for a gentle descent) |
| ← → or A / D | Bank (the bank is what turns her) |
| W / S (or Shift / Ctrl) | Throttle up / down |
| Mouse drag | Steer like a yoke |
| Mouse wheel | Trim the throttle |
| SPACE | Drop a mail parcel |
| C | Chase view ⇄ cockpit view |
| P or Esc | Pause |
| R | Restart the sortie |
| M | Mute |
| H | Pilot's handbook |

Slow flight stalls — nose down and add power. Parcels keep your speed and
drift with the wind; watch the dotted arc and release when its cross turns
green. Land slow, flat and along the lanterns, through the glidepath
gates; too high over the strip, circle once to lose height. Rough arrivals
cost hull.

## Run it

Serve `game/` with any static HTTP server and open `index.html`, e.g.
`python3 -m http.server -d game 8080`, then visit `http://localhost:8080`.
Everything loads from `game/` itself; it plays fully offline.

## Layout

- `game/index.html` + `game/src/` — the game, split by job: `world.js`
  (fjord, villages, missions), `flight.js` (flight model and sortie rules),
  `render3d.js` (software 3D), `planeArt.js` (aircraft and cockpit),
  `hud.js`, `screens.js`, `input.js`, `audio.js`, `main.js`.
- `main.ts` — the make.fun hand-in program: copies `game/` and
  `screenshots/` to `/output` and writes `dossier.json` via
  `vendor/makefun-game.ts`.
- `screenshots/` — four real frames of the game (`?shot=1..4` poses).

MIT licensed; see `LICENSE`. Built by WaterRainCat for the make.fun
best-flight-game bounty.
