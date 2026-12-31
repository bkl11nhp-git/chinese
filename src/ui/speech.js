// Phát âm (mục 9.6). Ba nguồn:
//   1. File tiếng đóng sẵn (public/voice/*.mp3): dùng trên iPhone và máy không có giọng tiếng Trung.
//   2. Giọng đọc của máy (speechSynthesis).
//   3. Giọng đọc trực tuyến: khi hai nguồn trên không có.
//
// Lưu ý iPhone (Safari):
// - Lần đọc đầu phải nằm ngay trong thao tác chạm: không được "await" trước speechSynthesis.speak().
// - Chỉ touchend / click được tính là thao tác (pointerdown, touchstart thì không).
// - Danh sách giọng thường rỗng lúc đầu và không báo "voiceschanged".
// - Gạt chế độ im lặng làm mất tiếng Web Audio / giọng đọc: khai báo audioSession kiểu "playback".

import { voiceKey, voiceText } from '../core/voice-key.js';
import VOICE_KEYS from '../core/voice-index.json';

/** Các tốc độ đọc cho người học chọn (0.5× – 2×). */
export const RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

const ua = globalThis.navigator?.userAgent || '';
const IOS = /iphone|ipad|ipod/i.test(ua) || (globalThis.navigator?.platform === 'MacIntel' && globalThis.navigator?.maxTouchPoints > 1);

let voices = [];
const refreshVoices = () => { try { const v = speechSynthesis.getVoices(); if (v.length) voices = v; } catch { /* bỏ qua */ } return voices; };

let voicesReady;
function loadVoices() {
  if (!ttsSupported()) return Promise.resolve([]);
  if (refreshVoices().length) return Promise.resolve(voices);
  voicesReady ||= new Promise((resolve) => {
    let n = 0;
    const done = () => { clearInterval(t); resolve(refreshVoices()); };
    const t = setInterval(() => { if (refreshVoices().length || ++n > 12) done(); }, 250);
    speechSynthesis.addEventListener?.('voiceschanged', () => { if (refreshVoices().length) done(); });
  });
  return voicesReady;
}

const zhVoices = () => refreshVoices().filter((v) => /^zh[-_](CN|Hans)/i.test(v.lang) || /^cmn/i.test(v.lang));
// Giọng "vui" của iOS (Eddy, Flo, Grandma…) đọc tiếng Trung kém: xếp sau cùng.
const NOVELTY = /Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley/i;
// Chất lượng giọng của máy: 2 = giọng thần kinh, đọc chuẩn thanh điệu (Edge "Natural/Online", Google,
// iOS bản Enhanced/Premium); 0 = giọng tổng hợp đời cũ, đọc sai thanh và ngắt chữ (Windows Huihui,
// Kangkang, Yaoyao, eSpeak); 1 = còn lại.
const GOOD = /Natural|Neural|Online|Google|Premium|Enhanced|Siri|高音质|优化/i;
const POOR = /Huihui|Kangkang|Yaoyao|eSpeak|Desktop|Microsoft/i;
export const voiceQuality = (v) => (!v ? -1 : NOVELTY.test(v.name) ? 0 : GOOD.test(v.name) ? 2 : POOR.test(v.name) ? 0 : 1);
function pickVoice() {
  const zh = zhVoices();
  const named = (v) => (/Xiaoxiao|Yunxi|Tingting|Ting-Ting|婷婷|Lilian/i.test(v.name) ? 1 : 0);
  const best = [...zh].sort((a, b) => voiceQuality(b) - voiceQuality(a) || named(b) - named(a))[0];
  return best || voices.find((v) => /^zh/i.test(v.lang)) || null;
}

/** Nguồn giọng người học chọn (cài đặt tts_source): auto | file | online | device. */
let source = 'auto';
export function setVoiceSource(v) { source = ['file', 'online', 'device'].includes(v) ? v : 'auto'; }

export async function chineseVoice() {
  await loadVoices();
  return pickVoice();
}

export function ttsSupported() {
  return 'speechSynthesis' in globalThis && 'SpeechSynthesisUtterance' in globalThis;
}

