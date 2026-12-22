// Items: the comeback engine. Item boxes sit in rows across the road; driving
// through one spins a short roulette and deals an item weighted by position —
// leaders get defence, tail-enders get the big swings. Five originals:
//
//   Turbo Flame   a clean burst of boost
//   Bubble Shield blocks one hit, pops with a shove
//   Ember Bomb    dropped behind you, spins whoever clips it
//   Seeker Spark  a homing firefly that hunts the kart ahead
//   Lantern Star  brief invincibility, speed, and barge-through spins

import { pointAt, angleDelta, clamp } from './track-geometry.js';
import { startBoost } from './kart-physics.js';
import { rngPick } from './rng.js';

export const ITEMS = {
  turbo: { name: 'Turbo Flame', colour: '#ff8a3e', glyph: 'flame' },
  shield: { name: 'Bubble Shield', colour: '#6fd3e7', glyph: 'bubble' },
  bomb: { name: 'Ember Bomb', colour: '#4a4a58', glyph: 'bomb' },
  seeker: { name: 'Seeker Spark', colour: '#ffd98a', glyph: 'spark' },
  star: { name: 'Lantern Star', colour: '#ffe95e', glyph: 'star' },
};

// Weighted deal by race position (1 = leading). Comebacks live at the back.
const DEAL_TABLE = [
  ['shield', 'shield', 'bomb', 'turbo'],
  ['shield', 'bomb', 'turbo', 'turbo'],
  ['bomb', 'turbo', 'seeker', 'shield'],
  ['turbo', 'seeker', 'bomb', 'turbo'],
  ['seeker', 'turbo', 'star', 'bomb'],
  ['seeker', 'star', 'turbo', 'seeker'],
  ['star', 'seeker', 'turbo', 'star'],
  ['star', 'star', 'seeker', 'turbo'],
];

export function dealItem(rng, position) {
  const row = DEAL_TABLE[clamp(position - 1, 0, DEAL_TABLE.length - 1)];
  return rngPick(rng, row);
}

// Lay out the item boxes for a track: rows of four across the road.
export function makeItemBoxes(track, centreline) {
  const boxes = [];
  for (const fraction of track.itemRows) {
    for (const lateral of [-0.62, -0.21, 0.21, 0.62]) {
      const p = pointAt(centreline, fraction, lateral);
      boxes.push({ x: p.x, y: p.y, angle: p.angle, active: true, respawn: 0, spin: fraction * 9 + lateral * 3 });
    }
  }
  return boxes;
}

export function makeBoostPads(track, centreline) {
  return track.boostPads.map((pad) => {
    const p = pointAt(centreline, pad.at, pad.lateral);
    return { x: p.x, y: p.y, angle: p.angle, flash: 0 };
  });
}

// Fire the held item. Mutates the race's projectile/bomb lists; returns an
// event string for sound and particles, or null if nothing was held.
export function useItem(race, kart) {
  const item = kart.item;
  if (!item || kart.itemRoulette > 0 || kart.spinTime > 0) return null;
  kart.item = null;
  const hx = Math.cos(kart.angle);
  const hy = Math.sin(kart.angle);
  switch (item) {
    case 'turbo':
      startBoost(kart, 1.5, 'item');
      return 'turbo';
    case 'shield':
      kart.shieldTime = 9;
      return 'shield-up';
    case 'star':
      kart.starTime = 5.5;
      startBoost(kart, 5.5, 'item');
      return 'star';
    case 'bomb':
      race.bombs.push({
        x: kart.x - hx * 40, y: kart.y - hy * 40,
        vx: kart.vx * 0.25, vy: kart.vy * 0.25,
        owner: kart, age: 0, fuse: 14,
      });
      return 'bomb-drop';
    case 'seeker': {
      // Target the nearest kart ahead in race order; the spark homes gently.
      const ahead = race.karts
        .filter((k) => k !== kart && !k.finished && k.progress > kart.progress)
        .sort((a, b) => a.progress - b.progress)[0] || null;
      race.seekers.push({
        x: kart.x + hx * 34, y: kart.y + hy * 34,
        angle: kart.angle, speed: 640, owner: kart, target: ahead, age: 0,
      });
      return 'seeker-fire';
    }
    default:
      return null;
  }
}

