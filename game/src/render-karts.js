// Karts and the things that move with them: item boxes bobbing over the road,
// boost pads, dropped bombs, homing sparks, and the karts themselves — body,
// nose cone, steerable front wheels, driver, spoiler, exhaust flames when
// boosting, a bubble when shielded, a halo of sparks on a Lantern Star.

import { ITEMS } from './items.js';

export function drawItemBox(ctx, box, time) {
  if (!box.active) return;
  const bob = Math.sin(time * 3.2 + box.spin) * 5;
  const squash = 0.82 + Math.abs(Math.sin(time * 2.4 + box.spin)) * 0.3;
  ctx.save();
  ctx.translate(box.x, box.y + bob);
  ctx.rotate(Math.sin(time * 1.8 + box.spin) * 0.22);
  ctx.scale(squash, 1);
  // Glow so the row reads from half a screen away.
  const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 52);
  glow.addColorStop(0, 'rgba(255,217,138,0.5)');
  glow.addColorStop(1, 'rgba(255,217,138,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 52, 0, Math.PI * 2);
  ctx.fill();
  const grad = ctx.createLinearGradient(-20, -20, 20, 20);
  grad.addColorStop(0, '#ffe95e');
  grad.addColorStop(0.55, '#ffb84d');
  grad.addColorStop(1, '#e2543e');
  ctx.fillStyle = grad;
  ctx.strokeStyle = '#fff6e0';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.roundRect(-21, -21, 42, 42, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#7a2d16';
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, 2);
  ctx.restore();
}