// Giọng nữ/nam: dùng giọng riêng nếu máy có (Edge/Windows: Xiaoxiao, Yunxi…; iOS: Tingting…),
// không có thì dùng cùng một giọng nhưng đổi cao độ để vẫn phân biệt được hai người nói.
const FEMALE = /Xiaoxiao|Xiaoyi|Xiaohan|Xiaomo|Xiaoxuan|Xiaorui|Huihui|Yaoyao|Tingting|Meijia|Sinji|Lili|female|女/i;
const MALE = /Yunxi|Yunyang|Yunjian|Yunfeng|Yunhao|Yunze|Kangkang|Liang|male|男/i;
function pickGender(gender) {
  const isFemale = (v) => FEMALE.test(v.name);
  const isMale = (v) => MALE.test(v.name) && !/female/i.test(v.name);
  return zhVoices().find(gender === 'male' ? isMale : isFemale) || null;
}
export async function genderVoice(gender) {
  await loadVoices();
  return pickGender(gender);
}

// ---------------------------------------------------------------- giọng đọc trực tuyến (dự phòng)
const ONLINE = [
  (t) => `https://dict.youdao.com/dictvoice?le=zh&audio=${encodeURIComponent(t)}`,
  (t) => `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=zh-CN&q=${encodeURIComponent(t)}`,
];
const onlineUrls = (text) => (navigator.onLine === false ? [] : ONLINE.map((f) => f(text)));

// File tiếng đóng sẵn trong app.
const VOICE = new Set(VOICE_KEYS.split(' '));
/** Địa chỉ file tiếng của một câu (null nếu không có). Có bản giọng nam thì dùng khi cần. */
export function voiceUrl(text, gender = null) {
  if (!voiceText(text)) return null;
  const male = gender === 'male' ? voiceKey(text, true) : null;
  const key = male && VOICE.has(male) ? male : voiceKey(text);
  return VOICE.has(key) ? `./voice/${key}.mp3` : null;
}
/** Nguồn vừa phát và lỗi gần nhất (cho nút thử tiếng trong Cài đặt). */
export const audioStatus = { source: '', error: '' };
const SILENT = 'data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSADAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';
let player = null; // một thẻ <audio> dùng chung, được mở khóa ở lần chạm đầu
function getPlayer() {
  if (!player && typeof Audio !== 'undefined') { player = new Audio(); player.preload = 'auto'; player.setAttribute('playsinline', ''); }
  return player;
}

/** Phát lần lượt các địa chỉ tới khi có tiếng. fallback: gọi khi không địa chỉ nào phát được. */
function playUrls(urls, rate, my, onEnd, fallback = null, k = 0) {
  const a = getPlayer();
  if (my !== token) return;
  if (!a || k >= urls.length) { if (fallback) fallback(); else onEnd?.(); return; }
  let moved = false;
  const next = () => { if (!moved) { moved = true; playUrls(urls, rate, my, onEnd, fallback, k + 1); } };
  a.onended = () => { if (my === token) onEnd?.(); };
  a.onplaying = () => { audioStatus.source = urls[k].startsWith('./') ? 'Tiếng có sẵn' : 'Giọng trực tuyến'; };
  a.onerror = () => { if (my !== token) return; audioStatus.error = `tải ${a.error?.code ?? ''}`; next(); };
  a.src = urls[k];
  a.playbackRate = Math.max(0.5, Math.min(2, rate));
  a.preservesPitch = true;
  a.play().catch((e) => {
    if (my !== token || e?.name === 'AbortError') return;
    audioStatus.error = e?.name || 'lỗi';
    next();
  });
}
/** Phát nối tiếp từng file (ghép từ theo từng chữ). Lỗi ở bất kỳ file nào thì gọi fallback. */
function playSeq(urls, rate, my, onEnd, fallback, k = 0) {
  if (my !== token) return;
  if (k >= urls.length) { onEnd?.(); return; }
  playUrls([urls[k]], rate * 1.15, my, () => playSeq(urls, rate, my, onEnd, fallback, k + 1), k === 0 ? fallback : () => onEnd?.());
}
function playOnline(text, rate, my, onEnd) {
  const file = voiceUrl(text);
  playUrls([...(file ? [file] : []), ...(navigator.onLine === false ? [] : ONLINE.map((f) => f(text)))], rate, my, onEnd);
}

