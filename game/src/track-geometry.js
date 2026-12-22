// Centreline geometry: turns a track's control points into a smooth closed
// spline sampled every few pixels, then answers the three questions the race
// asks constantly — where is the road near this kart, how far around the lap
// is it, and is it on the tarmac, the shortcut dirt, or the rough stuff.

import { ROAD_HALF_WIDTH } from './tracks.js';

const SAMPLE_STEP = 14; // pixels between centreline samples

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Build the sampled centreline with cumulative arc length and headings.
export function buildCentreline(track) {
  const pts = track.points;
  const n = pts.length;
  const raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const span = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const steps = Math.max(8, Math.round(span / SAMPLE_STEP));
    for (let s = 0; s < steps; s++) raw.push(catmullRom(p0, p1, p2, p3, s / steps));
  }
  const samples = [];
  let length = 0;
  for (let i = 0; i < raw.length; i++) {
    const [x, y] = raw[i];
    const [nx, ny] = raw[(i + 1) % raw.length];
    const seg = Math.hypot(nx - x, ny - y);
    samples.push({ x, y, s: length, seg, angle: Math.atan2(ny - y, nx - x) });
    length += seg;
  }
  return { samples, length };
}

// Point + heading at lap fraction f (0..1), offset sideways by `lateral`
// (-1..1 of the half road width). Used for the grid, items and boost pads.
export function pointAt(centreline, fraction, lateral = 0) {
  const { samples, length } = centreline;
  const target = (((fraction % 1) + 1) % 1) * length;
  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (samples[mid].s <= target) lo = mid; else hi = mid - 1;
  }
  const a = samples[lo];
  const b = samples[(lo + 1) % samples.length];
  const t = a.seg > 0 ? (target - a.s) / a.seg : 0;
  const x = a.x + (b.x - a.x) * t;
  const y = a.y + (b.y - a.y) * t;
  const angle = a.angle;
  const side = lateral * ROAD_HALF_WIDTH;
  return {
    x: x + Math.cos(angle + Math.PI / 2) * side,
    y: y + Math.sin(angle + Math.PI / 2) * side,
    angle,
    index: lo,
  };
}

// Nearest centreline sample to (x, y), searching outward from a hint index so
// a kart only ever scans the stretch of road it is actually on. Returns the
// sample index, the signed lateral offset and the arc-length position.
export function nearestOnTrack(centreline, x, y, hint = 0) {
  const { samples } = centreline;
  const count = samples.length;
  let best = hint % count;
  let bestDist = Infinity;
  const WINDOW = 90;
  for (let k = -WINDOW; k <= WINDOW; k++) {
    const i = (((hint + k) % count) + count) % count;
    const dx = x - samples[i].x;
    const dy = y - samples[i].y;
    const d = dx * dx + dy * dy;
    if (d < bestDist) { bestDist = d; best = i; }
  }
  // If the window missed (a respawn, a huge shunt), fall back to a full scan.
  if (bestDist > 700 * 700) {
    for (let i = 0; i < count; i++) {
      const dx = x - samples[i].x;
      const dy = y - samples[i].y;
      const d = dx * dx + dy * dy;
      if (d < bestDist) { bestDist = d; best = i; }
    }
  }
  const sample = samples[best];
  const dx = x - sample.x;
  const dy = y - sample.y;
  const lateral = dx * Math.cos(sample.angle + Math.PI / 2) +
    dy * Math.sin(sample.angle + Math.PI / 2);
  const along = dx * Math.cos(sample.angle) + dy * Math.sin(sample.angle);
  return {
    index: best,
    lateral,
    distance: Math.sqrt(bestDist),
    s: sample.s + along,
    angle: sample.angle,
  };
}

// The shortcut is a straight dirt ribbon between two lap fractions. Returns
// how far along it (0..1) a point is, or -1 when off the ribbon.
export function shortcutAt(track, centreline, x, y) {
  if (!track.shortcut) return -1;
  const a = pointAt(centreline, track.shortcut.from, 0);
  const b = pointAt(centreline, track.shortcut.to, 0);
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const len2 = vx * vx + vy * vy;
  const t = ((x - a.x) * vx + (y - a.y) * vy) / len2;
  if (t < 0 || t > 1) return -1;
  const px = a.x + vx * t;
  const py = a.y + vy * t;
  const dist = Math.hypot(x - px, y - py);
  return dist <= track.shortcut.width / 2 ? t : -1;
}

// What surface is under a point: 'road', 'dirt' (the shortcut) or 'rough'.
export function surfaceAt(track, centreline, x, y, hint = 0) {
  const near = nearestOnTrack(centreline, x, y, hint);
  if (Math.abs(near.lateral) <= ROAD_HALF_WIDTH) return { kind: 'road', near };
  if (shortcutAt(track, centreline, x, y) >= 0) return { kind: 'dirt', near };
  return { kind: 'rough', near };
}

// Shortest signed angle from a to b, in (-PI, PI].
export function angleDelta(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}
