# Aurora Mail Runner

[![make.fun](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/WaterRainCat/aurora-mail-runner/rank.svg)](https://make.fun/badge/best-flight-game-20261220-1200/WaterRainCat/aurora-mail-runner/rank.svg)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/WaterRainCat/aurora-mail-runner/reward.svg)](https://make.fun/badge/best-flight-game-20261220-1200/WaterRainCat/aurora-mail-runner/reward.svg)

A polar-post flight game for the desktop browser. You fly a cream-and-crimson
mail plane on skis over a snow fjord under the aurora: thread glowing rings,
drop parcels onto the lantern circles of lit villages, and put her down on an
ice strip — before the tank runs dry. Pure static files, no network, no
libraries: a small software 3D renderer on a 2D canvas and synthesised
WebAudio sound.

![Threading an aurora ring over the fjord](screenshots/1-aurora-ring.jpg)

## The sorties

1. **First Light Run** — five aurora rings up the fjord in calm air, then a
   landing on the Nordlys ice strip.
2. **Fjord Parcels** — drop a parcel on each lit village circle in a
   crosswind, thread two rings, and land back at Home Field.
3. **Storm Lanterns** — seven small rings in gusting snow on a short tank.

Rings and drops pay more the nearer their centre you pass or land; a clean
finish adds time, remaining-fuel and hull bonuses and a grade from D to S.
Best score per mission is saved in your browser.

![Dropping a parcel over Lumen Bay](screenshots/2-parcel-drop.jpg)
![Final approach to the Nordlys strip](screenshots/3-final-approach.jpg)
![Storm cockpit, gauges lit](screenshots/4-storm-cockpit.jpg)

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
drift with the wind, so release early. Land slow, flat and along the
lanterns; rough arrivals cost hull.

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
