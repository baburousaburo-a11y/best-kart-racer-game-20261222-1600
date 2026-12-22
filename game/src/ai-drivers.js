// The Lantern League: seven computer drivers with temperaments. Each aims at
// a point up the centreline with its own racing-line offset, brakes for the
// bends it can see coming, drifts the hairpins when it is feeling brave, and
// spends items with roughly human timing. A whisper of rubber-banding keeps
// the pack honest without ever teleporting anyone.

import { pointAt, angleDelta, clamp } from './track-geometry.js';
import { kartSpeed } from './kart-physics.js';
import { rngRange } from './rng.js';

export function makeTemperament(rng, difficulty) {
  return {
    skill: clamp(difficulty.aiSkill + rngRange(rng, -0.09, 0.09), 0.4, 1.05),
    lineOffset: rngRange(rng, -0.42, 0.42),   // preferred side of the road
    wanderPhase: rngRange(rng, 0, Math.PI * 2),
    aggression: rngRange(rng, 0.3, 1),        // item + overtaking appetite
    itemTimer: rngRange(rng, 1, 3),
    mistakeTimer: rngRange(rng, 6, 16),
    mistakeTime: 0,
  };
}

// How sharp is the road ahead? Sampled heading change over the next stretch.
function bendAhead(centreline, sampleIndex, lookaheadPx) {
  const { samples } = centreline;
  const count = samples.length;
  const steps = Math.max(2, Math.round(lookaheadPx / 14));
  const here = samples[sampleIndex % count].angle;
  const there = samples[(sampleIndex + steps) % count].angle;
  return angleDelta(here, there);
}

export function aiInput(race, kart, dt) {
  const ai = kart.ai;
  const { centreline } = race;
  const speed = kartSpeed(kart);

  // Occasional human wobble: a lifted throttle or a wide line for a moment.
  ai.mistakeTimer -= dt;
  if (ai.mistakeTimer <= 0) {
    ai.mistakeTimer = rngRange(race.rng, 7, 18) / ai.skill;
    ai.mistakeTime = rngRange(race.rng, 0.35, 0.8);
  }
  if (ai.mistakeTime > 0) ai.mistakeTime -= dt;
  const wobbling = ai.mistakeTime > 0;

  // Aim point: further ahead the faster we go, offset to the driver's line,
  // drifting gently side to side so the pack does not move as one train.
  const lookahead = clamp(120 + speed * 0.42, 140, 380);
  const wander = Math.sin(race.time * 0.35 + ai.wanderPhase) * 0.16;
  const targetFraction = (kart.lapS + lookahead) / centreline.length;
  const target = pointAt(centreline, targetFraction,
    clamp(ai.lineOffset + wander, -0.72, 0.72));

  // Overtaking: if a kart is right ahead, swing the aim point around it.
  let aimX = target.x;
  let aimY = target.y;
  for (const other of race.karts) {
    if (other === kart) continue;
    const dx = other.x - kart.x;
    const dy = other.y - kart.y;
    const dist = Math.hypot(dx, dy);
    const aheadDot = dx * Math.cos(kart.angle) + dy * Math.sin(kart.angle);
    if (dist < 120 && aheadDot > 30) {
      const side = (dx * -Math.sin(kart.angle) + dy * Math.cos(kart.angle)) > 0 ? -1 : 1;
      aimX += -Math.sin(kart.angle) * side * 66 * ai.aggression;
      aimY += Math.cos(kart.angle) * side * 66 * ai.aggression;
    }
  }

  const wantAngle = Math.atan2(aimY - kart.y, aimX - kart.x);
  const steerError = angleDelta(kart.angle, wantAngle);
  const steer = clamp(steerError * 2.1, -1, 1);

  // Braking: read the bend ahead and pick a target speed for it.
  const bend = Math.abs(bendAhead(centreline, kart.sampleIndex, 340));
  const bendFar = Math.abs(bendAhead(centreline, kart.sampleIndex, 560));
  const sharpness = Math.max(bend, bendFar * 0.8);
  let targetSpeed = 560 * ai.skill * race.difficulty.aiSpeed;
  if (sharpness > 0.55) targetSpeed = Math.min(targetSpeed, 560 - (sharpness - 0.55) * 330);
  if (wobbling) targetSpeed *= 0.82;

  // Rubber band, kept subtle: far behind gets a nudge, far ahead eases off.
  const gap = race.leaderProgress - kart.progress;
  if (gap > 1400) targetSpeed *= 1.045;
  else if (gap < -900) targetSpeed *= 0.975;

  const throttle = speed < targetSpeed - 12 ? 1 : speed > targetSpeed + 55 ? -0.75 : 0.25;
  const drift = sharpness > 0.95 && speed > 380 && ai.skill > 0.8 && !wobbling;

  // Items: spend them after a beat, bombs only with someone behind, seekers
  // only with someone ahead, turbos on the straights.
  ai.itemTimer -= dt;
  let useItem = false;
  if (kart.item && kart.itemRoulette <= 0 && ai.itemTimer <= 0) {
    const someoneBehind = race.karts.some((k) => k !== kart &&
      kart.progress - k.progress > 0 && kart.progress - k.progress < 700);
    const someoneAhead = race.karts.some((k) => k !== kart &&
      k.progress - kart.progress > 0 && k.progress - kart.progress < 2600);
    if (kart.item === 'bomb') useItem = someoneBehind || ai.aggression > 0.8;
    else if (kart.item === 'seeker') useItem = someoneAhead;
    else if (kart.item === 'turbo') useItem = sharpness < 0.5;
    else useItem = true;
    if (useItem) ai.itemTimer = rngRange(race.rng, 1.2, 3.2);
    else ai.itemTimer = 0.4;
  }

  return { throttle, steer, drift, useItem };
}
