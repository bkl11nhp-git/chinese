// Lộ trình gợi ý trong ngày: kết hợp các bước của bài đang học với luyện kỹ năng, theo thời lượng người học chọn. Hàm thuần.

import { SKILLS } from './practice.js';

export const TRACKS = [
  { id: 'mix', label: 'Kết hợp', icon: 'route' },
  { id: 'lesson', label: 'Theo bài', icon: 'lessons' },
  { id: 'weak', label: 'Kỹ năng yếu', icon: 'target' },
  { id: 'talk', label: 'Nghe – nói', icon: 'headphones' },
  { id: 'write', label: 'Đọc – viết', icon: 'pencil' },
];
export const MINUTES = [10, 20, 30, 45];

/** Phút ước tính cho một lượt luyện kỹ năng (≈ 10 câu). */
export const SKILL_MIN = { picture: 4, qa: 3, listen: 3, speak: 4, reading: 3, vocab: 3, tones: 3, typing: 3, sentence: 4, write: 6, translate: 8, compose: 7, parts: 3 };
const TRACK_SKILLS = {
  talk: ['picture', 'listen', 'speak', 'qa', 'tones', 'reading', 'vocab'],
  write: ['reading', 'write', 'translate', 'parts', 'sentence', 'compose', 'typing'],
};
/** Lượt ghi trong review_events tính cho từng kỹ năng. */
const ACTS = { qa: ['qa'], write: ['recall-write', 'recall-pinyin', 'recall-listen'], compose: ['practice-compose', 'recall-sentence'], parts: ['practice-parts', 'recall-compose'] };
export const skillActivities = (id) => ACTS[id] || [`practice-${id}`];

const DAY = 86_400_000;

/** Kỹ năng xếp từ cần luyện nhất: tỷ lệ đúng thấp (30 ngày), chưa luyện, lâu chưa luyện. */
export function rankSkills(events, now, ids = SKILLS.map((s) => s.id)) {
  const score = (id) => {
    const acts = skillActivities(id);
    let total = 0, ok = 0, last = 0;
    for (const e of events) {
      if (e.created_at < now - 30 * DAY || !acts.includes(e.activity)) continue;
      total++;
      if (e.quality >= 3) ok++;
      if (e.created_at > last) last = e.created_at;
    }
    return total ? ok / total - Math.min(7, (now - last) / DAY) * 0.03 : 0.55;
  };
  return ids.map((id, i) => ({ id, s: score(id), i })).sort((a, b) => a.s - b.s || a.i - b.i).map((x) => x.id);
}

/** Các bước chưa xong của một bài, theo thứ tự học. p: lesson_progress; st: lessonStatus. */
export function lessonSteps(lesson, st, p, { readFinished = false, threshold = 0.7, pictures = 0, sentences = 0 } = {}) {
  const id = encodeURIComponent(lesson.id);
  const steps = [];
  const add = (key, label, icon, min, href, extra = {}) => steps.push({ id: `${lesson.id}:${key}`, kind: 'lesson', key, lesson: lesson.id, label, sub: `Bài ${lesson.unit ?? ''}`, icon, min, href, ...extra });
  const skillHref = (k) => `#/practice/${k}?scope=${id}&from=today`;
  const words = st.total - st.learned;
  const lines = (lesson.texts || []).reduce((n, t) => n + (t.lines?.length || 0), 0);
  if (words > 0) add('words', `Học ${words} từ mới`, 'cards', Math.max(2, Math.round((words * WORD_SEC) / 60)), `#/session?lesson=${id}`, { words, learned: st.learned });
  if (pictures >= 4 && p?.picture_best == null) add('picture', 'Học với hình ảnh', 'image', SKILL_MIN.picture, skillHref('picture'));
  if (st.total > 0 && st.recall_best == null) add('recall', 'Luyện nhớ & viết', 'pencil', 8, `#/recall/${id}`);
  if (lines && !readFinished) add('read', 'Bài khóa', 'lessons', Math.max(3, Math.round(lines * 0.35)), `#/read/${encodeURIComponent(`lesson:${lesson.id}`)}`);
  if (st.total > 0 && p?.qa_best == null) add('qa', 'Hỏi đáp', 'chat', SKILL_MIN.qa, skillHref('qa'));
  if (sentences >= 2 && p?.translate_best == null) add('translate', 'Luyện dịch', 'grid', SKILL_MIN.translate, skillHref('translate'));
  if (st.total > 0 && st.best_score == null) add('exercise', 'Luyện tập', 'target', 4, `#/exercise/${id}`);
  if (st.total > 0 && (st.test_best == null || st.test_best < threshold)) add('test', 'Kiểm tra cuối bài', 'trophy', 5, `#/test/${id}`);
  return steps;
}

