// VOID HARVEST — entry point.
// Owns the game state, the frame loop, collisions, and the staged
// screenshot scenes (?shot=title|play|elite|over&seed=N). The rules live in
// the modules: player.js flies, enemies.js hunts, shards.js pays,
// waves.js directs, hud.js shows, audio.js sounds, particles.js sparkles.
import { createInput, wasPressed, clearPressed, firing } from './input.js';
import { makeRng, clamp, distanceSquared } from './rng.js';
import {
  createStarfield, drawStarfield, createEffects, updateEffects,
  applyShake, drawEffects, spawnExplosion, spawnSparks, addShake, addFlash, addFloater,
} from './particles.js';
import { createPlayer, resetPlayer, updatePlayer, playerCanFire, fireBullet, drawPlayer, PLAYER_RADIUS } from './player.js';
import { updateEnemies, drawEnemies, nearestEnemy, ENEMY_TYPES, spawnEnemy } from './enemies.js';
import { updateShards, drawShards, dropShards, dropPowerup, comboMultiplier } from './shards.js';
import { startWave, updateWaves } from './waves.js';
import { drawHud, drawTitle, drawGameOver, drawPaused } from './hud.js';
import {
  unlockAudio, toggleMute, playExplode, playHurt, playGameOver, playClick,
  startMusic, stopMusic,
} from './audio.js';

const WIDTH = 1280;
const HEIGHT = 720;
const DANGER_RANGE = 150;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

function readBest() {
  try {
    return Number(window.localStorage.getItem('void-harvest-best') || 0) || 0;
  } catch {
    return 0;
  }
}

function writeBest(score) {
  try {
    window.localStorage.setItem('void-harvest-best', String(score));
  } catch {
    // Hosted pages may block storage; the best score is a nicety, not a rule.
  }
}

function createState(seed) {
  const rng = makeRng(seed);
  return {
    rng,
    mode: 'title',
    time: 0,
    score: 0,
    best: readBest(),
    lives: 3,
    wave: 0,
    combo: 1,
    comboTimer: 0,
    kills: 0,
    shardsCollected: 0,
    player: createPlayer(),
    bullets: [],
    enemies: [],
    enemyBullets: [],
    shards: [],
    spawnQueue: [],
    spawnTimer: 0,
    waveBanner: 0,
    betweenWaves: false,
    betweenTimer: 0,
    effects: createEffects(),
    starfield: createStarfield(WIDTH, HEIGHT, rng),
    autopilot: false,
    overAt: 0,
  };
}

const params = new URLSearchParams(window.location.search);
const shotScene = params.get('shot');
const shotSeed = params.get('seed') ? Number(params.get('seed')) : null;
const state = createState(shotSeed);
const input = createInput(canvas);

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function startRun() {
  resetPlayer(state.player);
  state.bullets = [];
  state.enemies = [];
  state.enemyBullets = [];
  state.shards = [];
  state.spawnQueue = [];
  state.score = 0;
  state.lives = 3;
  state.combo = 1;
  state.comboTimer = 0;
  state.kills = 0;
  state.shardsCollected = 0;
  state.mode = 'playing';
  state.overAt = 0;
  startWave(state, 1);
  startMusic();
  announce('Run started. Wave 1.');
}

function endRun() {
  state.mode = 'over';
  state.overAt = state.time;
  if (state.score > state.best) {
    state.best = state.score;
    writeBest(state.best);
  }
  stopMusic();
  playGameOver();
  announce(`Game over. Final score ${state.score}, wave ${state.wave}.`);
}

function hurtPlayer() {
  const player = state.player;
  if (state.time < player.invulnerableUntil) return;
  if (player.shield) {
    player.shield = false;
    player.invulnerableUntil = state.time + 1.5;
    spawnExplosion(state.effects, player.x, player.y, '#5ac8ff', 26, 300);
    addShake(state.effects, 8, 0.3);
    playHurt();
    addFloater(state.effects, player.x, player.y - 30, 'SHIELD DOWN', '#5ac8ff');
    return;
  }
  state.lives -= 1;
  state.combo = 1;
  state.comboTimer = 0;
  spawnExplosion(state.effects, player.x, player.y, '#19c8f5', 34, 340);
  addShake(state.effects, 14, 0.45);
  addFlash(state.effects, '255,60,60', 0.3);
  playHurt();
  if (state.lives <= 0) {
    endRun();
  } else {
    player.invulnerableUntil = state.time + 2;
    announce(`${state.lives} ${state.lives === 1 ? 'life' : 'lives'} left.`);
  }
}

