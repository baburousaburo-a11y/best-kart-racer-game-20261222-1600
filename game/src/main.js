// Emberwheel Grand Prix — entry point. Owns the canvas, keyboard and mouse,
// the camera, particles, screen flow (title -> countdown -> race -> results)
// and the deterministic ?shot=1..4 poses used for the entry screenshots.
// The race rules live in race.js; this file only presents them.

import { TRACKS, DIFFICULTIES } from './tracks.js';
import { makeRace, stepRace } from './race.js';
import { aiInput, makeTemperament } from './ai-drivers.js';
import { prerenderTrack } from './render-track.js';
import { drawKart, drawItemBox, drawBoostPad, drawBomb, drawSeeker } from './render-karts.js';
import { drawHud, drawTitle, drawPause, drawResults } from './hud.js';
import { KartAudio } from './audio.js';
import { clamp, angleDelta } from './track-geometry.js';
import { makeRng, rngRange } from './rng.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');
const audio = new KartAudio();
const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');

const view = { width: 1280, height: 720 };
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  view.width = window.innerWidth;
  view.height = window.innerHeight;
  canvas.width = Math.round(view.width * dpr);
  canvas.height = Math.round(view.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

const ui = {
  screen: 'title', // title | race
  paused: false,
  trackIndex: 0,
  difficultyIndex: 1,
  hover: null,
  resultsAt: null,
  seed: Math.floor(Math.random() * 1e9),
};

let race = null;
let trackArt = null;
let buttons = [];
let particles = [];
let camera = { x: 0, y: 0, zoom: 0.9 };
let cameraShake = 0; // decays; bumped by hits and explosions near the player
let lastTimestamp = performance.now();
let accumulator = 0;
let elapsed = 0;

const keys = new Set();
const mouse = { x: 0, y: 0, down: false, downAt: 0, downX: 0, downY: 0 };

function announce(message) {
  if (statusLine) statusLine.textContent = message;
}

function buildRace(seed) {
  const track = TRACKS[ui.trackIndex];
  const difficulty = DIFFICULTIES[ui.difficultyIndex];
  race = makeRace(track, difficulty, seed);
  trackArt = prerenderTrack(track, race.centreline);
  particles = [];
  ui.resultsAt = null;
  snapCameraToPlayer(0.92);
}

function snapCameraToPlayer(zoom) {
  const p = race.player;
  camera = { x: p.x, y: p.y, zoom };
}

// --- Particles -------------------------------------------------------------

function spawnParticle(particle) {
  if (particles.length < 700) particles.push(particle);
}

function burst(x, y, count, colours, speed, life, size, gravity = 0) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.9);
    spawnParticle({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: life * (0.5 + Math.random() * 0.8), age: 0,
      size: size * (0.6 + Math.random() * 0.9),
      colour: colours[i % colours.length], gravity, shape: 'circle',
    });
  }
}

function confetti(x, y, count) {
  const colours = ['#e2543e', '#ffd98a', '#3e7cb1', '#4d9e57', '#e88bb0', '#ffe95e'];
  for (let i = 0; i < count; i++) {
    spawnParticle({
      x: x + rngRange(Math.random, -260, 260), y: y - 240 - Math.random() * 160,
      vx: rngRange(Math.random, -60, 60), vy: rngRange(Math.random, 40, 150),
      life: rngRange(Math.random, 1.6, 3), age: 0,
      size: rngRange(Math.random, 5, 10),
      colour: colours[i % colours.length], gravity: 130, shape: 'rect',
      spin: rngRange(Math.random, -6, 6), angle: Math.random() * Math.PI,
    });
  }
}

function stepParticles(dt) {
  for (const p of particles) {
    p.age += dt;
    p.vy += (p.gravity || 0) * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.spin) p.angle += p.spin * dt;
  }
  particles = particles.filter((p) => p.age < p.life);
}