const skillStep = (id) => {
  const s = SKILLS.find((x) => x.id === id);
  return { id: `skill:${id}`, kind: 'skill', key: id, label: s.label, sub: s.desc, icon: s.icon, min: SKILL_MIN[id] || 4, href: `#/practice/${id}?scope=upto&from=today` };
};

const WORD_SEC = 20;

/** Ôn ngay các từ vừa học (trắc nghiệm từ vựng phạm vi “vừa học”). */
const recapStep = (words, min) => ({
  id: `${words.lesson}:recap:${words.goal ?? 'all'}`, kind: 'recap', key: 'vocab', lesson: words.lesson,
  label: 'Ôn phần vừa học', sub: words.sub, icon: 'repeat', min, href: '#/practice/vocab?scope=recent&from=today',
});

/** Cắt bước "Học từ mới" còn vừa số phút: học trước một phần từ. */
function fitWords(step, minutes) {
  const n = Math.max(3, Math.floor((minutes * 60) / WORD_SEC));
  if (n >= step.words) return step;
  return { ...step, label: `Học ${n} từ mới`, min: minutes, goal: step.learned + n, href: `${step.href}&n=${n}` };
}

/**
 * Tổng phút các bước luôn bằng `minutes` (khi còn đủ nội dung để lấp).
 * @param {object} o
 * @param {string} o.track      mã trong TRACKS
 * @param {number} o.minutes    số phút cần lập
 * @param {number} o.due        số thẻ đến hạn
 * @param {Array}  o.lessons    bước chưa xong của các bài, nối tiếp nhau (lessonSteps của bài đang học, bài kế…)
 * @param {Array<string>} o.ranked  kỹ năng xếp từ yếu nhất
 * @param {Array<string>} o.exclude  mã bước không lấy nữa (đã xong hôm nay)
 * @returns {Array} các bước { id, kind, key, label, sub, icon, min, href }
 */
export function buildRoadmap({ track = 'mix', minutes = 20, due = 0, lessons = [], ranked = [], games = true, exclude = [] }) {
  const out = [];
  let left = minutes;
  const skip = new Set(exclude);
  const taken = (id) => skip.has(id) || out.some((s) => s.id === id);
  const push = (s) => { out.push(s); left -= s.min; };
  if (due > 0 && left >= 2 && !skip.has('cards')) {
    // Ôn thẻ chiếm tối đa khoảng 1/3 thời lượng (10 giây một thẻ).
    const n = Math.min(due, 40, Math.max(6, Math.round((minutes * 60 * 0.35) / 10)));
    push({ id: 'cards', kind: 'cards', key: 'cards', label: `Ôn ${n} thẻ`, sub: 'Thẻ đến hạn', icon: 'repeat', min: Math.min(left, Math.max(1, Math.round(n / 6))), target: n, href: '#/session?mode=review' });
  }
  // Các bước của bài, đúng thứ tự, tới khi hết phần phút dành cho bài. must: luôn lấy ít nhất một bước.
  let partial = false; // đã cắt một phần từ mới: hôm nay không đi tiếp bài
  const takeLesson = (share, must = false) => {
    if (partial) return;
    let room = Math.min(left, Math.round(share));
    let first = must;
    for (let s of lessons) {
      if (left < 2) break;
      if (taken(s.id)) continue;
      if (s.min > room && s.key === 'words' && room >= 3) s = fitWords(s, room >= 6 ? room - 3 : room); // chừa chỗ ôn
      if (s.min > room) {
        if (!first) break;
        s = { ...s, min: Math.min(s.min, left) };
      }
      push(s);
      room -= s.min;
      first = false;
      // Học xong một phần từ mới → ôn ngay phần vừa học rồi mới đi tiếp.
      if (s.key === 'words' && left >= 2) {
        const r = recapStep(s, Math.min(3, left));
        if (!taken(r.id)) { push(r); room -= r.min; }
        // Mới học một phần của bài: dừng phần bài ở đây (các bước sau cần học đủ từ).
        if (s.goal != null) { partial = true; break; }
      }
    }
  };
  const takeSkills = (ids) => {
    for (const id of ids) {
      if (taken(`skill:${id}`) || out.some((s) => s.key === id)) continue;
      const s = skillStep(id);
      if (s.min <= left) push(s);
    }
  };
  const byRank = (ids) => [...ids].sort((a, b) => ranked.indexOf(a) - ranked.indexOf(b));
  if (track === 'lesson') takeLesson(left, true);
  else if (TRACK_SKILLS[track]) takeSkills(byRank(TRACK_SKILLS[track]));
  else if (track !== 'weak') takeLesson(Math.max(4, left * 0.55));
  takeSkills(ranked);
  if (games && left >= 2 && !taken('game')) push({ id: 'game', kind: 'game', key: 'game', label: 'Trò chơi', sub: 'Chơi với từ đã học', icon: 'game', min: 2, href: '#/games' });
  // Hết kỹ năng mà vẫn còn giờ: lấy thêm bước của bài.
  if (track !== 'weak' && left >= 3) takeLesson(left);
  // Vài phút lẻ chia đều cho các bước (mỗi bước tối đa thêm 3 phút).
  const grow = out.filter((s) => s.kind !== 'cards').length ? out.filter((s) => s.kind !== 'cards') : out;
  for (let k = 0; left > 0 && k < grow.length * 3; k++) { grow[k % grow.length].min++; left--; }
  return out;
}

