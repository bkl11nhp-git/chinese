// Luyện tập theo kỹ năng: tạo bộ câu hỏi từ từ vựng và câu trong bài khóa. Hàm thuần.

import { shuffle, distractors } from './exercises.js';
import { freewriteQ } from './recall.js';
import { buildComposeChars } from './decomp.js';
import { buildPictureSet } from './pictures.js';

export const SKILLS = [
  { id: 'picture', label: 'Học với hình ảnh', desc: 'Chọn chữ, viết, nói, đặt câu theo hình', icon: 'image', tone: 'green' },
  { id: 'qa', label: 'Hỏi đáp', desc: 'Nghe câu hỏi trong bài, chọn hoặc ghép câu trả lời', icon: 'chat', tone: 'pink' },
  { id: 'listen', label: 'Nghe', desc: 'Nghe phát âm, chọn chữ hoặc câu đúng', icon: 'headphones', tone: 'blue' },
  { id: 'speak', label: 'Nói', desc: 'Đọc to từ và câu, máy nghe và chấm', icon: 'mic', tone: 'red' },
  { id: 'reading', label: 'Đọc hiểu', desc: 'Đọc câu trong bài khóa, chọn nghĩa', icon: 'eye', tone: 'green' },
  { id: 'vocab', label: 'Từ vựng', desc: 'Chữ ↔ nghĩa, ghép cặp', icon: 'cards', tone: 'orange' },
  { id: 'tones', label: 'Pinyin và thanh điệu', desc: 'Chọn dấu thanh đúng, gõ cách đọc', icon: 'tone', tone: 'purple' },
  { id: 'sentence', label: 'Ghép câu', desc: 'Sắp xếp từ thành câu đúng ngữ pháp', icon: 'blocks', tone: 'teal' },
  { id: 'write', label: 'Viết chữ', desc: 'Tự viết từ nghĩa, pinyin hoặc âm nghe', icon: 'pencil', tone: 'orange' },
  { id: 'translate', label: 'Luyện dịch', desc: 'Dịch Việt – Trung: gõ pinyin hoặc viết tay', icon: 'grid', tone: 'red' },
  { id: 'compose', label: 'Viết câu', desc: 'Dịch câu và tự đặt câu với từ đã học', icon: 'lessons', tone: 'green' },
  { id: 'parts', label: 'Cấu tạo chữ', desc: 'Ghép bộ thủ, thành phần thành chữ', icon: 'radical', tone: 'purple' },
];

// ---------------------------------------------------------------- viết câu
const PUNCT_RX = /[\s，。？！、；：,.?!;:“”"'‘’（）()…—-]/g;
const normZh = (s) => String(s || '').normalize('NFC').replace(PUNCT_RX, '');

/** So sánh câu viết với đáp án theo từng chữ (bỏ dấu câu, khoảng trắng). Trả về { score, ok, diff:[{ch, kind:'ok'|'miss'|'extra'}] }. */
export function gradeSentence(response, answer, { pass = 0.8 } = {}) {
  const a = [...normZh(answer)];
  const b = [...normZh(response)];
  if (!a.length) return { score: 0, ok: false, diff: [] };
  const n = a.length, m = b.length;
  const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const diff = [];
  let i = 0, j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) { diff.push({ ch: a[i], kind: 'ok' }); i++; j++; }
    else if (j < m && (i >= n || dp[i][j + 1] >= dp[i + 1][j])) { diff.push({ ch: b[j], kind: 'extra' }); j++; }
    else { diff.push({ ch: a[i], kind: 'miss' }); i++; }
  }
  const lcs = dp[0][0];
  const score = (2 * lcs) / (n + m || 1);
  return { score, ok: score >= pass, diff };
}

// ---------------------------------------------------------------- viết chữ tay
/**
 * Chấm chữ vẽ tay so với chữ mẫu. user, ref: mảng 0/1 kích thước size×size (đã chuẩn hóa theo khung bao).
 * Dung sai `tol` điểm ảnh. Trả về điểm 0–1 (trung bình điều hòa của độ phủ chữ mẫu và độ chính xác nét vẽ).
 */
