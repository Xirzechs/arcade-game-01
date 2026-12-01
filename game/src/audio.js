// All sound is synthesized with WebAudio: no audio files, no network.
// One shared AudioContext, one master gain, and a tiny bass sequencer
// that pulses while a run is in progress. M toggles mute.
let audioCtx = null;
let masterGain = null;
let muted = false;
let musicTimer = null;
let musicStep = 0;

const BASS_LINE = [55, 0, 55, 0, 65.41, 0, 49, 0, 55, 0, 55, 0, 73.42, 65.41, 58.27, 0];

function ensureContext() {
  if (audioCtx) return true;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  audioCtx = new AC();
  masterGain = audioCtx.createGain();
  masterGain.gain.value = 0.5;
  masterGain.connect(audioCtx.destination);
  return true;
}

export function unlockAudio() {
  if (ensureContext() && audioCtx.state === 'suspended') audioCtx.resume();
}

export function toggleMute() {
  muted = !muted;
  if (masterGain) masterGain.gain.value = muted ? 0 : 0.5;
  return muted;
}

export function isMuted() {
  return muted;
}

function tone({ type = 'sine', freq = 440, freqEnd = null, dur = 0.15, vol = 0.3, delay = 0 }) {
  if (!ensureContext() || muted) return;
  const t0 = audioCtx.currentTime + delay;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (freqEnd !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst({ dur = 0.3, vol = 0.4, lowpass = 1200 }) {
  if (!ensureContext() || muted) return;
  const t0 = audioCtx.currentTime;
  const len = Math.max(1, Math.floor(audioCtx.sampleRate * dur));
  const buffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = audioCtx.createBufferSource();
  src.buffer = buffer;
  const filter = audioCtx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowpass;
  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(masterGain);
  src.start(t0);
}

export function playShoot() {
  tone({ type: 'square', freq: 880, freqEnd: 520, dur: 0.07, vol: 0.12 });
}

export function playExplode(big = false) {
  noiseBurst({ dur: big ? 0.5 : 0.25, vol: big ? 0.5 : 0.3, lowpass: big ? 900 : 1600 });
  tone({ type: 'sawtooth', freq: big ? 160 : 220, freqEnd: 40, dur: big ? 0.45 : 0.25, vol: 0.2 });
}

export function playPickup(comboStep) {
  // The pickup arpeggio climbs with the combo: risk sounds rewarding.
  const base = 520 * Math.pow(1.059463, Math.min(comboStep, 12));
  tone({ type: 'sine', freq: base, dur: 0.09, vol: 0.22 });
  tone({ type: 'sine', freq: base * 1.5, dur: 0.12, vol: 0.18, delay: 0.05 });
}

export function playHurt() {
  tone({ type: 'sawtooth', freq: 320, freqEnd: 60, dur: 0.4, vol: 0.35 });
  noiseBurst({ dur: 0.3, vol: 0.3, lowpass: 700 });
}

export function playWaveHorn() {
  tone({ type: 'triangle', freq: 220, dur: 0.35, vol: 0.25 });
  tone({ type: 'triangle', freq: 330, dur: 0.35, vol: 0.25, delay: 0.12 });
  tone({ type: 'triangle', freq: 440, dur: 0.5, vol: 0.25, delay: 0.24 });
}

export function playPowerup() {
  tone({ type: 'sine', freq: 660, freqEnd: 990, dur: 0.18, vol: 0.25 });
  tone({ type: 'sine', freq: 990, freqEnd: 1320, dur: 0.22, vol: 0.2, delay: 0.1 });
}

export function playGameOver() {
  tone({ type: 'triangle', freq: 392, freqEnd: 370, dur: 0.5, vol: 0.3 });
  tone({ type: 'triangle', freq: 311, freqEnd: 294, dur: 0.5, vol: 0.3, delay: 0.4 });
  tone({ type: 'triangle', freq: 233, freqEnd: 110, dur: 1.1, vol: 0.3, delay: 0.8 });
}

export function playClick() {
  tone({ type: 'sine', freq: 1200, dur: 0.05, vol: 0.15 });
}

export function startMusic() {
  if (!ensureContext() || musicTimer) return;
  musicTimer = window.setInterval(() => {
    if (muted || !audioCtx) return;
    const freq = BASS_LINE[musicStep % BASS_LINE.length];
    musicStep += 1;
    if (freq > 0) tone({ type: 'sine', freq, dur: 0.22, vol: 0.1 });
  }, 240);
}

export function stopMusic() {
  if (musicTimer) {
    window.clearInterval(musicTimer);
    musicTimer = null;
  }
}
