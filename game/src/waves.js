// The wave director: what spawns, in what order, and how fast it escalates.
// Wave N fields 5 + 3N mites and a growing share of spinners; every fifth
// wave a Bulwark anchors the field. Clearing a wave pays a bonus and the
// next wave starts after a short breather.
import { spawnAtEdge } from './enemies.js';
import { playWaveHorn } from './audio.js';
import { randomRange } from './rng.js';

export function waveComposition(wave) {
  const mites = 5 + wave * 3;
  const spinners = Math.floor(wave / 2);
  const bulwarks = wave % 5 === 0 ? 1 : 0;
  return { mites, spinners, bulwarks };
}

export function startWave(state, wave) {
  state.wave = wave;
  const comp = waveComposition(wave);
  const queue = [];
  for (let i = 0; i < comp.mites; i += 1) queue.push('mite');
  for (let i = 0; i < comp.spinners; i += 1) queue.push('spinner');
  for (let i = 0; i < comp.bulwarks; i += 1) queue.push('bulwark');
  // Shuffle the queue so the mix arrives in no fixed order.
  for (let i = queue.length - 1; i > 0; i -= 1) {
    const j = Math.floor(state.rng() * (i + 1));
    [queue[i], queue[j]] = [queue[j], queue[i]];
  }
  state.spawnQueue = queue;
  state.spawnTimer = 0.4;
  state.waveBanner = 2.4;
  state.betweenWaves = false;
  playWaveHorn();
}

export function updateWaves(state, dt) {
  // Trickle the queue in; the interval tightens as waves climb.
  if (state.spawnQueue.length > 0) {
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      const interval = Math.max(0.35, 0.95 - state.wave * 0.05);
      state.spawnTimer = interval * randomRange(state.rng, 0.7, 1.3);
      spawnAtEdge(state, state.spawnQueue.shift());
    }
  } else if (state.enemies.length === 0 && !state.betweenWaves) {
    // Wave cleared: bonus, banner, breather, then the next wave.
    const bonus = 250;
    state.score += bonus;
    state.betweenWaves = true;
    state.betweenTimer = 3.0;
    state.waveBanner = 2.4;
  }
  if (state.betweenWaves) {
    state.betweenTimer -= dt;
    if (state.betweenTimer <= 0) startWave(state, state.wave + 1);
  }
  if (state.waveBanner > 0) state.waveBanner -= dt;
}