// ---------------------------------------------------------------- đọc
let token = 0;
let keep = null; // giữ tham chiếu câu đang đọc: Chrome có thể dọn mất và không báo onend
let synthBroken = 0; // số lần giọng máy im lặng liên tiếp

/** Dừng mọi tiếng đang đọc. */
export function stopSpeak() {
  token++;
  try { if (ttsSupported()) speechSynthesis.cancel(); } catch { /* bỏ qua */ }
  if (player && !player.paused) player.pause();
}
export const isSpeaking = () => (ttsSupported() && (speechSynthesis.speaking || speechSynthesis.pending)) || !!(player && !player.paused && !player.ended && player.src !== SILENT);

/**
 * Đọc một câu tiếng Trung. speak(text, rate, { gender: 'female'|'male', onEnd, isCancelled }).
 * Gọi thẳng speechSynthesis.speak() trong cùng lượt chạy (không await) để iPhone không chặn.
 */
export function speak(text, rate = 1, { gender = null, onEnd = null, isCancelled = null } = {}) {
  if (!text) { onEnd?.(); return Promise.resolve(false); }
  audioStatus.error = '';
  const busy = ttsSupported() && (speechSynthesis.speaking || speechSynthesis.pending);
  stopSpeak();
  const my = token;
  let ended = false;
  const end = () => { if (!ended) { ended = true; onEnd?.(); } };
  const cancelled = () => my !== token || isCancelled?.();
  const file = voiceUrl(text, gender);
  const online = onlineUrls(text);
  const viaFile = () => playUrls([file], rate, my, end, () => synth());
  const viaOnline = (then) => playUrls(online, rate, my, end, then);
  // Chọn nguồn theo cài đặt. "Tự động": file thu sẵn trong app (giọng thần kinh Edge, có giọng nam) → giọng thần kinh
  // của máy → giọng trực tuyến → giọng máy. Giọng máy đời cũ (Windows Huihui/Kangkang…) đọc sai thanh nên dùng sau cùng.
  if (source === 'file' && file) { viaFile(); return Promise.resolve(true); }
  if (source === 'online' && online.length) { viaOnline(file ? viaFile : () => synth()); return Promise.resolve(true); }
  if (source === 'auto') {
    if (file) { viaFile(); return Promise.resolve(true); }
    const good = ttsSupported() && voiceQuality(pickVoice()) >= 2;
    if (!good && online.length) { viaOnline(() => synth()); return Promise.resolve(true); }
  }
  // iPhone chưa nạp được giọng tiếng Trung: Safari sẽ đọc bằng giọng mặc định của máy (nghe như tiếng Pháp/Anh).
  // Không có file sẵn thì ưu tiên giọng trực tuyến, rồi ghép file từng chữ, cuối cùng mới tới giọng máy.
  if (IOS && !file && !(refreshVoices().length && pickVoice())) {
    const chars = [...voiceText(text)].map((ch) => voiceUrl(ch));
    const byChar = chars.length > 1 && chars.length <= 6 && chars.every(Boolean) ? () => playSeq(chars, rate, my, end, () => synth()) : () => synth();
    if (online.length) { playUrls(online, rate, my, end, byChar); return Promise.resolve(true); }
    byChar();
    return Promise.resolve(true);
  }
  return synth();

  function synth() {
  if (!ttsSupported() || synthBroken >= 2) { playOnline(text, rate, my, end); return Promise.resolve(false); }

  const go = () => {
    if (cancelled()) { end(); return false; }
    let voice = gender ? pickGender(gender) : null;
    let exact = !!voice;
    if (!voice && gender) {
      // Không có giọng nam/nữ rõ ràng: nếu máy có ≥2 giọng tiếng Trung thì mỗi người một giọng.
      const zh = zhVoices().filter((v) => !NOVELTY.test(v.name));
      if (zh.length >= 2) { voice = gender === 'male' ? zh[1] : zh[0]; exact = false; }
    }
    voice ||= pickVoice();
    // Máy có danh sách giọng nhưng không có giọng tiếng Trung: đọc trực tuyến.
    if (!voice && voices.length && navigator.onLine !== false) { playOnline(text, rate, my, end); return false; }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'zh-CN';
    if (voice) { u.voice = voice; u.lang = voice.lang.replace('_', '-'); }
    u.rate = rate;
    if (gender && !exact) { u.pitch = gender === 'male' ? 0.5 : 1.45; if (gender === 'male') u.rate = rate * 0.95; }
    let started = false;
    u.onstart = () => { started = true; synthBroken = 0; audioStatus.source = 'Giọng của máy'; };
    u.onend = end;
    u.onerror = (e) => {
      if (my !== token || ['canceled', 'interrupted'].includes(e.error)) { end(); return; }
      if (!started) { clearTimeout(guard); playOnline(text, rate, my, end); } else end();
    };
    keep = u;
    try { speechSynthesis.resume(); } catch { /* bỏ qua */ }
    speechSynthesis.speak(u);
    // Giọng máy không chịu đọc (hay gặp trên iPhone): chuyển sang giọng trực tuyến.
    const guard = setTimeout(() => {
      if (started || my !== token || ended) return;
      if (navigator.onLine === false) return;
      synthBroken++;
      u.onend = u.onerror = null;
      try { speechSynthesis.cancel(); } catch { /* bỏ qua */ }
      playOnline(text, rate, my, end);
    }, IOS ? 1500 : 3000);
    return !!voice;
  };
  // Vừa cancel() khi đang đọc: chờ một nhịp (nhiều trình duyệt nuốt câu đọc ngay sau cancel).
  if (busy) return new Promise((r) => setTimeout(() => r(go()), 60));
  return Promise.resolve(go());
  }
}

