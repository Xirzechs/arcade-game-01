// The harvester drone: thrust physics, turret aim, firing, shield and drawing.
// One job: everything about the player ship lives here.
import { clamp } from './rng.js';
import { playShoot } from './audio.js';
import { spawnThrust } from './particles.js';

export const PLAYER_RADIUS = 16;
export const PLAYER_MAX_SPEED = 360;
export const PLAYER_ACCEL = 2600;

export function createPlayer() {
  return {
    x: 640,
    y: 480,
    vx: 0,
    vy: 0,
    aim: -Math.PI / 2,
    fireCooldown: 0,
    fireInterval: 0.16,
    rapidTimer: 0,
    shield: false,
    magnetTimer: 0,
    invulnerableUntil: 0,
    thrusting: false,
  };
}

export function resetPlayer(player) {
  player.x = 640;
  player.y = 480;
  player.vx = 0;
  player.vy = 0;
  player.aim = -Math.PI / 2;
  player.fireCooldown = 0;
  player.fireInterval = 0.16;
  player.rapidTimer = 0;
  player.shield = false;
  player.magnetTimer = 0;
  player.invulnerableUntil = 0;
}

export function updatePlayer(player, input, dt, time, effects) {
  const steer = { x: 0, y: 0 };
  if (input.keys.has('a') || input.keys.has('arrowleft')) steer.x -= 1;
  if (input.keys.has('d') || input.keys.has('arrowright')) steer.x += 1;
  if (input.keys.has('w') || input.keys.has('arrowup')) steer.y -= 1;
  if (input.keys.has('s') || input.keys.has('arrowdown')) steer.y += 1;
  const len = Math.hypot(steer.x, steer.y);
  if (len > 0) {
    steer.x /= len;
    steer.y /= len;
    player.vx += steer.x * PLAYER_ACCEL * dt;
    player.vy += steer.y * PLAYER_ACCEL * dt;
    player.thrusting = true;
    // Exhaust puffs from the rear of the ship.
    const backAngle = Math.atan2(steer.y, steer.x) + Math.PI;
    spawnThrust(effects, player.x + Math.cos(backAngle) * 18, player.y + Math.sin(backAngle) * 18, backAngle);
  } else {
    player.thrusting = false;
  }
  const damp = Math.exp(-2.4 * dt);
  player.vx *= damp;
  player.vy *= damp;
  const speed = Math.hypot(player.vx, player.vy);
  if (speed > PLAYER_MAX_SPEED) {
    player.vx = (player.vx / speed) * PLAYER_MAX_SPEED;
    player.vy = (player.vy / speed) * PLAYER_MAX_SPEED;
  }
  player.x = clamp(player.x + player.vx * dt, 24, 1256);
  player.y = clamp(player.y + player.vy * dt, 24, 696);
  player.aim = Math.atan2(input.mouseY - player.y, input.mouseX - player.x);

  if (player.rapidTimer > 0) player.rapidTimer -= dt;
  player.fireInterval = player.rapidTimer > 0 ? 0.085 : 0.16;
  if (player.magnetTimer > 0) player.magnetTimer -= dt;
  player.fireCooldown -= dt;
}

export function playerCanFire(player, input) {
  return player.fireCooldown <= 0 && (input.mouseDown || input.keys.has(' '));
}

export function fireBullet(player, bullets) {
  player.fireCooldown = player.fireInterval;
  const spread = (Math.random() - 0.5) * 0.06;
  const angle = player.aim + spread;
  bullets.push({
    x: player.x + Math.cos(angle) * 22,
    y: player.y + Math.sin(angle) * 22,
    vx: Math.cos(angle) * 760 + player.vx * 0.4,
    vy: Math.sin(angle) * 760 + player.vy * 0.4,
    life: 0.9,
    radius: 4,
  });
  playShoot();
}

export function drawPlayer(ctx, player, time) {
  const blink = time < player.invulnerableUntil && Math.floor(time * 14) % 2 === 0;
  ctx.save();
  ctx.translate(player.x, player.y);
  if (blink) ctx.globalAlpha = 0.35;
  // Shield ring.
  if (player.shield) {
    ctx.strokeStyle = 'rgba(90, 200, 255, 0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 30 + Math.sin(time * 5) * 2, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Hull: a swept dart with a glowing core, nose toward the aim.
  const heading = player.aim;
  ctx.rotate(heading + Math.PI / 2);
  ctx.shadowColor = '#37e0ff';
  ctx.shadowBlur = 16;
  ctx.fillStyle = '#19c8f5';
  ctx.beginPath();
  ctx.moveTo(0, -20);
  ctx.lineTo(13, 12);
  ctx.lineTo(5, 7);
  ctx.lineTo(-5, 7);
  ctx.lineTo(-13, 12);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#eafcff';
  ctx.beginPath();
  ctx.arc(0, -4, 5, 0, Math.PI * 2);
  ctx.fill();
  // Twin collector prongs.
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-13, 12);
  ctx.lineTo(-19, 20);
  ctx.moveTo(13, 12);
  ctx.lineTo(19, 20);
  ctx.stroke();
  ctx.restore();
}
