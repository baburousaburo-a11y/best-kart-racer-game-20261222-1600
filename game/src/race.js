// The race itself: grid, countdown, laps, positions, finish order. Pure
// logic with no DOM — main.js feeds it inputs and draws what it says, and the
// playtest drives whole races through it in Node to prove a finish is real.

import { RACERS, ROAD_HALF_WIDTH } from './tracks.js';
import { buildCentreline, pointAt, nearestOnTrack, surfaceAt, clamp } from './track-geometry.js';
import { makeKart, stepKart, collideKarts, facingRoad } from './kart-physics.js';
import { makeItemBoxes, makeBoostPads, dealItem, useItem, stepProjectiles, checkPickups, stepPickups } from './items.js';
import { makeTemperament, aiInput } from './ai-drivers.js';
import { makeRng } from './rng.js';

export const COUNTDOWN_SECONDS = 3.6;

// Grid slots: two columns behind the start line, player in slot 4 (5th) so
// there is a pack to chase and a pack to hold off.
const GRID = [
  { back: 70, side: -0.42 }, { back: 70, side: 0.42 },
  { back: 165, side: -0.42 }, { back: 165, side: 0.42 },
  { back: 260, side: -0.42 }, { back: 260, side: 0.42 },
  { back: 355, side: -0.42 }, { back: 355, side: 0.42 },
];
export const PLAYER_SLOT = 4;

export function makeRace(track, difficulty, seed = 1) {
  const centreline = buildCentreline(track);
  const rng = makeRng(seed);
  const race = {
    track,
    difficulty,
    centreline,
    rng,
    seed,
    phase: 'countdown', // countdown -> racing -> finished (player done)
    countdown: COUNTDOWN_SECONDS,
    time: 0,
    karts: [],
    itemBoxes: makeItemBoxes(track, centreline),
    boostPads: makeBoostPads(track, centreline),
    bombs: [],
    seekers: [],
    events: [],         // drained by main.js each frame for sound/particles
    leaderProgress: 0,
    finishOrder: [],
    message: null,      // { text, until } centre-screen banner
  };

  // Shuffle the AI into the other seven slots; the player keeps slot 4.
  const aiRacers = RACERS.slice(1);
  for (let i = aiRacers.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [aiRacers[i], aiRacers[j]] = [aiRacers[j], aiRacers[i]];
  }
  let aiIndex = 0;
  for (let slot = 0; slot < 8; slot++) {
    const isPlayer = slot === PLAYER_SLOT;
    const racer = isPlayer ? RACERS[0] : aiRacers[aiIndex++];
    const kart = makeKart(racer, slot);
    const grid = GRID[slot];
    const spot = pointAt(centreline, -grid.back / centreline.length, grid.side);
    kart.x = spot.x;
    kart.y = spot.y;
    kart.angle = spot.angle;
    kart.sampleIndex = spot.index;
    kart.lapS = centreline.length - grid.back;
    kart.progress = -grid.back;
    kart.isPlayer = isPlayer;
    // Everyone gets a temperament: the player's only wakes up after the
    // finish, to cruise the kart while the results are on screen.
    kart.ai = makeTemperament(rng, difficulty);
    race.karts.push(kart);
  }
  race.player = race.karts[PLAYER_SLOT];
  updatePositions(race);
  return race;
}

export function updatePositions(race) {
  const sorted = race.karts.slice().sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  sorted.forEach((kart, i) => { kart.position = i + 1; });
  race.leaderProgress = sorted[0] ? sorted[0].progress : 0;
  race.standings = sorted;
  return sorted;
}

