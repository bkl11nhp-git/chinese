// Nhật ký học tập: mỗi ngày một trang. Phần máy tự ghi (học gì, làm được gì, từ mới, từ cần lưu ý)
// + phần người học tự viết. Lưu ở store `journal` (khóa: ngày 'YYYY-MM-DD'), đồng bộ theo tài khoản. Hàm thuần.

import { dayKey, addDays, totalMs } from './stats.js';

/** Nhóm hoạt động → nhãn hiển thị. */
const GROUPS = [
  ['Học từ mới', ['new', 'check', 'check-vocab', 'check-hanzi']],
  ['Dùng từ vừa học', ['check-listen', 'check-fill', 'check-write', 'check-qa', 'check-pinyin', 'check-speak', 'check-sentence']],
  ['Ôn thẻ', ['review', 'relearn']],
  ['Từ vựng và thanh điệu', ['practice-vocab', 'practice-tones', 'practice-typing', 'practice']],
  ['Học với hình ảnh', ['practice-picture']],
  ['Luyện viết', ['recall-copy', 'recall-strokes', 'recall-write', 'recall-pinyin', 'recall-missing', 'recall-listen', 'recall-review', 'practice-write']],
  ['Cấu tạo chữ', ['recall-compose', 'practice-parts']],
  ['Nghe hiểu', ['practice-listen']],
  ['Nói', ['practice-speak']],
  ['Đọc hiểu và ghép câu', ['practice-reading', 'practice-sentence']],
  ['Hỏi đáp', ['qa']],
  ['Luyện dịch', ['practice-translate']],
  ['Đặt câu', ['recall-sentence', 'practice-compose']],
  ['Bài tập', ['exercise']],
  ['Kiểm tra', ['test']],
  ['Trò chơi', ['game']],
];
const groupOf = (act) => GROUPS.find(([, acts]) => acts.includes(act))?.[0] || null;

/** Một từ trong nhật ký: đủ để đọc lại mà không cần dữ liệu thẻ. */
const wordOf = (c) => ({ hanzi: c.hanzi, pinyin: c.pinyin || '', meaning: c.meaning || '' });

/**
 * Tổng hợp nội dung một ngày (từ nào, luyện gì, đúng sai ra sao).
 * @returns {{ date, minutes, answers, correct,
 *   newWords: Word[], skills: Array<{label, total, correct, words: Array<Word & {ok, wrong}>}>,
 *   weak: Word[], grammar: Array<{lesson, unit, title, note}>, lessons: Array<{id, unit, title, status, test_best}> }}
 */
