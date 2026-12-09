// Câu kiểm tra ngay sau khi học từ mới trong buổi học: đan xen kỹ năng (nghĩa, nghe, điền từ vào câu ví dụ,
// viết chữ, trả lời câu hỏi trong bài, gõ pinyin, đọc to, đặt câu với từ), không chỉ hỏi nghĩa. Hàm thuần.

import { shuffle, distractors } from './exercises.js';
import { freewriteQ } from './recall.js';

/** Thứ tự xoay vòng các dạng câu; dạng nào không làm được với từ đó thì lấy dạng kế tiếp. */
export const CHECK_KINDS = ['meaning', 'listen', 'fill', 'write', 'qa', 'pinyin', 'speak', 'hanzi'];

const clean = (s) => String(s || '').replace(/（.*?）|\(.*?\)/g, '').trim();
const HAN = /^[㐀-鿿]+$/;

/**
 * cards: các từ vừa học; pool: kho từ lấy phương án nhiễu; lines: câu {zh, vi} (bài khóa, ví dụ);
 * pairs: cặp hỏi – đáp [{ q:{zh,vi}, a:{zh,vi} }]; offset: vị trí bắt đầu trong vòng xoay (để các lần kiểm tra khác nhau).
 * sentence: thêm một câu "đặt câu với từ" cho từ cuối nhóm.
 */
export function checkQuestions(cards, { pool = cards, lines = [], pairs = [], offset = 0, rand = Math.random, sentence = false } = {}) {
  const out = [];
  const others = (c, key) => distractors(pool.filter((x) => x.id !== c.id && clean(x.hanzi) !== clean(c.hanzi)), c, key, 3, rand);
  const lineWith = (hz) => {
    const own = lines.filter((l) => l.zh && l.vi && l.zh.includes(hz) && l.zh !== hz && [...l.zh].length <= 26);
    return own.length ? own[Math.floor(rand() * own.length)] : null;
  };
  const build = (c, kind) => {
    const hz = clean(c.hanzi);
    const base = { card_ids: [c.id], explanation: `${hz} (${c.pinyin}): ${c.meaning}`, hanzi: hz, pinyin: c.pinyin, meaning: c.meaning };
    if (kind === 'meaning' || kind === 'hanzi') {
      const key = kind === 'meaning' ? 'meaning' : 'hanzi';
      const o = others(c, key);
      if (o.length < 2) return null;
      const answer = kind === 'meaning' ? c.meaning : hz;
      return { ...base, type: 'choose', activity: 'check-vocab', prompt: kind === 'meaning' ? `“${hz}” nghĩa là gì?` : `Chữ nào nghĩa là “${c.meaning}”?`, answer, options: shuffle([answer, ...o.map(clean)], rand) };
    }
    if (kind === 'listen') {
      const o = others(c, 'hanzi').map(clean);
      if (o.length < 2) return null;
      return { ...base, type: 'listen', activity: 'check-listen', speak: hz, prompt: 'Nghe và chọn chữ đúng', answer: hz, options: shuffle([hz, ...o], rand) };
    }
    if (kind === 'fill') {
      // Điền từ vào câu ví dụ / câu bài khóa có chứa từ.
      const l = lineWith(hz);
      const o = others(c, 'hanzi').map(clean).filter((x) => !l?.zh.includes(x));
      if (!l || o.length < 2) return null;
      return { ...base, type: 'choose', activity: 'check-fill', prompt: `Điền từ vào câu: ${l.zh.replace(hz, '＿＿')} (${l.vi})`, answer: hz, options: shuffle([hz, ...o.slice(0, 3)], rand), explanation: `${l.zh} — ${l.vi}`, speak: l.zh };
    }
    if (kind === 'write') {
      if ([...hz].length > 2 || !HAN.test(hz)) return null;
      return { ...base, type: 'draw', mode: 'meaning', activity: 'check-write', prompt: 'Viết chữ Hán có nghĩa:', answer: hz };
    }
    if (kind === 'qa') {
      // Trả lời câu hỏi trong bài có dùng từ này (nghe câu hỏi, chọn câu trả lời hợp).
      const ps = pairs.filter((p) => (p.q.zh + p.a.zh).includes(hz));
      if (!ps.length) return null;
      const p = ps[Math.floor(rand() * ps.length)];
      const wrong = shuffle(pairs.filter((x) => x.a.zh !== p.a.zh && x.q.zh !== p.q.zh).map((x) => x.a.zh), rand).filter((v, i, a) => a.indexOf(v) === i).slice(0, 3);
      if (wrong.length < 2) return null;
      return { ...base, type: 'listen', activity: 'check-qa', speak: p.q.zh, prompt: 'Nghe câu hỏi, chọn câu trả lời hợp', answer: p.a.zh, options: shuffle([p.a.zh, ...wrong], rand), qa: p, explanation: `${p.q.zh} — ${p.a.zh}` };
    }
    if (kind === 'pinyin') {
      if (/\//.test(c.pinyin)) return null;
      return { ...base, type: 'pinyin', activity: 'check-pinyin', prompt: `Gõ pinyin của “${hz}” (${c.meaning})`, answer: c.pinyin };
    }
    if (kind === 'speak') return { ...base, type: 'speak', activity: 'check-speak', prompt: 'Đọc to từ này', target: hz };
    return null;
  };
  cards.forEach((c, i) => {
    for (let k = 0; k < CHECK_KINDS.length; k++) {
      const q = build(c, CHECK_KINDS[(offset + i + k) % CHECK_KINDS.length]);
      if (q) { out.push(q); break; }
    }
  });
  if (sentence && cards.length) {
    const c = cards.at(-1);
    out.push({ ...freewriteQ({ ...c, hanzi: clean(c.hanzi) }, lines), activity: 'check-sentence' });
  }
  return out.map((q, i) => ({ id: `chk-${offset}-${i}`, ...q }));
}