// Advance one kart's lap bookkeeping from its centreline position. Progress
// unwraps the arc length so crossing the line (either way) is handled, and
// the shortcut still counts because it rejoins further around the lap.
function trackProgress(race, kart) {
  const { centreline, track } = race;
  const near = nearestOnTrack(centreline, kart.x, kart.y, kart.sampleIndex);
  kart.sampleIndex = near.index;
  kart.roadAngle = near.angle;
  kart.lateral = near.lateral;
  // Progress accumulates the wrapped per-frame delta of arc length, starting
  // negative on the grid: 0 is the start line, laps*length is the finish.
  const s = ((near.s % centreline.length) + centreline.length) % centreline.length;
  let delta = s - kart.lapS;
  if (delta < -centreline.length / 2) delta += centreline.length;
  else if (delta > centreline.length / 2) delta -= centreline.length;
  kart.progress += delta;
  kart.lapS = s;

  if (!kart.finished && kart.progress >= track.laps * centreline.length) {
    kart.finished = true;
    kart.finishTime = race.time;
    kart.lapTimes.push(race.time - kart.lapStart);
    race.finishOrder.push(kart);
    race.events.push({ type: 'finish', kart });
    if (kart.isPlayer) race.phase = 'finished';
  } else if (!kart.finished) {
    const lapNow = clamp(Math.floor(kart.progress / centreline.length) + 1, 1, track.laps);
    if (lapNow > kart.lap) {
      kart.lap = lapNow;
      // Record each lap once, even if a shunt sends the kart back over the
      // line and across again.
      if (kart.lapTimes.length < lapNow - 1) {
        kart.lapTimes.push(race.time - kart.lapStart);
        kart.lapStart = race.time;
      }
      race.events.push({ type: 'lap', kart, lap: lapNow });
      if (kart.isPlayer) {
        race.message = {
          text: lapNow === track.laps ? 'FINAL LAP!' : `LAP ${lapNow} / ${track.laps}`,
          until: race.time + 2.2,
        };
      }
    }
  }
}

// One fixed step of the whole race. `playerInput` drives the player's kart;
// everyone else is AI. Events accumulate in race.events for the presenter.
export function stepRace(race, playerInput, dt) {
  if (race.phase === 'countdown') {
    race.countdown -= dt;
    const shown = Math.ceil(race.countdown - 0.6);
    if (shown !== race.countdownShown && shown >= 0) {
      race.countdownShown = shown;
      race.events.push({ type: 'countdown', value: shown });
    }
    if (race.countdown <= 0) {
      race.phase = 'racing';
      race.time = 0;
      for (const kart of race.karts) kart.lapStart = 0;
      race.message = { text: 'GO!', until: 1.1 };
      race.events.push({ type: 'go' });
    }
    return;
  }

  race.time += dt;
  stepPickups(race, dt);

  for (const kart of race.karts) {
    let input;
    if (kart.isPlayer) {
      input = playerInput;
      if (input.useItem) {
        const used = useItem(race, kart);
        if (used) race.events.push({ type: 'item-use', kart, item: used });
      }
    } else {
      input = aiInput(race, kart, dt);
      if (input.useItem) {
        const used = useItem(race, kart);
        if (used) race.events.push({ type: 'item-use', kart, item: used });
      }
    }
    if (kart.finished) {
      // Finished karts cruise on autopilot so the world stays alive.
      if (kart.isPlayer) input = aiInput(race, kart, dt);
      input = { ...input, throttle: Math.min(input.throttle, 0.55), useItem: false };
    }

    const surface = surfaceAt(race.track, race.centreline, kart.x, kart.y, kart.sampleIndex);
    const physicsEvents = stepKart(kart, input, surface.kind, dt);
    for (const type of physicsEvents) race.events.push({ type, kart });

    // Keep karts inside the world with a soft wall at the fence line.
    kart.x = clamp(kart.x, 60, race.track.world.width - 60);
    kart.y = clamp(kart.y, 60, race.track.world.height - 60);

    // Item roulette resolves into a dealt item.
    if (kart.itemRoulette > 0) {
      kart.itemRoulette -= dt;
      if (kart.itemRoulette <= 0) {
        kart.item = dealItem(race.rng, kart.position);
        race.events.push({ type: 'item-dealt', kart, item: kart.item });
      }
    }

    for (const type of checkPickups(race, kart, dt)) {
      race.events.push({ type, kart });
    }
    trackProgress(race, kart);
  }

  for (let i = 0; i < race.karts.length; i++) {
    for (let j = i + 1; j < race.karts.length; j++) {
      const hit = collideKarts(race.karts[i], race.karts[j]);
      if (hit && hit.spun) race.events.push({ type: 'spin', kart: hit.spun, by: hit.by, kind: 'star' });
      else if (hit && hit.bumped) race.events.push({ type: 'bump', kart: race.karts[i] });
    }
  }

  for (const hit of stepProjectiles(race, dt)) {
    race.events.push({ type: 'hit', ...hit });
  }

  updatePositions(race);

  // Wrong-way detection for the player's banner.
  const player = race.player;
  race.wrongWay = !player.finished && race.phase === 'racing' &&
    !facingRoad(player, player.roadAngle ?? player.angle) &&
    Math.hypot(player.vx, player.vy) > 130;
}

export function formatTime(seconds) {
  if (seconds == null || !isFinite(seconds)) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export { ROAD_HALF_WIDTH };
