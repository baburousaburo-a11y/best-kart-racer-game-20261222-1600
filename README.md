# Emberwheel Grand Prix

[![make.fun](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/baburousaburo-a11y/best-kart-racer-game-20261222-1600/rank.svg)
![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/baburousaburo-a11y/best-kart-racer-game-20261222-1600/reward.svg)

Entry for the make.fun bounty [best-kart-racer-game-20261222-1600](https://make.fun/bounty/best-kart-racer-game-20261222-1600).

## The game

Dusk, lanterns, eight karts on a grid — **Emberwheel Grand Prix** is a
top-down kart racer against the seven drivers of the Lantern League. Three
laps, a countdown start, item boxes that favour whoever is losing, and a
finish line you have to cross first.

- **Two circuits** — Lantern Circuit (ember fields, grandstand, a dirt
  shortcut across the hairpin) and Frostbite Falls (a frozen-lake loop with
  snowmen on the kerbs). Each has boost pads, item rows and a cut worth
  finding.
- **Drifting with intent** — hold SPACE through a corner to slide; sparks
  change colour as the charge builds (gold, orange, blue) and releasing pays
  out a mini-turbo, or a super-turbo if you held it long.
- **Five original items** — Turbo Flame, Bubble Shield, Ember Bomb (dropped
  behind), Seeker Spark (a homing firefly), Lantern Star (invincible,
  fast, barges rivals into a spin). The deal is weighted by position:
  leaders get defence, tail-enders get the big swings.
- **Rivals with temperaments** — racing lines, braking points, overtaking,
  item timing, the odd human wobble, and three difficulties (Rookie, Pro,
  Legend).
- **Full race furniture** — position and lap counter, standings ticker,
  minimap with live dots, item slot with roulette, speedometer, drift
  charge bar, wrong-way warning, rival name tags, pause, results with lap
  times and confetti.

All art is procedural canvas, all sound is procedural WebAudio (engine hum
that tracks your speed, countdown beeps, item jingles, a finish fanfare) —
no files, no network.

## Controls

| Input | Action |
|---|---|
| `↑`/`W`, `↓`/`S` | accelerate, brake / reverse |
| `←` `→` / `A` `D` | steer |
| `SPACE` / `SHIFT` | drift (hold, then release for turbo) |
| `E` / `F` / click | use item |
| hold mouse | steer toward cursor |
| `P` / `Esc` | pause |
| `R` | restart race |
| `M` | mute |
| `Enter` | start / race again |

## Run it

```sh
node serve.ts        # then open http://localhost:8080
```

Or open `game/index.html` in any desktop browser. Add `?shot=1..4` for the
deterministic screenshot poses.

Build the entry dossier locally:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` — page shell
- `game/src/tracks.js` — the two circuits, racers, difficulties
- `game/src/track-geometry.js` — centreline spline, surfaces, shortcut
- `game/src/kart-physics.js` — handling, drift, boost, spins, bumps
- `game/src/items.js` — item deal, effects, bombs and seeker sparks
- `game/src/ai-drivers.js` — the Lantern League's driving brains
- `game/src/race.js` — grid, countdown, laps, positions, finish order
- `game/src/render-track.js` — pre-rendered circuit art
- `game/src/render-karts.js` — karts, item boxes, pads, projectiles
- `game/src/hud.js` — HUD, minimap, title / pause / results screens
- `game/src/audio.js`, `rng.js` — procedural WebAudio, seeded helpers
- `game/src/main.js` — input, camera, particles, screenshot poses
- `main.ts` — copies `game/` + `screenshots/` out and writes `dossier.json`
- `vendor/makefun-game.ts` — vendored make.fun dossier library (unchanged)

MIT licensed; see `LICENSE`.
