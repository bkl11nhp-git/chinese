// Hiệu ứng âm thanh trò chơi, tự tổng hợp bằng Web Audio (không cần file). Bật/tắt bằng nút loa trong trò chơi (game_sound).

import { onAudioUnlock } from './speech.js';

let on = true;
let ac = null;

export function setSfxEnabled(v) { on = v !== false; }
export const sfxEnabled = () => on;

function A() {
  ac = ac || new (window.AudioContext || window.webkitAudioContext)();
  if (ac.state !== 'running') ac.resume?.();
  return ac;
}
onAudioUnlock(() => { try { A(); } catch { /* bỏ qua */ } });

/** Một nốt: dạng sóng, tần số đầu → cuối, độ dài, âm lượng, trễ. */
function osc(type, f0, f1, dur, vol = 0.12, at = 0) {
  const c = A();
  const t = c.currentTime + at;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.03);
}
/** Tiếng ồn có lọc: nước bắn, đất, nổ. */
function noise(dur, vol = 0.2, at = 0, freq = 1000, type = 'lowpass') {
  const c = A();
  const t = c.currentTime + at;
  const n = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, n, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  const g = c.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(c.destination);
  src.start(t);
}

const SOUNDS = {
  good: () => { osc('triangle', 880, 0, 0.12, 0.14); osc('triangle', 1320, 0, 0.2, 0.12, 0.07); },
  bad: () => { osc('sawtooth', 210, 110, 0.28, 0.07); osc('square', 160, 0, 0.18, 0.04, 0.05); },
  count: () => osc('square', 660, 0, 0.1, 0.05),
  go: () => { osc('square', 990, 0, 0.28, 0.06); osc('triangle', 1480, 0, 0.3, 0.05, 0.02); },
  step: () => noise(0.12, 0.12, 0, 2400, 'bandpass'),
  turbo: () => { osc('sawtooth', 260, 900, 0.35, 0.05); noise(0.35, 0.08, 0, 3000, 'highpass'); },
  trip: () => { osc('triangle', 420, 110, 0.32, 0.12); noise(0.15, 0.15, 0.12, 600); },
  hit: () => { noise(0.16, 0.4, 0, 900); osc('sine', 170, 55, 0.18, 0.28); },
  hurt: () => osc('square', 320, 140, 0.16, 0.05),
  reel: () => { for (let i = 0; i < 7; i++) osc('square', 1300 + i * 60, 0, 0.025, 0.025, i * 0.05); osc('sine', 280, 820, 0.45, 0.07, 0.3); },
  splash: () => { noise(0.4, 0.28, 0, 1600); noise(0.25, 0.1, 0.08, 4000, 'highpass'); },
  flee: () => { noise(0.2, 0.15, 0, 2600, 'bandpass'); osc('sine', 700, 180, 0.22, 0.06); },
  dig: () => { noise(0.1, 0.35, 0, 450); noise(0.12, 0.25, 0.11, 380); },
  coin: () => { osc('square', 988, 0, 0.08, 0.05); osc('square', 1319, 0, 0.28, 0.05, 0.08); },
  bomb: () => { noise(0.8, 0.5, 0, 380); osc('sine', 130, 28, 0.7, 0.35); },
  turn: () => { osc('sine', 523, 0, 0.12, 0.1); osc('sine', 784, 0, 0.18, 0.1, 0.1); },
  win: () => [523, 659, 784, 1046].forEach((f, i) => osc('triangle', f, 0, i === 3 ? 0.6 : 0.16, 0.13, i * 0.13)),
};

export function sfx(kind) {
  if (!on) return;
  try { SOUNDS[kind]?.(); } catch { /* không có Web Audio: bỏ qua */ }
}