export function drawBoostPad(ctx, pad, time) {
  ctx.save();
  ctx.translate(pad.x, pad.y);
  ctx.rotate(pad.angle);
  const pulse = 0.75 + Math.sin(time * 6) * 0.25 + (pad.flash > 0 ? 0.6 : 0);
  ctx.globalAlpha = Math.min(1, pulse);
  ctx.fillStyle = '#ff8a3e';
  ctx.beginPath();
  ctx.roundRect(-34, -40, 68, 80, 12);
  ctx.fill();
  ctx.fillStyle = '#ffd98a';
  for (const off of [-16, 10]) {
    ctx.beginPath();
    ctx.moveTo(off - 8, -26);
    ctx.lineTo(off + 16, 0);
    ctx.lineTo(off - 8, 26);
    ctx.lineTo(off - 8, 12);
    ctx.lineTo(off + 2, 0);
    ctx.lineTo(off - 8, -12);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function drawBomb(ctx, bomb, time) {
  ctx.save();
  ctx.translate(bomb.x, bomb.y);
  const blink = Math.sin(time * (bomb.fuse < 3 ? 22 : 9)) > 0;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(3, 6, 17, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#33333f';
  ctx.beginPath();
  ctx.arc(0, 0, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#55556a';
  ctx.beginPath();
  ctx.arc(-5, -6, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8a5a33';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(0, -16);
  ctx.quadraticCurveTo(7, -26, 13, -24);
  ctx.stroke();
  if (blink) {
    ctx.fillStyle = '#ffe95e';
    ctx.beginPath();
    ctx.arc(14, -24, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#e2543e';
  ctx.font = '900 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('!', 0, 1);
  ctx.restore();
}

export function drawSeeker(ctx, spark, time) {
  ctx.save();
  ctx.translate(spark.x, spark.y);
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 44);
  glow.addColorStop(0, 'rgba(255,233,94,0.85)');
  glow.addColorStop(1, 'rgba(255,138,62,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(spark.angle);
  ctx.fillStyle = '#ffe95e';
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(-8, -9);
  ctx.lineTo(-4, 0);
  ctx.lineTo(-8, 9);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff6e0';
  ctx.beginPath();
  ctx.arc(2, 0, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  void time;
}

// Item glyphs, shared by the HUD slot and the roulette.
export function drawItemGlyph(ctx, itemId, x, y, size) {
  const item = ITEMS[itemId];
  if (!item) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 40, size / 40);
  if (item.glyph === 'flame') {
    ctx.fillStyle = '#ff8a3e';
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.quadraticCurveTo(14, -2, 10, 10);
    ctx.quadraticCurveTo(6, 19, 0, 19);
    ctx.quadraticCurveTo(-12, 16, -11, 4);
    ctx.quadraticCurveTo(-10, -6, -3, -12);
    ctx.quadraticCurveTo(-3, -5, 1, -3);
    ctx.quadraticCurveTo(2, -10, 0, -18);
    ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath();
    ctx.ellipse(0, 10, 5.5, 8, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (item.glyph === 'bubble') {
    ctx.fillStyle = 'rgba(111,211,231,0.45)';
    ctx.strokeStyle = '#bff0ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(-4, -5, 8, Math.PI * 0.9, Math.PI * 1.5);
    ctx.stroke();
  } else if (item.glyph === 'bomb') {
    ctx.fillStyle = '#33333f';
    ctx.beginPath();
    ctx.arc(0, 3, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8a5a33';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.quadraticCurveTo(6, -20, 12, -18);
    ctx.stroke();
    ctx.fillStyle = '#ffe95e';
    ctx.beginPath();
    ctx.arc(13, -18, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (item.glyph === 'spark') {
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-6, -11);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-6, 11);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff6e0';
    ctx.beginPath();
    ctx.arc(3, 0, 6, 0, Math.PI * 2);
    ctx.fill();
  } else if (item.glyph === 'star') {
    ctx.fillStyle = '#ffe95e';
    ctx.strokeStyle = '#e8a93e';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 18 : 8;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawWheel(ctx, x, y, steer) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(steer);
  ctx.fillStyle = '#17171f';
  ctx.beginPath();
  ctx.roundRect(-9, -5.5, 18, 11, 4);
  ctx.fill();
  ctx.fillStyle = '#8a8aa0';
  ctx.beginPath();
  ctx.roundRect(-3, -2.5, 6, 5, 2);
  ctx.fill();
  ctx.restore();
}

// One kart, drawn nose toward +x in local space. `time` drives flame flicker
// and the star halo; `isPlayer` adds the marker arrow so you never lose
// yourself in the pack.
export function drawKart(ctx, kart, time, isPlayer) {
  const { body, trim, helmet } = kart.racer;
  ctx.save();
  ctx.translate(kart.x, kart.y);

  // Soft shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(4, 7, 27, 17, kart.angle, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(kart.angle);

  // Exhaust flames while boosting (longer and bluer for a super-turbo).
  if (kart.boostTime > 0 || kart.starTime > 0) {
    const superTurbo = kart.boostKind === 'super' || kart.starTime > 0;
    const flicker = 0.8 + Math.sin(time * 46 + kart.slot * 7) * 0.3;
    for (const side of [-8, 8]) {
      const len = (superTurbo ? 52 : 38) * flicker;
      const grad = ctx.createLinearGradient(-20, side, -20 - len, side);
      grad.addColorStop(0, superTurbo ? '#bff0ff' : '#ffd98a');
      grad.addColorStop(0.5, superTurbo ? '#3e7cb1' : '#ff8a3e');
      grad.addColorStop(1, 'rgba(226,84,62,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-19, side - 5);
      ctx.lineTo(-20 - len, side);
      ctx.lineTo(-19, side + 5);
      ctx.closePath();
      ctx.fill();
    }
  }

  const steer = kart.steerVisual * 0.5;
  drawWheel(ctx, 15, -17, steer);
  drawWheel(ctx, 15, 17, steer);
  drawWheel(ctx, -15, -18, 0);
  drawWheel(ctx, -15, 18, 0);

  // Body: rounded tub, nose cone, side pods.
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.roundRect(-21, -15, 42, 30, 11);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(18, -10);
  ctx.quadraticCurveTo(34, 0, 18, 10);
  ctx.quadraticCurveTo(12, 0, 18, -10);
  ctx.fill();
  ctx.fillStyle = trim;
  ctx.beginPath();
  ctx.roundRect(-21, -15, 42, 6, 3);
  ctx.roundRect(-21, 9, 42, 6, 3);
  ctx.fill();
  // Racing stripe down the nose.
  ctx.beginPath();
  ctx.moveTo(30, 0);
  ctx.lineTo(6, -4.5);
  ctx.lineTo(6, 4.5);
  ctx.closePath();
  ctx.fill();

  // Seat and driver: torso, arms to the wheel, helmet with a visor.
  ctx.fillStyle = '#2b2340';
  ctx.beginPath();
  ctx.roundRect(-14, -10, 20, 20, 7);
  ctx.fill();
  ctx.strokeStyle = body;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-2, -8);
  ctx.lineTo(9, -6);
  ctx.moveTo(-2, 8);
  ctx.lineTo(9, 6);
  ctx.stroke();
  ctx.strokeStyle = '#17171f';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(11, 0, 6.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = helmet;
  ctx.beginPath();
  ctx.arc(-4, 0, 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2b3a55';
  ctx.beginPath();
  ctx.ellipse(1.5, 0, 5, 7, 0, -Math.PI / 2, Math.PI / 2);
  ctx.fill();
  ctx.fillStyle = trim;
  ctx.beginPath();
  ctx.arc(-4, 0, 9.5, Math.PI * 0.75, Math.PI * 1.25);
  ctx.lineTo(-4, 0);
  ctx.fill();

  // Rear spoiler on two struts.
  ctx.fillStyle = '#2b2340';
  ctx.fillRect(-24, -13, 5, 5);
  ctx.fillRect(-24, 8, 5, 5);
  ctx.fillStyle = trim;
  ctx.beginPath();
  ctx.roundRect(-28, -17, 8, 34, 3);
  ctx.fill();

  ctx.restore();

  // Shield bubble and star halo ride above the kart, unrotated.
  if (kart.shieldTime > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    const wobble = 1 + Math.sin(time * 5 + kart.slot) * 0.04;
    ctx.scale(wobble, wobble);
    ctx.fillStyle = 'rgba(111,211,231,0.20)';
    ctx.strokeStyle = 'rgba(191,240,255,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(-9, -11, 17, Math.PI * 0.85, Math.PI * 1.45);
    ctx.stroke();
    ctx.restore();
  }
  if (kart.starTime > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    for (let i = 0; i < 6; i++) {
      const a = time * 4.5 + (i * Math.PI) / 3;
      drawItemGlyph(ctx, 'star', Math.cos(a) * 40, Math.sin(a) * 40, 17);
    }
    ctx.restore();
  }
  if (kart.spinTime > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y - 34);
    ctx.fillStyle = '#ffe95e';
    ctx.font = '900 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('✦ ✦', Math.sin(time * 14) * 5, 0);
    ctx.restore();
  }
  if (isPlayer) {
    const bobY = Math.sin(time * 4) * 4;
    ctx.save();
    ctx.translate(kart.x, kart.y - 52 + bobY);
    ctx.fillStyle = '#ffe95e';
    ctx.strokeStyle = '#7a2d16';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, 13);
    ctx.lineTo(-11, -4);
    ctx.lineTo(-4, -4);
    ctx.lineTo(-4, -13);
    ctx.lineTo(4, -13);
    ctx.lineTo(4, -4);
    ctx.lineTo(11, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