function killEnemy(enemy, index) {
  const player = state.player;
  const dx = enemy.x - player.x;
  const dy = enemy.y - player.y;
  const close = dx * dx + dy * dy < DANGER_RANGE * DANGER_RANGE;
  // Risk pays: a kill up close is worth half again, in points and shards.
  const mult = close ? 1.5 : 1;
  const points = Math.round(enemy.score * mult * (1 + (comboMultiplier(state) - 1) * 0.1));
  state.score += points;
  state.kills += 1;
  addFloater(state.effects, enemy.x, enemy.y - 14, `+${points}`, close ? '#ff9a3c' : '#ffe27a');
  if (close) addFloater(state.effects, enemy.x, enemy.y + 8, 'DANGER BONUS', '#ff9a3c');
  spawnExplosion(state.effects, enemy.x, enemy.y, enemy.color, enemy.type === 'bulwark' ? 46 : 22, enemy.type === 'bulwark' ? 380 : 260);
  playExplode(enemy.type === 'bulwark');
  addShake(state.effects, enemy.type === 'bulwark' ? 10 : 4, 0.25);
  const shardCount = enemy.type === 'bulwark' ? 6 : enemy.type === 'spinner' ? 3 : 2;
  dropShards(state, enemy.x, enemy.y, shardCount, state.rng);
  if (enemy.type === 'bulwark') {
    dropPowerup(state, enemy.x, enemy.y, 'shield');
  } else if (enemy.type === 'spinner' && state.rng() < 0.14) {
    dropPowerup(state, enemy.x, enemy.y, state.rng() < 0.5 ? 'rapid' : 'magnet');
  }
  state.enemies.splice(index, 1);
}

function updateBullets(dt) {
  for (const b of state.bullets) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
  }
  state.bullets = state.bullets.filter((b) => b.life > 0 && b.x > -20 && b.x < 1300 && b.y > -20 && b.y < 740);
  for (const b of state.enemyBullets) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
  }
  state.enemyBullets = state.enemyBullets.filter((b) => b.life > 0 && b.x > -20 && b.x < 1300 && b.y > -20 && b.y < 740);
}

function checkCollisions() {
  const player = state.player;
  // Player bullets vs enemies.
  for (let bi = state.bullets.length - 1; bi >= 0; bi -= 1) {
    const b = state.bullets[bi];
    let hit = false;
    for (let ei = state.enemies.length - 1; ei >= 0; ei -= 1) {
      const enemy = state.enemies[ei];
      const rr = enemy.radius + b.radius;
      if (distanceSquared(b.x, b.y, enemy.x, enemy.y) < rr * rr) {
        enemy.hp -= 1;
        enemy.hitFlash = 0.12;
        spawnSparks(state.effects, b.x, b.y, '#bdf3ff', 5);
        state.bullets.splice(bi, 1);
        hit = true;
        if (enemy.hp <= 0) killEnemy(enemy, ei);
        break;
      }
    }
    if (hit) continue;
  }
  // Enemies vs the player.
  if (state.time >= player.invulnerableUntil) {
    for (const enemy of state.enemies) {
      const rr = enemy.radius + PLAYER_RADIUS - 4;
      if (distanceSquared(enemy.x, enemy.y, player.x, player.y) < rr * rr) {
        hurtPlayer();
        break;
      }
    }
  }
  // Enemy bullets vs the player.
  if (state.time >= player.invulnerableUntil) {
    for (let i = state.enemyBullets.length - 1; i >= 0; i -= 1) {
      const b = state.enemyBullets[i];
      const rr = b.radius + PLAYER_RADIUS - 6;
      if (distanceSquared(b.x, b.y, player.x, player.y) < rr * rr) {
        state.enemyBullets.splice(i, 1);
        hurtPlayer();
        break;
      }
    }
  }
}

