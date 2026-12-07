// Nhật ký học tập: mỗi ngày một trang. Phần máy tự ghi (học gì, làm được gì, từ mới, từ cần lưu ý)
// + phần người học tự viết. Lưu ở store `journal` (khóa: ngày 'YYYY-MM-DD'), đồng bộ theo tài khoản. Hàm thuần.

import { dayKey, addDays, totalMs } from './stats.js';

/** Nhóm hoạt động → nhãn hiển thị. */
const GROUPS = [
  ['Học từ mới', ['new']],
  ['Ôn thẻ', ['review', 'relearn']],
  ['Từ vựng & thanh điệu', ['practice-vocab', 'practice-tones', 'practice-typing', 'practice']],
  ['Học với hình ảnh', ['practice-picture']],
  ['Luyện viết', ['recall-copy', 'recall-strokes', 'recall-write', 'recall-pinyin', 'recall-missing', 'recall-listen', 'recall-review', 'practice-write']],
  ['Cấu tạo chữ', ['recall-compose', 'practice-parts']],
  ['Nghe hiểu', ['practice-listen']],
  ['Nói', ['practice-speak']],
  ['Đọc hiểu & ghép câu', ['practice-reading', 'practice-sentence']],
  ['Hỏi đáp', ['qa']],
  ['Luyện dịch', ['practice-translate']],
  ['Đặt câu', ['recall-sentence', 'practice-compose']],
  ['Bài tập', ['exercise']],
  ['Kiểm tra', ['test']],
  ['Trò chơi', ['game']],
];
const groupOf = (act) => GROUPS.find(([, acts]) => acts.includes(act))?.[0] || null;

/**
 * Tổng hợp một ngày.
 * @returns {{ date, minutes, newWords: string[], reviewed: number, answers: number, correct: number,
 *   skills: Array<{label, total, correct}>, weak: string[], lessons: Array<{id, unit, title, status, test_best}> }}
 */
export function daySummary({ dayStart, events = [], sessions = [], cardsById = new Map(), lessons = [], progress = [] }) {
  const end = addDays(dayStart, 1);
  const evs = events.filter((e) => e.created_at >= dayStart && e.created_at < end).sort((a, b) => a.created_at - b.created_at);
  const hz = (id) => cardsById.get(id)?.hanzi;
  const uniq = (arr) => [...new Set(arr.filter(Boolean))];
  const newWords = uniq(evs.filter((e) => e.activity === 'new').map((e) => hz(e.card_id)));
  const reviewed = new Set(evs.filter((e) => e.activity === 'review' || e.activity === 'relearn').map((e) => e.card_id)).size;
  const graded = evs.filter((e) => e.activity !== 'new' && e.quality != null);
  const skills = new Map();
  for (const e of graded) {
    const label = groupOf(e.activity);
    if (!label) continue;
    const s = skills.get(label) || { label, total: 0, correct: 0 };
    s.total++;
    if (e.quality >= 3) s.correct++;
    skills.set(label, s);
  }
  // Cần lưu ý: sai từ 2 lần trở lên, hoặc lần cuối trong ngày vẫn sai.
  const byCard = new Map();
  for (const e of graded) if (e.card_id) (byCard.get(e.card_id) || byCard.set(e.card_id, []).get(e.card_id)).push(e.quality >= 3);
  const weak = [...byCard].filter(([, r]) => r.filter((x) => !x).length >= 2 || r.at(-1) === false)
    .sort((a, b) => b[1].filter((x) => !x).length - a[1].filter((x) => !x).length)
    .map(([id]) => hz(id)).filter(Boolean);
  const touched = progress.filter((p) => (p.updated_at ?? 0) >= dayStart && (p.updated_at ?? 0) < end);
  const lessonList = touched.map((p) => {
    const l = lessons.find((x) => x.id === p.lesson_id);
    return { id: p.lesson_id, unit: l?.unit ?? null, title: l?.title_vi || l?.title || '', status: p.status || null, test_best: p.test_best ?? null };
  }).sort((a, b) => (a.unit ?? 0) - (b.unit ?? 0));
  return {
    date: dayKey(dayStart),
    minutes: Math.round(totalMs(sessions, dayStart, end) / 60000),
    newWords, reviewed,
    answers: graded.length, correct: graded.filter((e) => e.quality >= 3).length,
    skills: [...skills.values()].sort((a, b) => b.total - a.total),
    weak: uniq(weak).slice(0, 20),
    lessons: lessonList,
  };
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