function drawParticles() {
  for (const p of particles) {
    const fade = 1 - p.age / p.life;
    ctx.globalAlpha = Math.max(0, fade);
    ctx.fillStyle = p.colour;
    if (p.shape === 'rect') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle || 0);
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (p.grow ? 1 + p.age * 1.6 : 1), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

// Continuous emitters: drift smoke, boost trail, off-road dust, star trail.
function emitKartParticles(kart, dt) {
  const speed = Math.hypot(kart.vx, kart.vy);
  if (speed < 60) return;
  const backX = kart.x - Math.cos(kart.angle) * 20;
  const backY = kart.y - Math.sin(kart.angle) * 20;
  if (kart.drifting && Math.random() < dt * 46) {
    spawnParticle({
      x: backX + rngRange(Math.random, -10, 10), y: backY + rngRange(Math.random, -10, 10),
      vx: -kart.vx * 0.12, vy: -kart.vy * 0.12,
      life: 0.65, age: 0, size: 8, colour: 'rgba(240,240,245,0.75)',
      gravity: -26, shape: 'circle', grow: true,
    });
  }
  // Drift sparks change colour with the charge tier, so you can feel the
  // mini-turbo (orange) and super-turbo (blue) arrive without watching the bar.
  if (kart.drifting && kart.driftCharge > 0.35 && Math.random() < dt * 70) {
    const tier = kart.driftCharge >= 1.5 ? '#6fd3e7'
      : kart.driftCharge >= 0.75 ? '#ff8a3e' : '#ffd98a';
    const side = kart.driftSide || 1;
    spawnParticle({
      x: backX + rngRange(Math.random, -8, 8), y: backY + rngRange(Math.random, -8, 8),
      vx: -kart.vx * 0.25 + Math.cos(kart.angle + side * 1.9) * 130,
      vy: -kart.vy * 0.25 + Math.sin(kart.angle + side * 1.9) * 130,
      life: 0.32, age: 0, size: 4.2, colour: tier, gravity: 160, shape: 'circle',
    });
  }
  if ((kart.boostTime > 0 || kart.starTime > 0) && Math.random() < dt * 60) {
    spawnParticle({
      x: backX, y: backY,
      vx: -Math.cos(kart.angle) * 190 + rngRange(Math.random, -36, 36),
      vy: -Math.sin(kart.angle) * 190 + rngRange(Math.random, -36, 36),
      life: 0.34, age: 0, size: 6.5,
      colour: kart.starTime > 0 ? '#ffe95e' : '#ff8a3e', gravity: 0, shape: 'circle',
    });
  }
  if (kart.surface !== 'road' && Math.random() < dt * 30) {
    spawnParticle({
      x: backX + rngRange(Math.random, -14, 14), y: backY + rngRange(Math.random, -14, 14),
      vx: rngRange(Math.random, -50, 50), vy: rngRange(Math.random, -70, -10),
      life: 0.55, age: 0, size: 6,
      colour: race.track.id === 'frostbite' ? 'rgba(255,255,255,0.85)' : 'rgba(176,141,85,0.8)',
      gravity: 60, shape: 'circle', grow: true,
    });
  }
}

// --- Race events -> sound and spectacle ------------------------------------

function handleEvents() {
  for (const event of race.events.splice(0)) {
    const kart = event.kart;
    const nearPlayer = kart && Math.hypot(kart.x - race.player.x, kart.y - race.player.y) < 900;
    switch (event.type) {
      case 'countdown':
        if (event.value > 0) audio.countdownBeep(false);
        break;
      case 'go':
        audio.countdownBeep(true);
        announce('Go! Race started.');
        break;
      case 'item-box':
        if (kart.isPlayer) audio.itemBox();
        burst(kart.x, kart.y, 12, ['#ffe95e', '#ffb84d', '#fff6e0'], 170, 0.5, 5);
        break;
      case 'item-dealt':
        if (kart.isPlayer) { audio.itemDealt(); announce(`You got a ${event.item}. Press E to use it.`); }
        break;
      case 'item-use':
        if (event.item === 'turbo') audio.boost(false);
        else if (event.item === 'shield-up') audio.shieldUp();
        else if (event.item === 'star') audio.star();
        else if (event.item === 'bomb-drop') audio.bombDrop();
        else if (event.item === 'seeker-fire') audio.seekerFire();
        break;
      case 'boost-pad':
        if (kart.isPlayer) audio.boost(false);
        burst(kart.x, kart.y, 10, ['#ff8a3e', '#ffd98a'], 200, 0.4, 5);
        break;
      case 'mini-turbo':
        if (kart.isPlayer) audio.boost(false);
        break;
      case 'super-turbo':
        if (kart.isPlayer) audio.boost(true);
        burst(kart.x, kart.y, 18, ['#6fd3e7', '#bff0ff', '#ffffff'], 240, 0.5, 5);
        break;
      case 'drift-start':
        if (kart.isPlayer) audio.driftScreech();
        break;
      case 'hit': {
        burst(event.x, event.y, 26, ['#ff8a3e', '#e2543e', '#ffd98a', '#55556a'], 300, 0.7, 7);
        if (nearPlayer || event.kart.isPlayer) audio.explosion();
        if (event.kart.isPlayer) cameraShake = Math.max(cameraShake, 9);
        else if (nearPlayer) cameraShake = Math.max(cameraShake, 4);
        if (event.result === 'spun') {
          if (event.kart.isPlayer) { audio.spin(); announce('You were spun out!'); }
        } else if (event.result === 'shield-block' && event.kart.isPlayer) {
          audio.shieldBlock();
          announce('Your bubble shield blocked the hit!');
        }
        break;
      }
      case 'spin':
        burst(kart.x, kart.y, 16, ['#ffe95e', '#fff6e0'], 220, 0.5, 5);
        if (kart.isPlayer) audio.spin();
        break;
      case 'bump':
        if (nearPlayer) audio.bump();
        if (kart.isPlayer) cameraShake = Math.max(cameraShake, 3.5);
        break;
      case 'lap':
        if (kart.isPlayer) {
          audio.lapBell(event.lap === race.track.laps);
          announce(event.lap === race.track.laps ? 'Final lap!' : `Lap ${event.lap} of ${race.track.laps}.`);
        }
        break;
      case 'finish':
        if (kart.isPlayer) {
          audio.fanfare(kart.position === 1);
          ui.resultsAt = elapsed + 1.4;
          announce(`Finished ${kart.position} of 8.`);
          if (kart.position <= 3) confetti(kart.x, kart.y, 130);
        }
        break;
      default:
        break;
    }
  }
}

// --- Input -----------------------------------------------------------------

function playerInput() {
  const throttle = (keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0) +
    (keys.has('ArrowDown') || keys.has('KeyS') ? -1 : 0);
  let steer = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) -
    (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
  const drift = keys.has('Space') || keys.has('ShiftLeft') || keys.has('ShiftRight');
  let useItem = keys.has('KeyE') || keys.has('KeyF');
  if (useItem) { keys.delete('KeyE'); keys.delete('KeyF'); }

  // Hold the mouse to steer toward the cursor (auto-throttle); a quick click
  // spends the item instead. Keyboard always wins when both are held.
  if (mouse.down && steer === 0 && ui.screen === 'race' && !ui.paused) {
    const world = screenToWorld(mouse.x, mouse.y);
    const player = race.player;
    const want = Math.atan2(world.y - player.y, world.x - player.x);
    steer = clamp(angleDelta(player.angle, want) * 2.4, -1, 1);
    return { throttle: 1, steer, drift, useItem };
  }
  return { throttle, steer, drift, useItem };
}

function screenToWorld(sx, sy) {
  return {
    x: camera.x + (sx - view.width / 2) / camera.zoom,
    y: camera.y + (sy - view.height / 2) / camera.zoom,
  };
}

function startRace() {
  audio.ensure();
  ui.seed = Math.floor(Math.random() * 1e9);
  buildRace(ui.seed);
  ui.screen = 'race';
  ui.paused = false;
  audio.click();
  announce(`${race.track.name}. Countdown started.`);
}

function activateButton(id) {
  audio.ensure();
  if (id.startsWith('track-')) {
    ui.trackIndex = Number(id.slice(6));
    buildRace(4242);
    audio.click();
  } else if (id.startsWith('diff-')) {
    ui.difficultyIndex = Number(id.slice(5));
    audio.click();
  } else if (id === 'start' || id === 'again' || id === 'restart') {
    startRace();
  } else if (id === 'resume') {
    ui.paused = false;
    audio.click();
  } else if (id === 'title') {
    ui.screen = 'title';
    ui.paused = false;
    buildRace(4242);
    audio.click();
  }
}

canvas.addEventListener('mousemove', (event) => {
  mouse.x = event.clientX;
  mouse.y = event.clientY;
  const hit = buttons.find((b) => mouse.x >= b.x && mouse.x <= b.x + b.w &&
    mouse.y >= b.y && mouse.y <= b.y + b.h);
  ui.hover = hit ? hit.id : null;
  canvas.style.cursor = hit ? 'pointer' : 'default';
});

canvas.addEventListener('mousedown', (event) => {
  audio.ensure();
  mouse.down = true;
  mouse.downAt = performance.now();
  mouse.downX = event.clientX;
  mouse.downY = event.clientY;
  mouse.x = event.clientX;
  mouse.y = event.clientY;
  const hit = buttons.find((b) => mouse.x >= b.x && mouse.x <= b.x + b.w &&
    mouse.y >= b.y && mouse.y <= b.y + b.h);
  if (hit) {
    activateButton(hit.id);
    mouse.down = false;
  }
});

window.addEventListener('mouseup', (event) => {
  const quickClick = mouse.down && performance.now() - mouse.downAt < 260 &&
    Math.hypot(event.clientX - mouse.downX, event.clientY - mouse.downY) < 8;
  mouse.down = false;
  if (quickClick && ui.screen === 'race' && !ui.paused && race && race.phase === 'racing') {
    keys.add('KeyE'); // consumed by the next playerInput()
  }
});

canvas.addEventListener('contextmenu', (event) => {
  event.preventDefault();
  if (ui.screen === 'race' && !ui.paused) keys.add('KeyE');
});

window.addEventListener('keydown', (event) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
    event.preventDefault();
  }
  audio.ensure();
  keys.add(event.code);
  if (event.repeat) return;
  if (event.code === 'KeyM') {
    announce(audio.toggleMute() ? 'Sound off.' : 'Sound on.');
  } else if (event.code === 'KeyP' || event.code === 'Escape') {
    if (ui.screen === 'race' && race.phase !== 'finished') ui.paused = !ui.paused;
  } else if (event.code === 'KeyR') {
    if (ui.screen === 'race') startRace();
  } else if (event.code === 'Enter') {
    if (ui.screen === 'title') startRace();
    else if (race && race.phase === 'finished' && ui.resultsAt && elapsed >= ui.resultsAt) startRace();
  }
});
window.addEventListener('keyup', (event) => keys.delete(event.code));
window.addEventListener('blur', () => keys.clear());