// A hit lands unless a shield or star eats it. Returns what happened.
export function applyHit(kart) {
  if (kart.starTime > 0) return 'star-immune';
  if (kart.shieldTime > 0) {
    kart.shieldTime = 0;
    return 'shield-block';
  }
  if (kart.spinTime > 0) return 'already-spinning';
  kart.spinTime = 1.15;
  kart.drifting = false;
  kart.driftCharge = 0;
  kart.boostTime = 0;
  return 'spun';
}

// Advance bombs and seekers; collect hit events as { kart, result, by }.
export function stepProjectiles(race, dt) {
  const events = [];
  for (const bomb of race.bombs) {
    bomb.age += dt;
    bomb.fuse -= dt;
    bomb.x += bomb.vx * dt;
    bomb.y += bomb.vy * dt;
    bomb.vx *= Math.exp(-2.2 * dt);
    bomb.vy *= Math.exp(-2.2 * dt);
    if (bomb.age < 0.45) continue; // grace so you never bomb yourself
    for (const kart of race.karts) {
      if (kart === bomb.owner && bomb.age < 1.4) continue;
      if (Math.hypot(kart.x - bomb.x, kart.y - bomb.y) < 38) {
        events.push({ kart, result: applyHit(kart), by: bomb.owner, kind: 'bomb', x: bomb.x, y: bomb.y });
        bomb.fuse = 0;
        break;
      }
    }
  }
  race.bombs = race.bombs.filter((b) => b.fuse > 0);

  for (const spark of race.seekers) {
    spark.age += dt;
    if (spark.target && !spark.target.finished) {
      const want = Math.atan2(spark.target.y - spark.y, spark.target.x - spark.x);
      const turn = clamp(angleDelta(spark.angle, want), -2.6 * dt, 2.6 * dt);
      spark.angle += turn;
    }
    spark.speed = Math.min(880, spark.speed + 420 * dt);
    spark.x += Math.cos(spark.angle) * spark.speed * dt;
    spark.y += Math.sin(spark.angle) * spark.speed * dt;
    for (const kart of race.karts) {
      if (kart === spark.owner && spark.age < 0.6) continue;
      if (Math.hypot(kart.x - spark.x, kart.y - spark.y) < 34) {
        events.push({ kart, result: applyHit(kart), by: spark.owner, kind: 'seeker', x: spark.x, y: spark.y });
        spark.age = 99;
        break;
      }
    }
  }
  race.seekers = race.seekers.filter((s) => s.age < 6);
  return events;
}

// Item boxes and boost pads vs one kart. Returns pickup events.
export function checkPickups(race, kart, dt) {
  const events = [];
  for (const box of race.itemBoxes) {
    if (!box.active) continue;
    if (kart.item || kart.itemRoulette > 0) break;
    if (Math.hypot(kart.x - box.x, kart.y - box.y) < 40) {
      box.active = false;
      box.respawn = 4.5;
      kart.itemRoulette = 0.85;
      events.push('item-box');
      break;
    }
  }
  for (const pad of race.boostPads) {
    if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 46) {
      if (kart.boostTime < 0.55) events.push('boost-pad');
      startBoost(kart, 0.95, 'pad');
      pad.flash = 0.35;
    }
  }
  return events;
}

export function stepPickups(race, dt) {
  for (const box of race.itemBoxes) {
    if (!box.active) {
      box.respawn -= dt;
      if (box.respawn <= 0) box.active = true;
    }
  }
  for (const pad of race.boostPads) {
    if (pad.flash > 0) pad.flash -= dt;
  }
}
