// The hostiles: mites that chase, spinners that orbit and shoot, and the
// Bulwark elite that anchors every fifth wave. One job: enemy behaviour
// and drawing. Scores and drops are settled by the caller.
import { angleTo, clamp, distanceSquared, randomRange } from './rng.js';

export const ENEMY_TYPES = {
  mite: { radius: 15, hp: 1, score: 50, color: '#ff4d8d', speed: 95 },
  spinner: { radius: 18, hp: 2, score: 100, color: '#ff9a3c', speed: 70 },
  bulwark: { radius: 42, hp: 14, score: 500, color: '#2ee6a8', speed: 42 },
};

export function spawnEnemy(state, type, x, y) {
  const def = ENEMY_TYPES[type];
  const enemy = {
    type,
    x, y,
    vx: 0, vy: 0,
    hp: def.hp,
    maxHp: def.hp,
    radius: def.radius,
    score: def.score,
    color: def.color,
    speed: def.speed * (1 + (state.wave - 1) * 0.07),
    angle: Math.random() * Math.PI * 2,
    spin: 0,
    fireTimer: 1.2 + Math.random() * 1.4,
    burstTimer: 2.5,
    wobble: Math.random() * Math.PI * 2,
    hitFlash: 0,
  };
  state.enemies.push(enemy);
  return enemy;
}

export function spawnAtEdge(state, type) {
  const rng = state.rng;
  const side = Math.floor(rng() * 4);
  let x;
  let y;
  if (side === 0) { x = randomRange(rng, 40, 1240); y = -30; }
  else if (side === 1) { x = 1310; y = randomRange(rng, 40, 680); }
  else if (side === 2) { x = randomRange(rng, 40, 1240); y = 750; }
  else { x = -30; y = randomRange(rng, 40, 680); }
  return spawnEnemy(state, type, x, y);
}

function steerToward(enemy, tx, ty, accel, dt) {
  const a = angleTo(enemy.x, enemy.y, tx, ty);
  enemy.vx += Math.cos(a) * accel * dt;
  enemy.vy += Math.sin(a) * accel * dt;
}

function limitSpeed(enemy, max) {
  const speed = Math.hypot(enemy.vx, enemy.vy);
  if (speed > max) {
    enemy.vx = (enemy.vx / speed) * max;
    enemy.vy = (enemy.vy / speed) * max;
  }
}

export function updateEnemies(state, dt) {
  const player = state.player;
  for (const enemy of state.enemies) {
    enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);
    enemy.wobble += dt * 2;
    if (enemy.type === 'mite') {
      // Chaser with a drunken wobble so its path reads at a glance.
      steerToward(enemy, player.x, player.y, 260, dt);
      enemy.vx += Math.cos(enemy.wobble) * 40 * dt;
      enemy.vy += Math.sin(enemy.wobble) * 40 * dt;
      limitSpeed(enemy, enemy.speed);
      enemy.angle = Math.atan2(enemy.vy, enemy.vx);
    } else if (enemy.type === 'spinner') {
      // Holds an orbit ring around the player and fires aimed shots.
      const dx = enemy.x - player.x;
      const dy = enemy.y - player.y;
      const dist = Math.hypot(dx, dy) || 1;
      const want = 270;
      const radial = (dist - want) / want;
      const tx = player.x + (dx / dist) * want;
      const ty = player.y + (dy / dist) * want;
      steerToward(enemy, tx, ty, 200, dt);
      // Strafe along the ring.
      enemy.vx += (-dy / dist) * 90 * dt;
      enemy.vy += (dx / dist) * 90 * dt;
      limitSpeed(enemy, enemy.speed + 40);
      enemy.spin += dt * 3;
      enemy.fireTimer -= dt;
      if (enemy.fireTimer <= 0 && dist < 560) {
        enemy.fireTimer = Math.max(1.15, 2.3 - state.wave * 0.09);
        const a = angleTo(enemy.x, enemy.y, player.x, player.y);
        state.enemyBullets.push({
          x: enemy.x, y: enemy.y,
          vx: Math.cos(a) * 210, vy: Math.sin(a) * 210,
          life: 4, radius: 6,
        });
      }
    } else {
      // Bulwark: slow, relentless, radial bursts every few seconds.
      steerToward(enemy, player.x, player.y, 120, dt);
      limitSpeed(enemy, enemy.speed);
      enemy.spin += dt * 0.8;
      enemy.burstTimer -= dt;
      if (enemy.burstTimer <= 0) {
        enemy.burstTimer = 3.1;
        for (let i = 0; i < 10; i += 1) {
          const a = (i / 10) * Math.PI * 2 + enemy.spin;
          state.enemyBullets.push({
            x: enemy.x + Math.cos(a) * enemy.radius,
            y: enemy.y + Math.sin(a) * enemy.radius,
            vx: Math.cos(a) * 170, vy: Math.sin(a) * 170,
            life: 5, radius: 6,
          });
        }
      }
    }
    enemy.x += enemy.vx * dt;
    enemy.y += enemy.vy * dt;
    enemy.x = clamp(enemy.x, -60, 1340);
    enemy.y = clamp(enemy.y, -60, 780);
  }
}

export function drawEnemy(ctx, enemy, time) {
  ctx.save();
  ctx.translate(enemy.x, enemy.y);
  const flash = enemy.hitFlash > 0;
  const body = flash ? '#ffffff' : enemy.color;
  ctx.shadowColor = enemy.color;
  ctx.shadowBlur = 14;
  if (enemy.type === 'mite') {
    ctx.rotate(enemy.angle);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-10, 11);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-10, -11);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#2a0616';
    ctx.beginPath();
    ctx.arc(6, -4, 2.6, 0, Math.PI * 2);
    ctx.arc(6, 4, 2.6, 0, Math.PI * 2);
    ctx.fill();
  } else if (enemy.type === 'spinner') {
    ctx.rotate(enemy.spin);
    ctx.fillStyle = body;
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      const px = Math.cos(a) * 19;
      const py = Math.sin(a) * 19;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#2a1503';
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe9c9';
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Bulwark: a heavy ring with a pulsing core and an HP arc.
    ctx.rotate(enemy.spin);
    ctx.strokeStyle = body;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(0, 0, 40, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    const pulse = 10 + Math.sin(time * 4) * 3;
    ctx.fillStyle = '#eafff6';
    ctx.beginPath();
    ctx.arc(0, 0, pulse, 0, Math.PI * 2);
    ctx.fill();
    // HP arc above the ring.
    ctx.rotate(-enemy.spin);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 48, -Math.PI / 2, -Math.PI / 2 + (enemy.hp / enemy.maxHp) * Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawEnemies(ctx, state, time) {
  for (const enemy of state.enemies) drawEnemy(ctx, enemy, time);
}

export function nearestEnemy(state, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const enemy of state.enemies) {
    const d = distanceSquared(x, y, enemy.x, enemy.y);
    if (d < bestD) {
      bestD = d;
      best = enemy;
    }
  }
  return best;
}