// --- Drawing ---------------------------------------------------------------

function drawWorld(time) {
  const player = race.player;
  const speed = Math.hypot(player.vx, player.vy);
  const targetZoom = ui.screen === 'title' ? 0.62 : clamp(0.98 - speed / 2600, 0.76, 0.98);
  camera.zoom += (targetZoom - camera.zoom) * 0.04;
  const lookX = player.x + player.vx * 0.34;
  const lookY = player.y + player.vy * 0.34;
  camera.x += (lookX - camera.x) * 0.09;
  camera.y += (lookY - camera.y) * 0.09;
  const halfW = view.width / 2 / camera.zoom;
  const halfH = view.height / 2 / camera.zoom;
  camera.x = clamp(camera.x, Math.min(halfW, race.track.world.width / 2),
    Math.max(race.track.world.width - halfW, race.track.world.width / 2));
  camera.y = clamp(camera.y, Math.min(halfH, race.track.world.height / 2),
    Math.max(race.track.world.height - halfH, race.track.world.height / 2));

  ctx.fillStyle = race.track.palette.sky;
  ctx.fillRect(0, 0, view.width, view.height);
  ctx.save();
  ctx.translate(view.width / 2, view.height / 2);
  if (cameraShake > 0.1) {
    ctx.translate(rngRange(Math.random, -cameraShake, cameraShake),
      rngRange(Math.random, -cameraShake, cameraShake));
    cameraShake *= 0.86;
  }
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);

  ctx.drawImage(trackArt, 0, 0);
  for (const pad of race.boostPads) drawBoostPad(ctx, pad, time);
  for (const box of race.itemBoxes) drawItemBox(ctx, box, time);
  for (const bomb of race.bombs) drawBomb(ctx, bomb, time);
  drawParticles();
  const sorted = race.karts.slice().sort((a, b) => a.y - b.y);
  for (const kart of sorted) drawKart(ctx, kart, time, kart.isPlayer && ui.screen === 'race');
  for (const spark of race.seekers) drawSeeker(ctx, spark, time);
  // Rival name tags with live positions, so a pass has a name on it.
  if (ui.screen === 'race') {
    ctx.font = '800 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const kart of race.karts) {
      if (kart.isPlayer) continue;
      const label = `${kart.position} ${kart.racer.name}`;
      const w = ctx.measureText(label).width + 16;
      ctx.fillStyle = 'rgba(27,20,43,0.66)';
      ctx.beginPath();
      ctx.roundRect(kart.x - w / 2, kart.y - 58, w, 24, 12);
      ctx.fill();
      ctx.fillStyle = kart.racer.trim;
      ctx.fillText(label, kart.x, kart.y - 45);
    }
  }
  ctx.restore();
}

