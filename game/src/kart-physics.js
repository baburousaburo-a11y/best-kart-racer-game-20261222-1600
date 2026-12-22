// Kart handling: an arcade bicycle-ish model with real drift. The kart has a
// heading and a velocity; grip pulls the velocity toward the heading, and
// holding drift loosens that grip so the kart slides, charges a mini-turbo,
// and pays it out as boost when you straighten up. Boost pads, item boosts,
// off-road drag, spins and kart-to-kart bumps all land here.

import { angleDelta, clamp } from './track-geometry.js';

export const KART = {
  topSpeed: 560,        // px/s on tarmac
  boostSpeed: 790,      // px/s while boosting
  reverseSpeed: 190,
  accel: 430,
  brake: 760,
  grip: 7.5,            // how fast velocity aligns with heading (1/s)
  driftGrip: 2.7,
  steerRate: 2.35,      // rad/s at full lock, scaled by speed
  driftSteerBonus: 1.28,
  radius: 21,
};

export function makeKart(racer, slot) {
  return {
    racer,
    slot,               // grid slot 0..7
    x: 0, y: 0, angle: 0,
    vx: 0, vy: 0,
    steerVisual: 0,     // smoothed steering for the sprite
    drifting: false,
    driftCharge: 0,     // seconds of held drift
    driftSide: 0,
    boostTime: 0,
    boostKind: null,    // 'pad' | 'item' | 'mini' | 'super'
    spinTime: 0,        // >0 while spun out by a hit
    shieldTime: 0,
    starTime: 0,        // invincible + fast (Lantern Star)
    item: null,         // held item id
    itemRoulette: 0,    // seconds left of the item roulette
    sampleIndex: 0,     // centreline hint
    lapS: 0,            // arc-length position this lap
    progress: 0,        // total race progress in px (laps * length + s)
    lap: 1,
    position: slot + 1,
    finished: false,
    finishTime: null,
    lapTimes: [],
    lapStart: 0,
    surface: 'road',
    ai: null,           // AI temperament, set for computer drivers
    bumpCooldown: 0,
  };
}

export function kartSpeed(kart) {
  return Math.hypot(kart.vx, kart.vy);
}

// Forward component of velocity (negative when reversing).
export function forwardSpeed(kart) {
  return kart.vx * Math.cos(kart.angle) + kart.vy * Math.sin(kart.angle);
}

export function startBoost(kart, seconds, kind) {
  if (seconds > kart.boostTime || kind === 'item' || kind === 'super') {
    kart.boostTime = Math.max(kart.boostTime, seconds);
    kart.boostKind = kind;
  }
}

