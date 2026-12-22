// Circuit art, pre-rendered once per track onto an offscreen canvas the size
// of the world: mown ground, the pond, the dirt shortcut, kerbed tarmac with
// a dashed centreline, the chequered start line under its gantry, and the
// lanterns / pines / grandstand that dress the place. All procedural — the
// game ships no image files at all.

import { ROAD_HALF_WIDTH } from './tracks.js';
import { pointAt } from './track-geometry.js';
import { makeRng, rngRange } from './rng.js';

function centrelinePath(ctx, centreline) {
  const { samples } = centreline;
  ctx.beginPath();
  ctx.moveTo(samples[0].x, samples[0].y);
  for (let i = 1; i < samples.length; i++) ctx.lineTo(samples[i].x, samples[i].y);
  ctx.closePath();
}

function strokeRoad(ctx, centreline, width, colour, dash = null, dashOffset = 0) {
  ctx.save();
  ctx.lineWidth = width;
  ctx.strokeStyle = colour;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (dash) {
    ctx.setLineDash(dash);
    ctx.lineDashOffset = dashOffset;
  }
  centrelinePath(ctx, centreline);
  ctx.stroke();
  ctx.restore();
}

// Distance from a point to the road centre, sampled coarsely (decorations
// only need to know they are not standing on the tarmac).
function roadDistance(centreline, x, y) {
  const { samples } = centreline;
  let best = Infinity;
  for (let i = 0; i < samples.length; i += 3) {
    const dx = x - samples[i].x;
    const dy = y - samples[i].y;
    const d = dx * dx + dy * dy;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

function drawGround(ctx, track, rng) {
  const { width, height } = track.world;
  const pal = track.palette;
  ctx.fillStyle = pal.ground;
  ctx.fillRect(0, 0, width, height);
  // Mow stripes and worn patches so the ground is not one flat colour.
  ctx.fillStyle = pal.groundAlt;
  for (let x = 0; x < width; x += 360) ctx.fillRect(x, 0, 180, height);
  for (let i = 0; i < 260; i++) {
    const x = rng() * width;
    const y = rng() * height;
    const r = rngRange(rng, 30, 130);
    ctx.fillStyle = rng() > 0.5 ? pal.infield : pal.groundAlt;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.62, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // The pond in the infield, with a sandy rim.
  const pond = track.pond;
  ctx.fillStyle = pal.sand;
  ctx.beginPath();
  ctx.ellipse(pond.x, pond.y, pond.rx + 26, pond.ry + 22, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = pal.water;
  ctx.beginPath();
  ctx.ellipse(pond.x, pond.y, pond.rx, pond.ry, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 5;
  for (let i = 0; i < 7; i++) {
    const y = pond.y - pond.ry * 0.6 + i * pond.ry * 0.2;
    ctx.beginPath();
    ctx.ellipse(pond.x, y, pond.rx * (0.35 + i * 0.07), 12, 0, 0.15, Math.PI - 0.15);
    ctx.stroke();
  }
}

function drawShortcut(ctx, track, centreline) {
  if (!track.shortcut) return;
  const a = pointAt(centreline, track.shortcut.from, 0);
  const b = pointAt(centreline, track.shortcut.to, 0);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = track.palette.sand;
  ctx.lineWidth = track.shortcut.width + 18;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.strokeStyle = track.id === 'frostbite' ? '#b9d9ea' : '#b08d55';
  ctx.lineWidth = track.shortcut.width;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  // Ruts down the middle: it is a cut, not a motorway.
  ctx.strokeStyle = 'rgba(90,64,32,0.45)';
  ctx.lineWidth = 7;
  ctx.setLineDash([26, 30]);
  for (const off of [-22, 22]) {
    const nx = -(b.y - a.y);
    const ny = b.x - a.x;
    const len = Math.hypot(nx, ny);
    ctx.beginPath();
    ctx.moveTo(a.x + (nx / len) * off, a.y + (ny / len) * off);
    ctx.lineTo(b.x + (nx / len) * off, b.y + (ny / len) * off);
    ctx.stroke();
  }
  ctx.restore();
}

function drawStartLine(ctx, track, centreline) {
  const p = pointAt(centreline, 0, 0);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  const rows = 3;
  const cols = 10;
  const cellW = 16;
  const cellH = (ROAD_HALF_WIDTH * 2) / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#17171f' : '#f7f3e8';
      ctx.fillRect(-cellW * rows / 2 + r * cellW, -ROAD_HALF_WIDTH + c * cellH, cellW, cellH);
    }
  }
  ctx.restore();
}

function drawGantry(ctx, track, centreline) {
  // Two posts and a banner over the start line, drawn in world space; the
  // banner text reads along the road.
  const left = pointAt(centreline, 0, -1.28);
  const right = pointAt(centreline, 0, 1.28);
  const p = pointAt(centreline, 0, 0);
  ctx.save();
  ctx.strokeStyle = '#3a3244';
  ctx.lineWidth = 16;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(left.x, left.y);
  ctx.lineTo(right.x, right.y);
  ctx.stroke();
  ctx.fillStyle = '#2b2340';
  for (const post of [left, right]) {
    ctx.beginPath();
    ctx.arc(post.x, post.y, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath();
    ctx.arc(post.x, post.y, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2b2340';
  }
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle + Math.PI / 2);
  ctx.fillStyle = '#e2543e';
  const bannerW = ROAD_HALF_WIDTH * 2 + 44;
  ctx.beginPath();
  ctx.roundRect(-bannerW / 2, -23, bannerW, 46, 12);
  ctx.fill();
  ctx.strokeStyle = '#ffd98a';
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.fillStyle = '#fff6e0';
  ctx.font = '900 29px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(track.name.toUpperCase(), 0, 2);
  ctx.restore();
}

function drawTree(ctx, track, x, y, size, rng) {
  const pal = track.palette;
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(x + size * 0.35, y + size * 0.4, size, size * 0.7, 0, 0, Math.PI * 2);
  ctx.fill();
  if (pal.decor === 'pine') {
    for (let tier = 0; tier < 3; tier++) {
      const r = size * (1 - tier * 0.24);
      ctx.fillStyle = tier % 2 ? pal.tree : pal.treeTop;
      ctx.beginPath();
      ctx.arc(x, y - tier * size * 0.28, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(x, y - size * 0.62, size * 0.3, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = pal.tree;
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.treeTop;
    for (let i = 0; i < 5; i++) {
      const a = rng() * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * size * 0.45, y + Math.sin(a) * size * 0.45, size * 0.52, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawLantern(ctx, x, y, rng) {
  const glow = ctx.createRadialGradient(x, y, 2, x, y, 66);
  glow.addColorStop(0, 'rgba(255,205,110,0.55)');
  glow.addColorStop(1, 'rgba(255,205,110,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, 66, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3a2c22';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x, y + 22);
  ctx.lineTo(x, y - 16);
  ctx.stroke();
  ctx.fillStyle = rng() > 0.4 ? '#ffb84d' : '#ff8a3e';
  ctx.beginPath();
  ctx.roundRect(x - 11, y - 30, 22, 28, 7);
  ctx.fill();
  ctx.fillStyle = '#fff3c8';
  ctx.beginPath();
  ctx.roundRect(x - 6, y - 25, 12, 18, 5);
  ctx.fill();
}

function drawGrandstand(ctx, track, centreline, rng) {
  // South of the start straight, clear of the road and the grid.
  const spot = pointAt(centreline, 0.014, 2.5);
  ctx.save();
  ctx.translate(spot.x, spot.y);
  ctx.rotate(spot.angle);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.roundRect(-215, -72, 450, 160, 18);
  ctx.fill();
  ctx.fillStyle = '#5a4a6b';
  ctx.beginPath();
  ctx.roundRect(-230, -88, 450, 160, 18);
  ctx.fill();
  const crowd = ['#e2543e', '#ffd98a', '#3e7cb1', '#4d9e57', '#e88bb0', '#f7f3e8', '#2aa198'];
  for (let row = 0; row < 5; row++) {
    for (let seat = 0; seat < 34; seat++) {
      ctx.fillStyle = crowd[Math.floor(rng() * crowd.length)];
      ctx.beginPath();
      ctx.arc(-205 + seat * 12.4 + rngRange(rng, -2, 2), -62 + row * 27 + rngRange(rng, -2, 2), 5.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#e2543e';
  ctx.beginPath();
  ctx.roundRect(-240, -112, 470, 34, 12);
  ctx.fill();
  ctx.fillStyle = '#fff6e0';
  ctx.font = '900 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('EMBERWHEEL GRAND PRIX', -5, -87);
  ctx.restore();
}

function drawDecorations(ctx, track, centreline, rng) {
  const { width, height } = track.world;
  let placed = 0;
  for (let tries = 0; tries < 1400 && placed < 240; tries++) {
    const x = rngRange(rng, 70, width - 70);
    const y = rngRange(rng, 70, height - 70);
    if (roadDistance(centreline, x, y) < ROAD_HALF_WIDTH + 64) continue;
    const pond = track.pond;
    if (((x - pond.x) / (pond.rx + 60)) ** 2 + ((y - pond.y) / (pond.ry + 60)) ** 2 < 1) continue;
    drawTree(ctx, track, x, y, rngRange(rng, 26, 52), rng);
    placed++;
  }
  // Lanterns (or snowmen) hugging the kerbs all the way round.
  const { samples, length } = centreline;
  for (let s = 0; s < length; s += 430) {
    const side = (Math.floor(s / 430) % 2 === 0) ? -1.32 : 1.32;
    const p = pointAt(centreline, s / length, side);
    if (track.palette.decor === 'lantern') drawLantern(ctx, p.x, p.y, rng);
    else {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 17, 0, Math.PI * 2);
      ctx.arc(p.x, p.y - 24, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e2543e';
      ctx.fillRect(p.x - 12, p.y - 14, 24, 6);
    }
  }
  void samples;
}

// Build the whole circuit picture once; main.js blits the camera's slice.
export function prerenderTrack(track, centreline) {
  const canvas = document.createElement('canvas');
  canvas.width = track.world.width;
  canvas.height = track.world.height;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(1234567);
  const pal = track.palette;

  drawGround(ctx, track, rng);
  drawShortcut(ctx, track, centreline);
  // Kerbs first (red, then white dashes over), then the tarmac itself.
  strokeRoad(ctx, centreline, ROAD_HALF_WIDTH * 2 + 42, pal.kerbA);
  strokeRoad(ctx, centreline, ROAD_HALF_WIDTH * 2 + 42, pal.kerbB, [52, 52], 26);
  strokeRoad(ctx, centreline, ROAD_HALF_WIDTH * 2, pal.road);
  // Worn racing line and centre dashes.
  strokeRoad(ctx, centreline, ROAD_HALF_WIDTH * 1.15, 'rgba(0,0,0,0.10)');
  strokeRoad(ctx, centreline, 7, pal.centre, [44, 58]);
  // Edge lines.
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.strokeStyle = pal.roadEdge;
    ctx.lineWidth = 6;
    ctx.beginPath();
    const { samples } = centreline;
    for (let i = 0; i <= samples.length; i++) {
      const sm = samples[i % samples.length];
      const x = sm.x + Math.cos(sm.angle + Math.PI / 2) * side * (ROAD_HALF_WIDTH - 9);
      const y = sm.y + Math.sin(sm.angle + Math.PI / 2) * side * (ROAD_HALF_WIDTH - 9);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }
  drawStartLine(ctx, track, centreline);
  drawDecorations(ctx, track, centreline, rng);
  drawGrandstand(ctx, track, centreline, rng);
  drawGantry(ctx, track, centreline);
  return canvas;
}