export function daySummary({ dayStart, events = [], sessions = [], cardsById = new Map(), lessons = [], progress = [] }) {
  const end = addDays(dayStart, 1);
  const inDay = (t) => (t ?? 0) >= dayStart && (t ?? 0) < end;
  const evs = events.filter((e) => inDay(e.created_at)).sort((a, b) => a.created_at - b.created_at);
  const card = (id) => cardsById.get(id);
  const newWords = [];
  const seenNew = new Set();
  for (const e of evs) if (e.activity === 'new' && !seenNew.has(e.card_id) && card(e.card_id)) { seenNew.add(e.card_id); newWords.push(wordOf(card(e.card_id))); }
  const graded = evs.filter((e) => e.activity !== 'new' && e.quality != null);
  // Mỗi kỹ năng: các từ đã luyện, kết quả lần cuối và số lần sai.
  const skills = new Map();
  const byCard = new Map();
  for (const e of graded) {
    const ok = e.quality >= 3;
    const label = groupOf(e.activity);
    if (label) {
      const s = skills.get(label) || { label, total: 0, correct: 0, byId: new Map(), byZh: new Map() };
      s.total++;
      if (ok) s.correct++;
      const c = card(e.card_id);
      if (c) { const w = s.byId.get(e.card_id) || { ...wordOf(c), ok, wrong: 0 }; w.ok = ok; if (!ok) w.wrong++; s.byId.set(e.card_id, w); }
      else if (e.item?.zh) { const x = s.byZh.get(e.item.zh) || { zh: e.item.zh, vi: e.item.vi || '', ok, wrong: 0 }; x.ok = ok; if (!ok) x.wrong++; s.byZh.set(e.item.zh, x); }
      skills.set(label, s);
    }
    if (e.card_id) (byCard.get(e.card_id) || byCard.set(e.card_id, []).get(e.card_id)).push(ok);
  }
  // Cần lưu ý: sai từ 2 lần trở lên, hoặc lần cuối trong ngày vẫn sai.
  const weak = [...byCard].filter(([id, r]) => card(id) && (r.filter((x) => !x).length >= 2 || r.at(-1) === false))
    .sort((a, b) => b[1].filter((x) => !x).length - a[1].filter((x) => !x).length)
    .slice(0, 20).map(([id]) => wordOf(card(id)));
  const touched = progress.filter((p) => inDay(p.updated_at));
  const lessonList = touched.map((p) => {
    const l = lessons.find((x) => x.id === p.lesson_id);
    return { id: p.lesson_id, unit: l?.unit ?? null, title: l?.title_vi || l?.title || '', status: p.status || null, test_best: p.test_best ?? null };
  }).sort((a, b) => (a.unit ?? 0) - (b.unit ?? 0));
  // Ngữ pháp đánh dấu "đã hiểu" trong ngày.
  const grammar = [];
  for (const p of progress) {
    const l = lessons.find((x) => x.id === p.lesson_id);
    for (const [gid, t] of Object.entries(p.grammar_at || {})) {
      if (!inDay(t) || !(p.grammar_done || []).includes(gid)) continue;
      const g = l?.grammar_points?.find((x) => x.id === gid);
      if (g) grammar.push({ lesson: p.lesson_id, unit: l.unit ?? null, title: g.title, note: g.note || '' });
    }
  }
  return {
    date: dayKey(dayStart),
    minutes: Math.round(totalMs(sessions, dayStart, end) / 60000),
    answers: graded.length, correct: graded.filter((e) => e.quality >= 3).length,
    newWords,
    skills: [...skills.values()].sort((a, b) => b.total - a.total)
      .map(({ byId, byZh, ...s }) => ({ ...s, words: [...byId.values()].sort((a, b) => b.wrong - a.wrong), sentences: [...byZh.values()].slice(0, 30) })),
    weak, grammar,
    lessons: lessonList,
  };
}

/** Bản tự ghi cũ (chỉ có chữ Hán) → dạng mới. */
export function normalizeAuto(a) {
  if (!a) return a;
  const w = (x) => (typeof x === 'string' ? { hanzi: x, pinyin: '', meaning: '' } : x);
  return { grammar: [], lessons: [], ...a, newWords: (a.newWords || []).map(w), weak: (a.weak || []).map(w), skills: (a.skills || []).map((s) => ({ words: [], sentences: [], ...s })) };
}

/** Ngày có học (có sự kiện hoặc buổi học) hoặc có ghi chép, mới nhất trước. */
export function journalDays({ events = [], sessions = [], entries = [] }) {
  const days = new Set(entries.filter((e) => hasNotes(e) || e.auto).map((e) => e.date));
  for (const e of events) days.add(dayKey(e.created_at));
  for (const s of sessions) if ((s.active_ms || 0) > 0) days.add(dayKey(s.started_at));
  return [...days].sort().reverse();
}

export const NOTE_FIELDS = [
  ['done', 'Làm được'],
  ['learned', 'Điều mới'],
  ['careful', 'Cần lưu ý'],
  ['note', 'Ghi chép'],
];
export const hasNotes = (e) => !!e && NOTE_FIELDS.some(([k]) => (e[k] || '').trim());

/** Gộp hai bản của cùng một ngày: từng ô ghi chép lấy bản sửa sau; phần tự ghi lấy bản đầy đủ hơn. */
export function mergeJournal(local, remote) {
  if (!local) return remote;
  if (!remote) return local;
  const out = { ...remote, ...local };
  for (const [k] of NOTE_FIELDS) {
    const lt = local.edited?.[k] ?? 0, rt = remote.edited?.[k] ?? 0;
    out[k] = rt > lt ? remote[k] : local[k];
  }
  out.edited = { ...remote.edited, ...local.edited };
  for (const [k] of NOTE_FIELDS) out.edited[k] = Math.max(local.edited?.[k] ?? 0, remote.edited?.[k] ?? 0);
  const la = local.auto, ra = remote.auto;
  out.auto = !la ? ra : !ra ? la : (ra.answers + ra.minutes * 10 > la.answers + la.minutes * 10 ? ra : la);
  out.updated_at = Math.max(local.updated_at ?? 0, remote.updated_at ?? 0);
  return out;
}
