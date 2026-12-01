// Particles, floating score text, screen shake, and the parallax starfield.
// Everything here is cosmetic: it never changes the score or the outcome.
import { randomRange } from './rng.js';

export function createStarfield(width, height, rng) {
  const layers = [];
  for (let layer = 0; layer < 3; layer += 1) {
    const stars = [];
    const count = 40 + layer * 30;
    for (let i = 0; i < count; i += 1) {
      stars.push({
        x: rng() * width,
        y: rng() * height,
        size: 0.6 + layer * 0.7,
        twinkle: rng() * Math.PI * 2,
      });
    }
    layers.push({ depth: 0.15 + layer * 0.25, stars });
  }
  return { width, height, layers };
}

export function drawStarfield(ctx, field, playerX, playerY, time) {
  ctx.save();
  ctx.fillStyle = '#05060f';
  ctx.fillRect(0, 0, field.width, field.height);
  // A faint nebula wash so the field is never flat black.
  const nebula = ctx.createRadialGradient(960, 180, 40, 960, 180, 620);
  nebula.addColorStop(0, 'rgba(64, 32, 120, 0.28)');
  nebula.addColorStop(0.55, 'rgba(20, 60, 110, 0.12)');
  nebula.addColorStop(1, 'rgba(5, 6, 15, 0)');
  ctx.fillStyle = nebula;
  ctx.fillRect(0, 0, field.width, field.height);
  const nebula2 = ctx.createRadialGradient(180, 620, 30, 180, 620, 480);
  nebula2.addColorStop(0, 'rgba(120, 30, 80, 0.20)');
  nebula2.addColorStop(1, 'rgba(5, 6, 15, 0)');
  ctx.fillStyle = nebula2;
  ctx.fillRect(0, 0, field.width, field.height);
  for (const layer of field.layers) {
    const ox = (playerX * layer.depth) % field.width;
    const oy = (playerY * layer.depth) % field.height;
    for (const star of layer.stars) {
      let sx = star.x - ox;
      let sy = star.y - oy;
      if (sx < 0) sx += field.width;
      if (sy < 0) sy += field.height;
      const alpha = 0.45 + 0.4 * Math.sin(time * 1.7 + star.twinkle);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#cfe6ff';
      ctx.fillRect(sx, sy, star.size, star.size);
    }
  }
  ctx.restore();
}

export function createEffects() {
  return {
    particles: [],
    floaters: [],
    shakeTime: 0,
    shakePower: 0,
    flashTime: 0,
    flashColor: '255,60,60',
  };
}

export function addShake(effects, power, duration = 0.35) {
  effects.shakePower = Math.max(effects.shakePower, power);
  effects.shakeTime = Math.max(effects.shakeTime, duration);
}

export function addFlash(effects, color, duration = 0.25) {
  effects.flashColor = color;
  effects.flashTime = Math.max(effects.flashTime, duration);
}

export function spawnExplosion(effects, x, y, color, count = 22, speed = 260) {
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.9);
    effects.particles.push({
      x, y,
      vx: Math.cos(angle) * v,
      vy: Math.sin(angle) * v,
      life: 0.5 + Math.random() * 0.5,
      maxLife: 1,
      size: 1.5 + Math.random() * 3,
      color,
    });
  }
}

export function spawnSparks(effects, x, y, color, count = 8) {
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const v = 60 + Math.random() * 160;
    effects.particles.push({
      x, y,
      vx: Math.cos(angle) * v,
      vy: Math.sin(angle) * v,
      life: 0.25 + Math.random() * 0.3,
      maxLife: 0.55,
      size: 1 + Math.random() * 1.5,
      color,
    });
  }
}

export function spawnThrust(effects, x, y, angle) {
  effects.particles.push({
    x, y,
    vx: Math.cos(angle) * 120 + randomRange(Math.random, -30, 30),
    vy: Math.sin(angle) * 120 + randomRange(Math.random, -30, 30),
    life: 0.3,
    maxLife: 0.3,
    size: 2 + Math.random() * 2,
    color: '#ff9a3c',
  });
}

export function addFloater(effects, x, y, text, color = '#ffe27a') {
  effects.floaters.push({ x, y, text, color, life: 1.1, maxLife: 1.1 });
}

export function updateEffects(effects, dt) {
  for (const p of effects.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 1 - 2.2 * dt;
    p.vy *= 1 - 2.2 * dt;
    p.life -= dt;
  }
  effects.particles = effects.particles.filter((p) => p.life > 0);
  for (const f of effects.floaters) {
    f.y -= 42 * dt;
    f.life -= dt;
  }
  effects.floaters = effects.floaters.filter((f) => f.life > 0);
  if (effects.shakeTime > 0) effects.shakeTime -= dt;
  else effects.shakePower = 0;
  if (effects.flashTime > 0) effects.flashTime -= dt;
}

export function applyShake(ctx, effects) {
  if (effects.shakeTime <= 0) return;
  const mag = effects.shakePower * (effects.shakeTime / 0.35);
  ctx.translate((Math.random() * 2 - 1) * mag, (Math.random() * 2 - 1) * mag);
}

export function drawEffects(ctx, effects) {
  for (const p of effects.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  ctx.font = 'bold 17px "Segoe UI", system-ui, sans-serif';
  for (const f of effects.floaters) {
    ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  if (effects.flashTime > 0) {
    ctx.fillStyle = `rgba(${effects.flashColor},${(effects.flashTime / 0.25) * 0.16})`;
    ctx.fillRect(0, 0, 1280, 720);
  }
}