/**
 * Lập lại lộ trình trong ngày (đổi kiểu, đổi phút, thêm lượt) mà giữ các bước đã xong.
 * Đổi phút: phần đã xong được trừ vào số phút mới. more: thêm trọn một lượt mới.
 */
export function rebuildRoadmap(doneSteps, { minutes, more = false, ...o }) {
  const spent = doneSteps.reduce((n, s) => n + s.min, 0);
  const budget = more ? minutes : minutes - spent;
  const exclude = doneSteps.filter((s) => s.key !== 'words' && (!more || s.kind === 'skill')).map((s) => s.id);
  let fresh = budget >= 1 ? buildRoadmap({ ...o, minutes: budget, exclude }) : [];
  // Thêm lượt khi đã luyện hết mọi thứ: cho luyện lại.
  if (more && !fresh.length) fresh = buildRoadmap({ ...o, minutes: budget });
  return [...doneSteps, ...fresh];
}

/** Đổi bước kỹ năng ở vị trí i sang kỹ năng kế tiếp chưa có trong lộ trình (giữ số phút để tổng không đổi). */
export function swapSkill(steps, i, ranked) {
  if (steps[i]?.kind !== 'skill') return steps;
  const used = new Set(steps.map((s) => s.key));
  const at = ranked.indexOf(steps[i].key);
  const next = [...ranked.slice(at + 1), ...ranked.slice(0, Math.max(0, at))].find((id) => !used.has(id));
  return next ? steps.map((s, k) => (k === i ? { ...skillStep(next), min: s.min, since: s.since } : s)) : steps;
}

/** Bước đã xong chưa. lessonState(lessonId) → { st, p, readFinished, threshold }. step.since: lúc lập lộ trình. */
export function stepDone(step, { due = 0, dayEvents = [], skillStats = {}, dayStart = 0, lessonState = () => null }) {
  if (step.done) return true; // đã xong thì giữ là xong
  const since = step.since || dayStart;
  if (step.kind === 'cards') return due === 0 || dayEvents.filter((e) => e.activity === 'review' && e.created_at >= since).length >= step.target;
  if (step.kind === 'skill' || step.kind === 'recap') return (skillStats[step.key]?.at || 0) >= since;
  if (step.kind === 'game') return dayEvents.some((e) => e.activity === 'game' && e.created_at >= since);
  const x = lessonState(step.lesson);
  if (!x) return true;
  const { st, p, readFinished, threshold = 0.7 } = x;
  switch (step.key) {
    case 'words': return st.learned >= Math.min(st.total, step.goal ?? st.total);
    case 'recall': return st.recall_best != null;
    case 'read': return !!readFinished;
    case 'exercise': return st.best_score != null;
    case 'test': return st.test_best != null && st.test_best >= threshold;
    default: return p?.[`${step.key}_best`] != null;
  }
}