// One physics step. `input` is { throttle: -1..1, steer: -1..1, drift: bool }.
// `surface` is 'road' | 'dirt' | 'rough'. Returns events for sound/particles.
export function stepKart(kart, input, surface, dt) {
  const events = [];
  kart.surface = surface;
  if (kart.bumpCooldown > 0) kart.bumpCooldown -= dt;
  if (kart.shieldTime > 0) kart.shieldTime -= dt;
  if (kart.starTime > 0) kart.starTime -= dt;
  if (kart.boostTime > 0) kart.boostTime -= dt;

  const speed = kartSpeed(kart);
  const fwd = forwardSpeed(kart);

  if (kart.spinTime > 0) {
    // Spun out: exactly one full twirl, bleeding speed, no control.
    kart.spinTime -= dt;
    kart.angle += dt * 9.5 * Math.min(1, kart.spinTime * 2.2);
    const drag = Math.exp(-2.6 * dt);
    kart.vx *= drag;
    kart.vy *= drag;
    kart.drifting = false;
    kart.driftCharge = 0;
    kart.x += kart.vx * dt;
    kart.y += kart.vy * dt;
    return events;
  }

  const boosting = kart.boostTime > 0 || kart.starTime > 0;
  const surfaceCap = surface === 'road' ? 1 : surface === 'dirt' ? 0.72 : 0.46;
  const topSpeed = (boosting ? KART.boostSpeed : KART.topSpeed) *
    (surface === 'road' || boosting ? 1 : surfaceCap);

  // Steering: lock grows with speed, fades at a standstill, and a drift
  // sharpens the turn while the kart slides wide.
  const speedFactor = clamp(Math.abs(fwd) / 240, 0, 1);
  // Drift keys off total speed, not forward speed: mid-slide the velocity
  // points wide of the nose, and the slide must not cancel itself.
  const wantDrift = input.drift && speed > 300 && fwd > 60 && input.steer !== 0;
  if (wantDrift && !kart.drifting) {
    kart.drifting = true;
    kart.driftSide = Math.sign(input.steer);
    kart.driftCharge = 0;
    events.push('drift-start');
  }
  if (!wantDrift && kart.drifting) {
    kart.drifting = false;
    // Release pays out: a held drift earns a mini-turbo, a long one a super.
    if (kart.driftCharge >= 1.5) {
      startBoost(kart, 1.15, 'super');
      events.push('super-turbo');
    } else if (kart.driftCharge >= 0.75) {
      startBoost(kart, 0.65, 'mini');
      events.push('mini-turbo');
    }
    kart.driftCharge = 0;
  }
  if (kart.drifting) kart.driftCharge += dt;

  const steerAuthority = KART.steerRate * speedFactor *
    (kart.drifting ? KART.driftSteerBonus : 1);
  const steerInput = kart.drifting
    ? kart.driftSide * (0.55 + 0.45 * Math.max(0, input.steer * kart.driftSide))
    : input.steer;
  kart.angle += steerInput * steerAuthority * dt * (fwd < -10 ? -1 : 1);
  kart.steerVisual += (input.steer - kart.steerVisual) * Math.min(1, dt * 10);

  // Engine and brakes along the heading.
  const hx = Math.cos(kart.angle);
  const hy = Math.sin(kart.angle);
  if (boosting) {
    kart.vx += hx * KART.accel * 1.9 * dt;
    kart.vy += hy * KART.accel * 1.9 * dt;
  } else if (input.throttle > 0) {
    // A drifting kart keeps its engine working harder so the slide carries
    // speed through the corner instead of scrubbing it all away.
    const engine = KART.accel * (kart.drifting ? 1.5 : 1);
    kart.vx += hx * engine * input.throttle * dt;
    kart.vy += hy * engine * input.throttle * dt;
  } else if (input.throttle < 0) {
    const decel = fwd > 30 ? KART.brake : KART.accel * 0.55;
    kart.vx += hx * decel * input.throttle * dt;
    kart.vy += hy * decel * input.throttle * dt;
  }

  // Grip: bleed off the sideways part of velocity. Drift keeps the slide.
  const grip = kart.drifting ? KART.driftGrip : KART.grip;
  const sideX = -hy;
  const sideY = hx;
  const lateral = kart.vx * sideX + kart.vy * sideY;
  const bleed = lateral * (1 - Math.exp(-grip * dt));
  kart.vx -= sideX * bleed;
  kart.vy -= sideY * bleed;

  // Rolling drag, stronger off the tarmac, and the top-speed cap.
  const dragRate = surface === 'road' ? 0.32 : surface === 'dirt' ? 0.85 : 1.5;
  const drag = Math.exp(-dragRate * dt);
  kart.vx *= drag;
  kart.vy *= drag;
  const now = kartSpeed(kart);
  const cap = fwd < 0 && !boosting ? KART.reverseSpeed : topSpeed;
  if (now > cap) {
    kart.vx *= cap / now;
    kart.vy *= cap / now;
  }

  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  if (speed > 60 && surface !== 'road' && Math.random() < dt * 14) {
    events.push('rumble');
  }
  return events;
}

// Kart-to-kart bumps: soft circles that shove each other apart and trade a
// little speed. A star-powered kart barges through and spins the other.
export function collideKarts(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const minDist = KART.radius * 2;
  if (dist === 0 || dist >= minDist) return null;
  const nx = dx / dist;
  const ny = dy / dist;
  const push = (minDist - dist) / 2;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel < 0) {
    const impulse = -rel * 0.55;
    a.vx -= nx * impulse;
    a.vy -= ny * impulse;
    b.vx += nx * impulse;
    b.vy += ny * impulse;
  }
  if (a.starTime > 0 && b.starTime <= 0 && b.shieldTime <= 0 && b.spinTime <= 0) {
    b.spinTime = 1.15;
    return { spun: b, by: a };
  }
  if (b.starTime > 0 && a.starTime <= 0 && a.shieldTime <= 0 && a.spinTime <= 0) {
    a.spinTime = 1.15;
    return { spun: a, by: b };
  }
  return { bumped: true };
}

// Is the kart pointing roughly along the road? Used for the wrong-way sign.
export function facingRoad(kart, roadAngle) {
  return Math.abs(angleDelta(kart.angle, roadAngle)) < Math.PI * 0.62;
}
