// Everything drawn over the world: position and lap readouts, the minimap,
// the item slot, standings ticker, countdown and banners — plus the title,
// pause and results screens. Buttons are reported back through a shared list
// so main.js can route mouse clicks without knowing the layout.

import { TRACKS, DIFFICULTIES } from './tracks.js';
import { ITEMS } from './items.js';
import { drawItemGlyph } from './render-karts.js';
import { formatTime } from './race.js';
import { clamp } from './track-geometry.js';

export const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

const INK = '#fff6e0';
const PANEL = 'rgba(27,20,43,0.82)';
const GOLD = '#ffd98a';

function panel(ctx, x, y, w, h, radius = 16) {
  ctx.fillStyle = PANEL;
  ctx.strokeStyle = 'rgba(255,217,138,0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
  ctx.stroke();
}

function text(ctx, value, x, y, size, colour = INK, align = 'left', weight = 800) {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
}

// --- In-race HUD -----------------------------------------------------------

export function drawMinimap(ctx, race, x, y, w, h) {
  panel(ctx, x, y, w, h, 14);
  const { samples } = race.centreline;
  const scale = Math.min((w - 28) / race.track.world.width, (h - 28) / race.track.world.height);
  const ox = x + (w - race.track.world.width * scale) / 2;
  const oy = y + (h - race.track.world.height * scale) / 2;
  ctx.strokeStyle = 'rgba(255,246,224,0.85)';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  samples.forEach((sm, i) => {
    const px = ox + sm.x * scale;
    const py = oy + sm.y * scale;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = '#4a4a58';
  ctx.lineWidth = 4;
  ctx.stroke();
  // Start tick.
  const start = samples[0];
  ctx.fillStyle = '#ffe95e';
  ctx.beginPath();
  ctx.arc(ox + start.x * scale, oy + start.y * scale, 4.5, 0, Math.PI * 2);
  ctx.fill();
  for (const kart of race.karts) {
    ctx.fillStyle = kart.racer.body;
    ctx.strokeStyle = kart.isPlayer ? '#ffe95e' : 'rgba(0,0,0,0.5)';
    ctx.lineWidth = kart.isPlayer ? 3 : 1.5;
    ctx.beginPath();
    ctx.arc(ox + kart.x * scale, oy + kart.y * scale, kart.isPlayer ? 7 : 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

export function drawHud(ctx, race, view, time) {
  const player = race.player;
  const W = view.width;
  const H = view.height;

  // Position + lap, top-left, big enough to read at a glance.
  panel(ctx, 18, 16, 218, 104);
  text(ctx, ORDINALS[player.position - 1], 38, 58, 58, player.position === 1 ? '#ffe95e' : INK);
  text(ctx, `/ 8`, 138, 72, 26, 'rgba(255,246,224,0.65)');
  text(ctx, `LAP ${Math.min(player.lap, race.track.laps)}/${race.track.laps}`, 38, 102, 25, GOLD);

  // Race clock + best lap, top-right.
  panel(ctx, W - 236, 16, 218, 104);
  text(ctx, formatTime(race.time), W - 38, 52, 40, INK, 'right');
  const best = player.lapTimes.length ? Math.min(...player.lapTimes) : null;
  text(ctx, best ? `BEST LAP ${formatTime(best)}` : race.track.name.toUpperCase(),
    W - 38, 96, 19, 'rgba(255,246,224,0.75)', 'right');

  // Standings ticker down the left edge.
  panel(ctx, 18, 134, 150, 8 * 27 + 16, 14);
  race.standings.forEach((kart, i) => {
    const y = 134 + 22 + i * 27;
    ctx.fillStyle = kart.racer.body;
    ctx.beginPath();
    ctx.roundRect(30, y - 9, 18, 18, 5);
    ctx.fill();
    text(ctx, `${i + 1}`, 56, y, 17, 'rgba(255,246,224,0.7)');
    text(ctx, kart.isPlayer ? 'You' : kart.racer.name, 76, y, 18,
      kart.isPlayer ? '#ffe95e' : INK, 'left', kart.isPlayer ? 900 : 700);
    if (kart.finished) text(ctx, '🏁', 146, y, 15, INK, 'right');
  });

  drawMinimap(ctx, race, 18, H - 196, 252, 178);

  // Item slot, bottom-right, with the roulette while it spins.
  const slotX = W - 150;
  const slotY = H - 168;
  panel(ctx, slotX, slotY, 132, 150, 18);
  text(ctx, 'ITEM', slotX + 66, slotY + 22, 16, 'rgba(255,246,224,0.65)', 'center');
  if (player.itemRoulette > 0) {
    const ids = Object.keys(ITEMS);
    const cycling = ids[Math.floor(time * 14) % ids.length];
    drawItemGlyph(ctx, cycling, slotX + 66, slotY + 76, 74);
    text(ctx, '…', slotX + 66, slotY + 128, 20, GOLD, 'center');
  } else if (player.item) {
    const pulse = 1 + Math.sin(time * 5) * 0.05;
    drawItemGlyph(ctx, player.item, slotX + 66, slotY + 74, 78 * pulse);
    text(ctx, ITEMS[player.item].name, slotX + 66, slotY + 128, 16.5, GOLD, 'center');
  } else {
    text(ctx, '—', slotX + 66, slotY + 76, 44, 'rgba(255,246,224,0.3)', 'center');
    text(ctx, 'grab a ? box', slotX + 66, slotY + 128, 15, 'rgba(255,246,224,0.55)', 'center', 600);
  }

  // Speed + drift charge, bottom-centre-right.
  const kmh = Math.round(Math.hypot(player.vx, player.vy) * 0.24);
  text(ctx, `${kmh}`, W - 196, H - 66, 44, INK, 'right');
  text(ctx, 'km/h', W - 196, H - 30, 16, 'rgba(255,246,224,0.6)', 'right', 600);
  if (player.drifting || player.driftCharge > 0) {
    const charge = clamp(player.driftCharge / 1.5, 0, 1);
    panel(ctx, W / 2 - 130, H - 58, 260, 30, 15);
    ctx.fillStyle = charge >= 1 ? '#6fd3e7' : charge >= 0.5 ? '#ff8a3e' : '#ffd98a';
    ctx.beginPath();
    ctx.roundRect(W / 2 - 122, H - 50, 244 * charge, 14, 7);
    ctx.fill();
    text(ctx, charge >= 1 ? 'SUPER-TURBO READY!' : charge >= 0.5 ? 'MINI-TURBO READY' : 'DRIFT…',
      W / 2, H - 76, 17, GOLD, 'center');
  }

  // Centre banner (GO!, FINAL LAP!, …) and the countdown.
  if (race.phase === 'countdown') {
    const shown = Math.ceil(race.countdown - 0.6);
    const frac = (race.countdown - 0.6) % 1;
    const scale = 1 + frac * 0.35;
    ctx.save();
    ctx.translate(W / 2, H * 0.38);
    ctx.scale(scale, scale);
    ctx.globalAlpha = clamp(1.15 - frac, 0, 1);
    text(ctx, shown > 0 ? String(shown) : 'GO!', 0, 0, 150, shown > 0 ? INK : '#7ee787', 'center', 900);
    ctx.restore();
    text(ctx, 'Hold ↑ to launch — drift with SPACE, items with E', W / 2, H * 0.38 + 112, 22, GOLD, 'center');
  } else if (race.message && race.time < race.message.until) {
    const left = race.message.until - race.time;
    ctx.save();
    ctx.globalAlpha = clamp(left / 0.5, 0, 1);
    text(ctx, race.message.text, W / 2, H * 0.3, race.message.text === 'GO!' ? 120 : 64,
      race.message.text === 'GO!' ? '#7ee787' : '#ffe95e', 'center', 900);
    ctx.restore();
  }
  if (race.wrongWay) {
    const blink = Math.sin(time * 8) > -0.2;
    if (blink) text(ctx, '⚠ WRONG WAY ⚠', W / 2, H * 0.22, 44, '#ff6b57', 'center', 900);
  }
  if (player.shieldTime > 0) {
    text(ctx, '🫧 shield up', W / 2, 44, 20, '#bff0ff', 'center');
  } else if (player.starTime > 0) {
    text(ctx, '★ LANTERN STAR ★', W / 2, 44, 22, '#ffe95e', 'center', 900);
  }
}

// --- Screens ---------------------------------------------------------------

function button(ctx, buttons, id, x, y, w, h, label, { primary = false, selected = false, hover = null } = {}) {
  const isHover = hover === id;
  ctx.fillStyle = primary ? '#e2543e' : selected ? 'rgba(255,217,138,0.28)' : 'rgba(255,246,224,0.10)';
  if (isHover) ctx.fillStyle = primary ? '#f0684f' : 'rgba(255,217,138,0.4)';
  ctx.strokeStyle = selected || primary ? GOLD : 'rgba(255,246,224,0.4)';
  ctx.lineWidth = selected || primary ? 3 : 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, primary ? 27 : 21,
    primary ? '#fff6e0' : INK, 'center', 900);
  buttons.push({ id, x, y, w, h });
}

export function drawTitle(ctx, view, ui, buttons) {
  const W = view.width;
  const H = view.height;
  // Dusk gradient + a dark veil so the circuit backdrop stays a backdrop.
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(27,20,43,0.55)');
  grad.addColorStop(1, 'rgba(27,20,43,0.88)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  text(ctx, '🏮 EMBERWHEEL', W / 2, 86, 76, '#ffe95e', 'center', 900);
  text(ctx, 'G R A N D   P R I X', W / 2, 146, 34, GOLD, 'center', 900);
  text(ctx, 'Eight karts, three laps, one lantern-lit circuit — drift, boost and item your way to first.',
    W / 2, 192, 21, INK, 'center', 600);

  // Track cards.
  const cardW = 430;
  const cardY = 232;
  TRACKS.forEach((track, i) => {
    const x = W / 2 - cardW - 16 + i * (cardW + 32);
    const selected = ui.trackIndex === i;
    panel(ctx, x, cardY, cardW, 128, 18);
    if (selected) {
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(x, cardY, cardW, 128, 18);
      ctx.stroke();
    }
    text(ctx, track.name, x + 26, cardY + 38, 30, selected ? '#ffe95e' : INK);
    // Wrap the tagline by hand into two lines.
    const words = track.tagline.split(' ');
    let line = '';
    let lineY = cardY + 76;
    for (const word of words) {
      if ((line + word).length > 42) {
        text(ctx, line.trim(), x + 26, lineY, 17.5, 'rgba(255,246,224,0.8)', 'left', 600);
        line = '';
        lineY += 24;
      }
      line += `${word} `;
    }
    if (line.trim()) text(ctx, line.trim(), x + 26, lineY, 17.5, 'rgba(255,246,224,0.8)', 'left', 600);
    buttons.push({ id: `track-${i}`, x, y: cardY, w: cardW, h: 128 });
  });

  // Difficulty row.
  text(ctx, 'RIVALS', W / 2 - 330, 414, 18, 'rgba(255,246,224,0.65)', 'left');
  DIFFICULTIES.forEach((diff, i) => {
    button(ctx, buttons, `diff-${i}`, W / 2 - 190 + i * 176, 390, 160, 50, diff.name,
      { selected: ui.difficultyIndex === i, hover: ui.hover });
  });

  button(ctx, buttons, 'start', W / 2 - 190, 466, 380, 72, '🏁  START RACE',
    { primary: true, hover: ui.hover });

  // Controls, two columns.
  const controls = [
    ['↑ / W', 'accelerate'], ['↓ / S', 'brake · reverse'],
    ['← → / A D', 'steer'], ['SPACE / SHIFT', 'drift (hold, then release for turbo)'],
    ['E / click', 'use item'], ['hold mouse', 'steer toward cursor'],
    ['P / Esc', 'pause'], ['R restart · M mute', ''],
  ];
  panel(ctx, W / 2 - 452, 566, 904, 118, 16);
  controls.forEach(([key, action], i) => {
    const col = i % 4;
    const row = Math.floor(i / 4);
    const x = W / 2 - 428 + col * 228;
    const y = 598 + row * 52;
    text(ctx, key, x, y, 18, GOLD);
    text(ctx, action, x, y + 24, 15.5, 'rgba(255,246,224,0.8)', 'left', 600);
  });
  text(ctx, 'Tip: the dirt cut across the hairpin is shorter — if you can hold it. Item boxes favour whoever is losing.',
    W / 2, H - 26, 17, 'rgba(255,246,224,0.65)', 'center', 600);
}

export function drawPause(ctx, view, ui, buttons) {
  const W = view.width;
  const H = view.height;
  ctx.fillStyle = 'rgba(20,14,34,0.62)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 230, H / 2 - 210, 460, 420, 22);
  text(ctx, 'PAUSED', W / 2, H / 2 - 150, 48, '#ffe95e', 'center', 900);
  button(ctx, buttons, 'resume', W / 2 - 170, H / 2 - 96, 340, 60, '▶  Resume', { primary: true, hover: ui.hover });
  button(ctx, buttons, 'restart', W / 2 - 170, H / 2 - 20, 340, 60, '↻  Restart race', { hover: ui.hover });
  button(ctx, buttons, 'title', W / 2 - 170, H / 2 + 56, 340, 60, '🏮  Change track', { hover: ui.hover });
  text(ctx, 'P / Esc to resume', W / 2, H / 2 + 162, 17, 'rgba(255,246,224,0.6)', 'center', 600);
}

export function drawResults(ctx, race, view, ui, buttons) {
  const W = view.width;
  const H = view.height;
  const player = race.player;
  ctx.fillStyle = 'rgba(20,14,34,0.45)';
  ctx.fillRect(0, 0, W, H);
  const panelW = 620;
  const panelX = W / 2 - panelW / 2;
  const panelY = 74;
  panel(ctx, panelX, panelY, panelW, 520, 24);
  const won = player.position === 1;
  text(ctx, won ? '🏆 YOU WIN!' : `FINISHED ${ORDINALS[player.position - 1].toUpperCase()}`,
    W / 2, panelY + 52, 52, won ? '#ffe95e' : INK, 'center', 900);
  text(ctx, `${race.track.name} · ${race.difficulty.name} rivals · your time ${formatTime(player.finishTime)}`,
    W / 2, panelY + 96, 19, 'rgba(255,246,224,0.8)', 'center', 600);

  race.standings.forEach((kart, i) => {
    const y = panelY + 140 + i * 40;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,217,138,0.22)';
      ctx.beginPath();
      ctx.roundRect(panelX + 26, y - 18, panelW - 52, 36, 10);
      ctx.fill();
    }
    text(ctx, ORDINALS[i], panelX + 52, y, 22, i === 0 ? '#ffe95e' : INK);
    ctx.fillStyle = kart.racer.body;
    ctx.beginPath();
    ctx.roundRect(panelX + 118, y - 11, 26, 22, 6);
    ctx.fill();
    text(ctx, kart.isPlayer ? 'You (Ember)' : kart.racer.name, panelX + 160, y, 22,
      kart.isPlayer ? '#ffe95e' : INK, 'left', kart.isPlayer ? 900 : 700);
    const detail = kart.finished
      ? formatTime(kart.finishTime)
      : `+${Math.max(0, Math.round((player.progress - kart.progress) / 46))} m`;
    text(ctx, detail, panelX + panelW - 52, y, 21, 'rgba(255,246,224,0.85)', 'right');
  });

  const best = player.lapTimes.length ? Math.min(...player.lapTimes) : null;
  text(ctx, `Your laps: ${player.lapTimes.map(formatTime).join('  ·  ')}${best ? `   (best ${formatTime(best)})` : ''}`,
    W / 2, panelY + 140 + 8 * 40 + 8, 18, GOLD, 'center', 700);

  button(ctx, buttons, 'again', W / 2 - 320, panelY + 536, 300, 64, '↻  RACE AGAIN',
    { primary: true, hover: ui.hover });
  button(ctx, buttons, 'title', W / 2 + 20, panelY + 536, 300, 64, '🏮  CHANGE TRACK',
    { hover: ui.hover });
}