// ---------------------------------------------------------------- mở khóa âm thanh
/** Kiểu âm thanh của trang (iOS ≥ 16.4): 'playback' phát cả khi gạt im lặng; 'play-and-record' khi dùng micro. */
export function setAudioMode(type) {
  try { if (navigator.audioSession) navigator.audioSession.type = type; } catch { /* bỏ qua */ }
}

let onUnlock = [];
/** Việc cần làm trong lần chạm đầu (vd. mở AudioContext). */
export const onAudioUnlock = (fn) => { onUnlock.push(fn); };

/** Gọi lúc mở app: tải sẵn danh sách giọng và mở khóa âm thanh ở lần chạm đầu tiên. */
export function primeSpeech() {
  if (ttsSupported()) loadVoices();
  const EVENTS = ['touchend', 'click', 'keydown'];
  const unlock = () => {
    EVENTS.forEach((e) => window.removeEventListener(e, unlock, true));
    setAudioMode('playback');
    for (const fn of onUnlock) { try { fn(); } catch { /* bỏ qua */ } }
    const a = getPlayer();
    if (a && !a.getAttribute('src')) { a.src = SILENT; a.play().catch(() => {}); }
    // iPhone không cần câu mồi: câu rỗng có thể làm kẹt hàng đợi giọng đọc.
    if (!IOS && ttsSupported() && !speechSynthesis.speaking) {
      try {
        const u = new SpeechSynthesisUtterance(' ');
        u.volume = 0;
        u.lang = 'zh-CN';
        speechSynthesis.speak(u);
      } catch { /* bỏ qua */ }
    }
  };
  EVENTS.forEach((e) => window.addEventListener(e, unlock, { capture: true, passive: true }));
  // Quay lại app: iPhone có thể treo hàng đợi giọng đọc.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !IOS || !ttsSupported()) return;
    try { speechSynthesis.cancel(); } catch { /* bỏ qua */ }
    synthBroken = 0;
  });
}