export function inkScore(user, ref, size, tol = 2) {
  const dil = (g) => {
    const o = new Uint8Array(size * size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      if (!g[y * size + x]) continue;
      for (let dy = -tol; dy <= tol; dy++) for (let dx = -tol; dx <= tol; dx++) {
        const yy = y + dy, xx = x + dx;
        if (yy >= 0 && yy < size && xx >= 0 && xx < size) o[yy * size + xx] = 1;
      }
    }
    return o;
  };
  const du = dil(user), dr = dil(ref);
  let r = 0, rn = 0, p = 0, pn = 0;
  for (let k = 0; k < size * size; k++) {
    if (ref[k]) { rn++; if (du[k]) r++; }
    if (user[k]) { pn++; if (dr[k]) p++; }
  }
  if (!rn || !pn) return 0;
  const R = r / rn, P = p / pn;
  return R + P ? (2 * R * P) / (R + P) : 0;
}

// ---------------------------------------------------------------- pinyin
const TONE_MARKS = ['\u0304', '\u0301', '\u030C', '\u0300']; // thanh 1–4
const TONE_RE = /[\u0304\u0301\u030C\u0300]/;

/** Bỏ dấu thanh, giữ ü. */
export function stripTones(s) {
  return String(s).normalize('NFD').replace(/[\u0304\u0301\u030C\u0300]/g, '').normalize('NFC');
}