function drawFrame(time) {
  buttons = [];
  drawWorld(time);
  if (ui.screen === 'title') {
    drawTitle(ctx, view, ui, buttons);
  } else {
    drawHud(ctx, race, view, time);
    if (ui.paused) drawPause(ctx, view, ui, buttons);
    else if (race.phase === 'finished' && ui.resultsAt != null && elapsed >= ui.resultsAt) {
      drawResults(ctx, race, view, ui, buttons);
    }
  }
}

// --- Main loop -------------------------------------------------------------

const STEP = 1 / 120;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastTimestamp) / 1000);
  lastTimestamp = now;
  elapsed += dt;

  if (ui.screen === 'race' && !ui.paused) {
    accumulator += dt;
    const input = playerInput();
    let firstStep = true;
    while (accumulator >= STEP) {
      stepRace(race, firstStep ? input : { ...input, useItem: false }, STEP);
      firstStep = false;
      accumulator -= STEP;
    }
    handleEvents();
    for (const kart of race.karts) emitKartParticles(kart, dt);
    stepParticles(dt);
    const player = race.player;
    audio.setEngine(clamp(Math.hypot(player.vx, player.vy) / 790, 0, 1),
      player.boostTime > 0, race.phase === 'racing');
  } else {
    audio.setEngine(0, false, false);
    if (ui.screen === 'title') {
      // Slow pan across the starting grid behind the title.
      const p = race.player;
      camera.x = p.x + Math.sin(elapsed * 0.11) * 260;
      camera.y = p.y - 120 + Math.cos(elapsed * 0.09) * 90;
    }
    stepParticles(dt);
  }
  drawFrame(elapsed);
}