function drawBullets() {
  ctx.save();
  ctx.shadowColor = '#7deeff';
  ctx.shadowBlur = 10;
  ctx.fillStyle = '#aef4ff';
  for (const b of state.bullets) {
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.shadowColor = '#ff9a3c';
  ctx.fillStyle = '#ffb066';
  for (const b of state.enemyBullets) {
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// --- Autopilot: flies the ship for staged screenshots and demos. ---
function runAutopilot(dt) {
  const player = state.player;
  player.fireCooldown -= dt;
  if (player.rapidTimer > 0) player.rapidTimer -= dt;
  if (player.magnetTimer > 0) player.magnetTimer -= dt;
  const target = nearestShardOrEnemy();
  let tx = 640;
  let ty = 360;
  if (target) {
    tx = target.x;
    ty = target.y;
  }
  // Flee anything about to touch the ship.
  const threat = nearestEnemy(state, player.x, player.y);
  if (threat && distanceSquared(player.x, player.y, threat.x, threat.y) < 120 * 120) {
    tx = player.x + (player.x - threat.x);
    ty = player.y + (player.y - threat.y);
  }
  const dx = tx - player.x;
  const dy = ty - player.y;
  const dist = Math.hypot(dx, dy) || 1;
  const step = 300 * dt;
  player.x = clamp(player.x + (dx / dist) * Math.min(step, dist), 24, 1256);
  player.y = clamp(player.y + (dy / dist) * Math.min(step, dist), 24, 696);
  const aimTarget = nearestEnemy(state, player.x, player.y);
  if (aimTarget) {
    player.aim = Math.atan2(aimTarget.y - player.y, aimTarget.x - player.x);
    if (playerCanFire(player, { mouseDown: true, keys: new Set() })) fireBullet(player, state.bullets);
  }
  input.mouseX = player.x + Math.cos(player.aim) * 200;
  input.mouseY = player.y + Math.sin(player.aim) * 200;
}

function nearestShardOrEnemy() {
  const player = state.player;
  let best = null;
  let bestD = Infinity;
  for (const s of state.shards) {
    if (s.kind !== 'shard') continue;
    const d = distanceSquared(player.x, player.y, s.x, s.y);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  if (best) return best;
  return nearestEnemy(state, player.x, player.y);
}

// --- Staged scenes for screenshots: ?shot=title|play|elite|over&seed=N ---
function stageScene(scene) {
  if (scene === 'title') {
    state.mode = 'title';
    return;
  }
  if (scene === 'over') {
    startRun();
    state.score = 12450;
    state.wave = 7;
    state.kills = 143;
    state.shardsCollected = 96;
    state.lives = 0;
    state.waveBanner = 0;
    state.mode = 'over';
    state.overAt = state.time;
    return;
  }
  if (scene === 'play' || scene === 'elite') {
    startRun();
    state.autopilot = true;
    if (scene === 'play') {
      state.wave = 3;
      state.score = 2450;
      state.combo = 3;
      state.comboTimer = 2.2;
      for (let i = 0; i < 8; i += 1) {
        spawnEnemy(state, 'mite', 200 + state.rng() * 880, 120 + state.rng() * 420);
      }
      for (let i = 0; i < 3; i += 1) {
        spawnEnemy(state, 'spinner', 200 + state.rng() * 880, 120 + state.rng() * 420);
      }
      dropShards(state, 500, 300, 6, state.rng);
      dropShards(state, 820, 420, 6, state.rng);
    } else {
      state.wave = 5;
      state.score = 8200;
      state.combo = 5;
      state.comboTimer = 2.6;
      spawnEnemy(state, 'bulwark', 640, 220);
      for (let i = 0; i < 6; i += 1) {
        spawnEnemy(state, 'mite', 200 + state.rng() * 880, 120 + state.rng() * 420);
      }
      for (let i = 0; i < 2; i += 1) {
        spawnEnemy(state, 'spinner', 300 + state.rng() * 680, 150 + state.rng() * 360);
      }
      dropShards(state, 480, 380, 5, state.rng);
      dropShards(state, 860, 300, 5, state.rng);
    }
    state.spawnQueue = [];
    return;
  }
}

function update(dt) {
  state.time += dt;
  updateEffects(state.effects, dt);
  if (state.mode === 'title') {
    if (wasPressed(input, 'enter', 'mouse', ' ')) {
      unlockAudio();
      playClick();
      startRun();
    }
    return;
  }
  if (state.mode === 'over') {
    if (state.time - state.overAt > 0.6 && wasPressed(input, 'r', 'enter', 'mouse')) {
      unlockAudio();
      playClick();
      startRun();
    }
    return;
  }
  if (state.mode === 'paused') {
    if (wasPressed(input, 'p', 'escape', 'enter')) state.mode = 'playing';
    return;
  }
  if (state.mode !== 'playing') return;
  if (wasPressed(input, 'p', 'escape')) {
    state.mode = 'paused';
    return;
  }
  if (wasPressed(input, 'm')) toggleMute();
  if (wasPressed(input, 'r')) {
    startRun();
    return;
  }
  if (state.autopilot) runAutopilot(dt);
  else updatePlayer(state.player, input, dt, state.time, state.effects);
  if (playerCanFire(state.player, input) && !state.autopilot) fireBullet(state.player, state.bullets);
  updateBullets(dt);
  updateEnemies(state, dt);
  updateShards(state, dt);
  updateWaves(state, dt);
  checkCollisions();
}

function render() {
  ctx.save();
  drawStarfield(ctx, state.starfield, state.player.x, state.player.y, state.time);
  ctx.save();
  applyShake(ctx, state.effects);
  if (state.mode !== 'title') {
    drawShards(ctx, state, state.time);
    drawEnemies(ctx, state, state.time);
    drawBullets();
    if (state.mode !== 'over') drawPlayer(ctx, state.player, state.time);
    drawEffects(ctx, state.effects);
    drawHud(ctx, state);
  }
  ctx.restore();
  if (state.mode === 'title') drawTitle(ctx, state, state.time);
  if (state.mode === 'over') drawGameOver(ctx, state, state.time);
  if (state.mode === 'paused') drawPaused(ctx);
  ctx.restore();
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  render();
  clearPressed(input);
  requestAnimationFrame(frame);
}

if (shotScene) stageScene(shotScene);
window.__voidHarvest = { state, startRun };
requestAnimationFrame(frame);