/** Chuẩn hóa để so sánh câu trả lời gõ tay: bỏ dấu thanh, số thanh, khoảng trắng, dấu ', ü → v. */
export function normalizePinyin(s) {
  return stripTones(String(s).toLowerCase())
    .replace(/ü|u:/g, 'v')
    .replace(/[\d\s'’·\-.,!?。，？！]/g, '');
}

/** Các cách viết chấp nhận được của một mục pinyin: "shéi / shuí", "jiǎo (máo)", "méi (yǒu)". */
export function pinyinAnswers(pinyin) {
  const out = new Set();
  for (const part of String(pinyin).split('/')) {
    const p = part.trim();
    if (!p) continue;
    out.add(normalizePinyin(p.replace(/\(.*?\)|（.*?）/g, '')));
    out.add(normalizePinyin(p.replace(/[()（）]/g, '')));
  }
  out.delete('');
  return [...out];
}

export function gradePinyin(typed, pinyin) {
  const t = normalizePinyin(typed);
  return t !== '' && pinyinAnswers(pinyin).includes(t);
}

/**
 * Chấm pinyin cả câu theo từng âm tiết (bỏ qua dấu thanh, khoảng trắng, dấu câu).
 * syllables: pinyin từng chữ của đáp án. Gõ có dấu cách thì so từng từ theo vị trí; không có thì dò lần lượt.
 * → { ok, marks: [true|false theo từng âm tiết], passed }
 */
export function gradePinyinSentence(typed, syllables) {
  const want = syllables.map(normalizePinyin);
  const marks = new Array(want.length).fill(false);
  const tokens = String(typed || '').trim().split(/[\s,，.。?？!！]+/).map(normalizePinyin).filter(Boolean);
  if (tokens.length === want.length) tokens.forEach((t, i) => { marks[i] = t === want[i]; });
  else {
    // Gõ liền hoặc tách theo từ (wo xing zhang / woxingzhang): dò từ trái sang phải.
    let rest = normalizePinyin(typed);
    want.forEach((w, i) => {
      if (rest.startsWith(w)) { marks[i] = true; rest = rest.slice(w.length); }
      else {
        // Sai một âm: bỏ qua đúng số chữ của âm tiết đúng để các âm sau vẫn so được.
        const next = want[i + 1];
        const at = next ? rest.indexOf(next, 1) : -1;
        rest = at > 0 && at <= w.length + 2 ? rest.slice(at) : rest.slice(w.length);
      }
    });
  }
  const passed = marks.filter(Boolean).length;
  const whole = normalizePinyin(typed) === want.join('');
  return { ok: whole || passed === want.length, marks: whole ? marks.map(() => true) : marks, passed: whole ? want.length : passed };
}

/** Phương án nhiễu cho thanh điệu: đổi dấu thanh của một âm tiết (hoặc bỏ dấu → thanh nhẹ). */
export function toneVariants(pinyin, n = 3, rand = Math.random) {
  const chars = [...String(pinyin).normalize('NFD')];
  const marks = chars.map((c, i) => (TONE_RE.test(c) ? i : -1)).filter((i) => i >= 0);
  const variants = new Set();
  if (!marks.length) return [];
  const target = String(pinyin).normalize('NFC');
  for (let tries = 0; tries < 40 && variants.size < n; tries++) {
    const copy = [...chars];
    const changes = marks.length > 1 && rand() < 0.35 ? 2 : 1;
    for (const pos of shuffle(marks, rand).slice(0, changes)) {
      const options = TONE_MARKS.filter((m) => m !== copy[pos]);
      copy[pos] = options[Math.floor(rand() * options.length)];
    }
    const v = copy.join('').normalize('NFC');
    if (v !== target) variants.add(v);
  }
  return [...variants];
}

// ---------------------------------------------------------------- tạo câu hỏi
const usableCard = (c) => c && c.hanzi && c.meaning && c.pinyin && !/^\(/.test(c.meaning) && !/\//.test(c.pinyin);

function pickOthers(pool, exclude, key, n, rand) {
  return distractors(pool.filter((c) => c !== exclude), exclude, key, n, rand);
}

/**
 * @param {string} skill
 * @param {{cards:Array, pool:Array, lines:Array<{zh,vi,tokens?}>, rand?:Function, n?:number}} src
 *   cards: từ trong phạm vi luyện; pool: kho để lấy phương án nhiễu; lines: câu bài khóa trong phạm vi.
 */
export function buildSkillSet(skill, { cards = [], pool = cards, lines = [], pairs = [], rand = Math.random, n = 10, decomp = null, order = null, qaWordShare = 0.3, pics = null, scenes = [], allScenes = scenes, sentences = [], translateMode = 'hand', pinyinOf = null }) {
  // order(arr, kind): thứ tự ưu tiên chọn ('word' | 'line' | 'pair'); mặc định xáo ngẫu nhiên.
  const ord = order || ((a) => shuffle(a, rand));
  const words = cards.filter(usableCard);
  const poolWords = pool.filter(usableCard);
  const shortLines = lines.filter((l) => l.zh && l.vi && [...l.zh].length <= 24);
  const pickWords = (k) => ord(words, 'word').slice(0, k);
  const pickLines = (arr) => ord(arr, 'line');
  const out = [];
  const choose = (prompt, answer, others, extra = {}) => {
    if (others.length < 2) return;
    out.push({ type: 'choose', prompt, answer, options: shuffle([answer, ...others], rand), ...extra });
  };

  if (skill === 'picture') {
    out.push(...buildPictureSet({ cards, pool, lines: shortLines, scenes, allScenes, pics, rand, n, order }));
  } else if (skill === 'translate') {
    // Chế độ: 'hand' viết tay từng chữ, 'py' gõ pinyin cả câu, 'both' gõ pinyin hết lượt rồi viết tay lại đúng các câu đó.
    const mode = pinyinOf ? translateMode : 'hand';
    const picked = ord(sentences, 'line').slice(0, Math.min(n, mode === 'both' ? 5 : 8));
    const hand = (s) => ({ type: 'boxes', prompt: s.vi, answer: s.zh, speak: s.zh, grammar: s.grammar, explanation: '' });
    const py = (s) => {
      const pys = pinyinOf(s.zh);
      const chars = [...s.zh].map((ch, i) => ({ ch, py: pys[i] || '' })).filter((x) => x.py);
      return { type: 'pysent', prompt: s.vi, zh: s.zh, chars, answer: chars.map((x) => x.py).join(' '), speak: s.zh, grammar: s.grammar, explanation: s.zh };
    };
    out.push(...(mode === 'py' ? picked.map(py) : mode === 'both' ? [...picked.map(py), ...picked.map(hand)] : picked.map(hand)));
  } else if (skill === 'vocab') {
    for (const [i, c] of pickWords(n).entries()) {
      if (i % 2) choose(`Chữ nào nghĩa là “${c.meaning}”?`, c.hanzi, pickOthers(poolWords, c, 'hanzi', 3, rand), { card_ids: [c.id], explanation: `${c.hanzi} (${c.pinyin}): ${c.meaning}` });
      else choose(`“${c.hanzi}” nghĩa là gì?`, c.meaning, pickOthers(poolWords, c, 'meaning', 3, rand), { card_ids: [c.id], explanation: `${c.hanzi} (${c.pinyin})` });
    }
    const m = pickWords(5);
    if (m.length >= 3) out.splice(Math.min(out.length, 4), 0, { type: 'match', prompt: 'Nối chữ Hán với nghĩa', pairs: m.map((c) => ({ left: c.hanzi, right: c.meaning })), card_ids: m.map((c) => c.id) });
  } else if (skill === 'listen') {
    const ws = pickWords(Math.ceil(n * 0.6));
    for (const c of ws) {
      const others = pickOthers(poolWords, c, 'hanzi', 3, rand);
      if (others.length >= 2) out.push({ type: 'listen', speak: c.hanzi, prompt: 'Nghe và chọn chữ đúng', answer: c.hanzi, options: shuffle([c.hanzi, ...others], rand), card_ids: [c.id], explanation: `${c.hanzi} (${c.pinyin}): ${c.meaning}` });
    }
    const vis = pickLines(shortLines).slice(0, n - out.length);
    for (const l of vis) {
      const others = shuffle(shortLines.filter((x) => x.vi !== l.vi), rand).slice(0, 3).map((x) => x.vi);
      if (others.length >= 2) out.push({ type: 'listen', speak: l.zh, prompt: 'Nghe câu và chọn nghĩa', answer: l.vi, options: shuffle([l.vi, ...others], rand), explanation: l.zh });
    }
  } else if (skill === 'reading') {
    for (const l of pickLines(shortLines).slice(0, n)) {
      choose(`Câu “${l.zh}” nghĩa là gì?`, l.vi, shuffle(shortLines.filter((x) => x.vi !== l.vi), rand).slice(0, 3).map((x) => x.vi), { explanation: l.zh });
    }
  } else if (skill === 'tones') {
    // Gộp Thanh điệu + Gõ pinyin: nửa chọn dấu thanh đúng, nửa tự gõ cách đọc.
    const nType = Math.floor(n / 2);
    for (const c of pickWords(nType)) out.push({ type: 'pinyin', activity: 'practice-typing', prompt: `Gõ pinyin của “${c.hanzi}” (${c.meaning})`, hanzi: c.hanzi, answer: c.pinyin, card_ids: [c.id], explanation: 'Không cần gõ dấu thanh; có thể gõ số (ni3hao3) hoặc v thay ü.' });
    const typed = new Set(out.map((q) => q.hanzi));
    for (const c of pickWords(n * 2).filter((x) => !typed.has(x.hanzi))) {
      if (out.length >= n) break;
      const variants = toneVariants(c.pinyin, 3, rand);
      if (variants.length >= 2) out.push({ type: 'choose', prompt: `Chọn pinyin đúng của “${c.hanzi}” (${c.meaning})`, answer: c.pinyin, options: shuffle([c.pinyin, ...variants], rand), card_ids: [c.id], explanation: `${c.hanzi}: ${c.pinyin}` });
    }
  } else if (skill === 'typing') {
    for (const c of pickWords(n)) {
      out.push({ type: 'pinyin', prompt: `Gõ pinyin của “${c.hanzi}” (${c.meaning})`, hanzi: c.hanzi, answer: c.pinyin, card_ids: [c.id], explanation: 'Không cần gõ dấu thanh; có thể gõ số (ni3hao3) hoặc v thay ü.' });
    }
  } else if (skill === 'write') {
    for (const c of ord(words.filter((c) => [...c.hanzi].length <= 2 && /^[㐀-鿿]+$/.test(c.hanzi)), 'word').slice(0, Math.min(n, 8))) {
      const mode = ['meaning', 'pinyin', 'listen'][out.length % 3];
      out.push({ type: 'draw', mode, activity: `recall-${mode === 'meaning' ? 'write' : mode}`, prompt: mode === 'meaning' ? 'Viết chữ Hán có nghĩa:' : mode === 'pinyin' ? 'Viết chữ Hán có pinyin:' : 'Nghe rồi viết chữ', hanzi: c.hanzi, pinyin: c.pinyin, meaning: c.meaning, answer: c.hanzi, card_ids: [c.id], explanation: `${c.hanzi} (${c.pinyin}): ${c.meaning}` });
    }
  } else if (skill === 'compose') {
    for (const l of pickLines(shortLines.filter((l) => [...l.zh].length <= 16)).slice(0, Math.min(n, 8))) {
      out.push({ type: 'compose', prompt: l.vi, answer: l.zh });
    }
    // Xen 3 câu tự đặt với từ đã học
    for (const c of pickWords(3)) out.splice(Math.floor(rand() * (out.length + 1)), 0, freewriteQ(c, lines));
  } else if (skill === 'parts' && decomp) {
    out.push(...buildComposeChars(pickWords(n * 2), decomp, { rand, n }));
  } else if (skill === 'sentence') {
    const ok = pickLines(shortLines.filter((l) => {
      const w = (l.tokens || []).filter((t) => t.word).map((t) => t.text);
      return w.length >= 3 && w.length <= 8 && new Set(w).size === w.length && !/[，,、]/.test(l.zh.replace(/[。？！]$/, ''));
    })).slice(0, n);
    for (const l of ok) {
      const pieces = l.tokens.filter((t) => t.word).map((t) => t.text);
      out.push({ type: 'reorder', prompt: `Sắp xếp thành câu: “${l.vi}”`, options: pieces, answer: pieces, explanation: `${l.zh} — ${l.vi}`, speak: l.zh });
    }
  } else if (skill === 'qa') {
    out.push(...qaQuestions(pairs, { rand, n, order: (a) => ord(a, 'pair'), words: pickWords(n), pool: poolWords, allWords: words, wordShare: qaWordShare }));
  } else if (skill === 'speak') {
    const ws = pickWords(Math.ceil(n / 2));
    for (const c of ws) out.push({ type: 'speak', prompt: 'Đọc to từ này', target: c.hanzi, pinyin: c.pinyin, meaning: c.meaning, card_ids: [c.id] });
    for (const l of pickLines(shortLines.filter((x) => [...x.zh].length <= 12)).slice(0, n - out.length)) {
      out.push({ type: 'speak', prompt: 'Đọc to câu này', target: l.zh, meaning: l.vi });
    }
  }
  return (skill === 'translate' ? out : shuffle(out, rand)).slice(0, n + 1).map((q, i) => ({ id: `p-${skill}-${i}`, ...q }));
}

// ---------------------------------------------------------------- hỏi đáp
const Q_RX = /[？?]\s*$|吗[。！!]?$|呢[。！!]?$/;
/** Câu hỏi trong bài khóa? */
export const isQuestion = (zh) => Q_RX.test(String(zh || '').trim());

/**
 * Cặp hỏi – đáp từ các đoạn hội thoại: câu hỏi + câu ngay sau của người khác.
 * texts: [{ lines:[{speaker, zh, vi}] }]. Trả về [{ q:{zh,vi}, a:{zh,vi}, lesson }].
 */
export function qaPairs(texts, lessonId = null) {
  const out = [];
  for (const t of texts || []) {
    const ls = t.lines || [];
    for (let i = 0; i + 1 < ls.length; i++) {
      const q = ls[i], a = ls[i + 1];
      if (!q.zh || !a.zh || !q.vi || !a.vi || !isQuestion(q.zh) || isQuestion(a.zh)) continue;
      if (q.speaker && a.speaker && q.speaker === a.speaker) continue;
      if ([...a.zh].length > 30 || [...q.zh].length > 30) continue;
      out.push({ q: { zh: q.zh, vi: q.vi }, a: { zh: a.zh, vi: a.vi }, lesson: lessonId });
    }
  }
  return out;
}

/**
 * Câu hỏi hỏi – đáp. pairs: [{ q, a, tokens? }] (tokens: các từ của câu trả lời, để ghép câu).
 * Xen 3 dạng: đọc câu hỏi chọn câu trả lời, nghe câu hỏi chọn câu trả lời, ghép câu trả lời.
 */
export function qaQuestions(pairs, { rand = Math.random, n = 10, order = null, words: vocab = [], pool = vocab, allWords = vocab, wordShare = 0.3 } = {}) {
  const uniq = [];
  const seen = new Set();
  for (const p of pairs) { const k = `${p.q.zh}|${p.a.zh}`; if (!seen.has(k)) { seen.add(k); uniq.push(p); } }
  const answersOf = (p) => uniq.filter((x) => x.a.zh !== p.a.zh && x.q.zh !== p.q.zh).map((x) => x.a.zh);
  const out = [];
  // Hội thoại trong bài trước; chừa ít nhất 3 câu hỏi về từ (nếu có từ).
  const maxDialog = vocab.length ? n - Math.max(3, Math.round(n * wordShare)) : n;
  // Từ (trong phạm vi) có mặt trong cặp hỏi – đáp: trả lời đúng thì tính là đã hỏi đáp với từ đó.
  const idsIn = (p) => allWords.filter((w) => [...w.hanzi].length >= 2 && (p.q.zh + p.a.zh).includes(w.hanzi)).slice(0, 4).map((w) => w.id);
  for (const p of (order ? order(uniq) : shuffle(uniq, rand))) {
    if (out.length >= maxDialog) break;
    const others = [...new Set(shuffle(answersOf(p), rand))].slice(0, 3);
    const kind = out.length % 3;
    const words = (p.tokens || []).filter((t) => t.word).map((t) => t.text);
    const explanation = `${p.q.zh} ${p.q.vi} → ${p.a.zh} ${p.a.vi}`;
    const card_ids = idsIn(p);
    if (kind === 2 && words.length >= 3 && words.length <= 8 && new Set(words).size === words.length) {
      out.push({ type: 'reorder', activity: 'qa', prompt: `${p.q.zh} → Ghép câu trả lời: “${p.a.vi}”`, ask: `Ghép câu trả lời: “${p.a.vi}”`, options: words, answer: words, speak: p.q.zh, explanation, qa: p, card_ids });
    } else if (others.length >= 2) {
      const opts = shuffle([p.a.zh, ...others], rand);
      if (kind === 1) out.push({ type: 'listen', activity: 'qa', speak: p.q.zh, prompt: 'Nghe câu hỏi, chọn câu trả lời hợp', answer: p.a.zh, options: opts, explanation, qa: p, card_ids });
      else out.push({ type: 'choose', activity: 'qa', prompt: p.q.zh, ask: 'Chọn câu trả lời hợp', speak: p.q.zh, answer: p.a.zh, options: opts, explanation, qa: p, card_ids });
    }
  }
  // Hỏi đáp về từ: “X”是什么意思？ / “…”用汉语怎么说？
  for (const [k, c] of vocab.entries()) {
    if (out.length >= n) break;
    const explanation = `${c.hanzi} (${c.pinyin}): ${c.meaning}`;
    if (k % 2 === 0) {
      const others = pickOthers(pool, c, 'meaning', 3, rand);
      if (others.length < 2) continue;
      const q = { zh: `“${c.hanzi}”是什么意思？`, vi: `“${c.hanzi}” nghĩa là gì?` };
      out.push({ type: 'choose', activity: 'qa', prompt: q.zh, ask: 'Trả lời câu hỏi', speak: q.zh, answer: c.meaning, options: shuffle([c.meaning, ...others], rand), card_ids: [c.id], explanation, qa: { q, a: { zh: c.hanzi, vi: c.meaning } } });
    } else {
      const others = pickOthers(pool, c, 'hanzi', 3, rand);
      if (others.length < 2) continue;
      const q = { zh: `“${c.meaning}”用汉语怎么说？`, vi: `“${c.meaning}” tiếng Trung nói thế nào?` };
      out.push({ type: 'choose', activity: 'qa', prompt: `“${c.meaning}”用汉语怎么说？`, ask: 'Trả lời câu hỏi', speak: '用汉语怎么说？', answer: c.hanzi, options: shuffle([c.hanzi, ...others], rand), card_ids: [c.id], explanation, qa: { q, a: { zh: c.hanzi, vi: c.meaning } } });
    }
  }
  return out;
}

/** Chấm phần nói theo âm: so pinyin (có thanh) từng chữ theo thứ tự, trùng ≥ 70%. a, b: mảng pinyin từ charPinyin. */
export function gradeSpeechSound(a, b) {
  const x = a.filter(Boolean), y = b.filter(Boolean);
  if (!x.length || !y.length) return false;
  const dp = Array(y.length + 1).fill(0);
  for (const s of x) {
    let prev = 0;
    for (let j = 1; j <= y.length; j++) { const t = dp[j]; dp[j] = s === y[j - 1] ? prev + 1 : Math.max(dp[j], dp[j - 1]); prev = t; }
  }
  return dp[y.length] / y.length >= 0.7;
}

/** Chấm phần nói: so khớp chữ Hán sau khi bỏ dấu câu; chấp nhận nếu trùng ≥ 70% ký tự theo thứ tự. */
export function gradeSpeech(transcript, target) {
  const clean = (s) => [...String(s).replace(/[^\p{Script=Han}a-zA-Z0-9]/gu, '')];
  const a = clean(transcript);
  const b = clean(target);
  if (!b.length || !a.length) return false;
  // Độ dài dãy con chung dài nhất (LCS)
  const dp = Array(b.length + 1).fill(0);
  for (const ch of a) {
    let prev = 0;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = ch === b[j - 1] ? prev + 1 : Math.max(dp[j], dp[j - 1]);
      prev = tmp;
    }
  }
  return dp[b.length] / b.length >= 0.7;
}