// --- Screenshot poses ------------------------------------------------------
// Deterministic staged frames of the real game: same seed, scripted driving,
// frozen at the good moment. ?shot=1 grid, 2 pack racing, 3 item chaos,
// 4 the win.

function driveWithAi(seconds, skill = 1.0) {
  const player = race.player;
  if (!player.ai) player.ai = makeTemperament(race.rng, race.difficulty);
  player.ai.skill = skill;
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    const input = race.phase === 'racing' ? aiInput(race, player, STEP)
      : { throttle: 1, steer: 0, drift: false, useItem: false };
    stepRace(race, input, STEP);
    race.events.length = 0;
  }
}

function setupShot(which) {
  ui.screen = 'race';
  ui.trackIndex = 0;
  ui.difficultyIndex = 1;
  buildRace(20261222);
  if (which === '1') {
    // On the grid under the gantry, countdown at 3, whole field in frame.
    race.countdown = 2.8;
    race.countdownShown = 3;
    camera = { x: race.player.x + 230, y: race.player.y - 30, zoom: 0.74 };
  } else if (which === '2') {
    race.countdown = 0.01;
    driveWithAi(21.5, 0.9);
    const player = race.player;
    player.item = 'seeker';
    player.itemRoulette = 0;
    player.boostTime = Math.max(player.boostTime, 0.8);
    player.boostKind = 'item';
    // Frame the pack, not just the player: centre on the nearby karts.
    const near = race.karts.filter((k) =>
      Math.hypot(k.x - player.x, k.y - player.y) < 760);
    const cx = near.reduce((sum, k) => sum + k.x, 0) / near.length;
    const cy = near.reduce((sum, k) => sum + k.y, 0) / near.length;
    camera = { x: cx + player.vx * 0.18, y: cy + player.vy * 0.18, zoom: 0.76 };
  } else if (which === '3') {
    race.countdown = 0.01;
    driveWithAi(17.2, 0.94);
    const player = race.player;
    // Stage the item fight: shield up, a spark away, a bomb behind, and the
    // kart ahead mid-spin from it.
    player.shieldTime = 8;
    player.item = 'turbo';
    const ahead = race.karts.filter((k) => k !== player)
      .sort((a, b) => Math.abs(a.progress - player.progress) - Math.abs(b.progress - player.progress))[0];
    ahead.spinTime = 1.0;
    race.seekers.push({
      x: player.x + Math.cos(player.angle) * 210,
      y: player.y + Math.sin(player.angle) * 210,
      angle: player.angle, speed: 700, owner: player, target: ahead, age: 0.3,
    });
    burst(player.x + Math.cos(player.angle) * 150, player.y + Math.sin(player.angle) * 150,
      10, ['#ffe95e', '#ffd98a'], 130, 0.6, 5);
    race.bombs.push({
      x: player.x - Math.cos(player.angle) * 120,
      y: player.y - Math.sin(player.angle) * 120,
      vx: 0, vy: 0, owner: player, age: 1, fuse: 12,
    });
    burst(ahead.x, ahead.y, 22, ['#ff8a3e', '#ffd98a', '#e2543e'], 280, 0.8, 7);
    snapCameraToPlayer(0.82);
    camera.x = player.x + player.vx * 0.22;
    camera.y = player.y + player.vy * 0.22;
  } else if (which === '4') {
    // A full scripted race against Rookie rivals, driven to the flag and no
    // further, so the results panel shows the real simulated standings.
    ui.difficultyIndex = 0;
    buildRace(31337);
    race.countdown = 0.01;
    for (let chunk = 0; chunk < 40 && race.phase !== 'finished'; chunk++) {
      driveWithAi(5, 1.02);
    }
    ui.resultsAt = 0;
    elapsed = 10;
    const player = race.player;
    snapCameraToPlayer(0.85);
    confetti(player.x, player.y, 150);
    for (let i = 0; i < 26; i++) stepParticles(1 / 30);
  }
  drawFrame(shotMode === '1' ? 2.4 : 12.75);
  window.__shotReady = true;
}

// A small read-only handle for the playtest harness (and curious consoles).
window.__emberwheel = {
  ui,
  getRace: () => race,
  startRace,
};

if (shotMode) {
  setupShot(shotMode);
} else {
  buildRace(4242);
  announce('Emberwheel Grand Prix. Pick a track and press Start Race.');
  requestAnimationFrame(frame);
}
