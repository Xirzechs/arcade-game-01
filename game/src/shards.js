// Starshards and power-ups: what dead hostiles drop, and why diving into
// danger to grab them is the whole scoring game.
// A shard is worth 25 x the combo multiplier; the combo climbs one step per
// shard caught within the combo window and resets when the window lapses.
import { clamp, distanceSquared, randomRange } from './rng.js';
import { playPickup, playPowerup } from './audio.js';
import { addFloater } from './particles.js';

export const SHARD_VALUE = 25;
export const COMBO_WINDOW = 3.0;
export const COMBO_MAX = 8;
export const SHARD_LIFETIME = 6;

export function dropShards(state, x, y, count, rng) {
  for (let i = 0; i < count; i += 1) {
    const angle = rng() * Math.PI * 2;
    const speed = 40 + rng() * 120;
    state.shards.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: SHARD_LIFETIME,
      spin: rng() * Math.PI * 2,
      kind: 'shard',
    });
  }
}

export function dropPowerup(state, x, y, kind) {
  state.shards.push({
    x, y, vx: 0, vy: 0,
    life: 9,
    spin: 0,
    kind,
  });
}

export function comboMultiplier(state) {
  return Math.max(1, state.combo);
}

export function updateShards(state, dt) {
  const player = state.player;
  for (const shard of state.shards) {
    shard.life -= dt;
    shard.spin += dt * 4;
    if (shard.kind === 'shard' && player.magnetTimer > 0) {
      // Magnet pulls shards home.
      const dx = player.x - shard.x;
      const dy = player.y - shard.y;
      const dist = Math.hypot(dx, dy) || 1;
      shard.vx += (dx / dist) * 900 * dt;
      shard.vy += (dy / dist) * 900 * dt;
    }
    shard.vx *= 1 - 1.4 * dt;
    shard.vy *= 1 - 1.4 * dt;
    shard.x += shard.vx * dt;
    shard.y += shard.vy * dt;
    shard.x = clamp(shard.x, 14, 1266);
    shard.y = clamp(shard.y, 14, 706);
  }
  state.shards = state.shards.filter((s) => s.life > 0);

  // Pickup: shards within the harvest radius pay out.
  for (let i = state.shards.length - 1; i >= 0; i -= 1) {
    const shard = state.shards[i];
    const d2 = distanceSquared(shard.x, shard.y, player.x, player.y);
    if (d2 < 30 * 30) {
      state.shards.splice(i, 1);
      if (shard.kind === 'shard') collectShard(state, shard);
      else collectPowerup(state, shard);
    }
  }

  if (state.comboTimer > 0) {
    state.comboTimer -= dt;
    if (state.comboTimer <= 0) state.combo = 1;
  }
}

function collectShard(state, shard) {
  state.combo = Math.min(COMBO_MAX, state.combo + 1);
  state.comboTimer = COMBO_WINDOW;
  const value = SHARD_VALUE * comboMultiplier(state);
  state.score += value;
  state.shardsCollected += 1;
  addFloater(state.effects, shard.x, shard.y - 10, `+${value}`, '#ffe27a');
  playPickup(state.combo);
}

function collectPowerup(state, shard) {
  const player = state.player;
  if (shard.kind === 'shield') {
    player.shield = true;
    addFloater(state.effects, shard.x, shard.y - 10, 'SHIELD UP', '#5ac8ff');
  } else if (shard.kind === 'rapid') {
    player.rapidTimer = 12;
    addFloater(state.effects, shard.x, shard.y - 10, 'RAPID FIRE', '#ff9a3c');
  } else if (shard.kind === 'magnet') {
    player.magnetTimer = 10;
    addFloater(state.effects, shard.x, shard.y - 10, 'MAGNET', '#c77dff');
  }
  playPowerup();
}

export function drawShards(ctx, state, time) {
  for (const shard of state.shards) {
    const blink = shard.life < 1.5 && Math.floor(time * 8) % 2 === 0;
    if (blink) continue;
    ctx.save();
    ctx.translate(shard.x, shard.y);
    if (shard.kind === 'shard') {
      ctx.rotate(shard.spin);
      ctx.shadowColor = '#ffd166';
      ctx.shadowBlur = 10;
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(6, 0);
      ctx.lineTo(0, 8);
      ctx.lineTo(-6, 0);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#fff7d6';
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.lineTo(3, 0);
      ctx.lineTo(0, 4);
      ctx.lineTo(-3, 0);
      ctx.closePath();
      ctx.fill();
    } else {
      // Power-up: a ringed orb with its letter.
      const colors = { shield: '#5ac8ff', rapid: '#ff9a3c', magnet: '#c77dff' };
      const letters = { shield: 'S', rapid: 'R', magnet: 'M' };
      const bob = Math.sin(time * 3 + shard.x) * 2;
      ctx.translate(0, bob);
      ctx.shadowColor = colors[shard.kind];
      ctx.shadowBlur = 14;
      ctx.fillStyle = colors[shard.kind];
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#0b1020';
      ctx.font = 'bold 14px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(letters[shard.kind], 0, 1);
    }
    ctx.restore();
  }
}
