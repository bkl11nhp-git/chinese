// Màn hình Hôm nay (mục 9.1): vòng mục tiêu phút học, lộ trình gợi ý trong ngày (bài + kỹ năng), bài đang học, tuần này.
// Không có thông báo trách móc khi bỏ ngày.

import { journalLink } from '../journal/journal.js';
import { bookLink } from '../pictures/storybook.js';
import { createPostcard } from './postcard.js';
import '../../styles/postcard.css';
import { h, mount } from '../../ui/dom.js';
import { icon, badgeIcon } from '../../ui/icons.js';
import { newLearnedToday, timeTotals, streak, formatDuration, startOfDay } from '../../core/stats.js';
import { newCardQueue } from '../../core/lessons.js';
import { TRACKS, MINUTES, rebuildRoadmap, lessonSteps, rankSkills, stepDone, swapSkill } from '../../core/roadmap.js';
import { translateSentences } from '../../core/translate-set.js';
import { pictureCount } from '../../core/pictures.js';
import { loadPictures } from '../pictures/pictures.js';
import { recentInfo } from '../practice/practice.js';
import { dayKey, addDays } from '../../core/stats.js';

const WEEKDAYS = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];

export async function render(root, ctx) {
  const data = await ctx.loadAll();
  const s = ctx.settings;
  const now = Date.now();
  if (!data.cards.length) return renderEmpty(root);

  const [events, sessions] = await Promise.all([
    ctx.repo.byIndex('review_events', 'created_at', IDBKeyRange.lowerBound(startOfDay(now))),
    ctx.repo.getAll('study_sessions'),
  ]);
  const due = data.states.filter((st) => st.due_at <= now).length;
  // Số từ vừa học chưa hỏi đáp xong (giảm dần khi làm; về 0 thì ẩn nút).
  const recent = await recentInfo(ctx, data, now);
  const recentN = recent.cards.length >= 4 ? recent.pending.length : 0;
  const learnedToday = newLearnedToday(events, now);
  const quota = Math.max(0, s.new_per_day - learnedToday);
  const available = newCardQueue(data.lessons, data.cardsById, data.statesById, data.active?.id).length;
  const suggestedNew = Math.min(quota, available);
  const totals = timeTotals(sessions, now);
  const st = streak(sessions, now);
  const active = data.active;
  const activeSt = active ? data.statusById.get(active.id) : null;
  const d = new Date(now);
  const nothingToDo = due === 0 && suggestedNew === 0;
  const doneLessons = data.lessons.filter((l) => data.statusById.get(l.id).status === 'done').length;

  const ring = goalRing(totals.today / 60000, s.session_minutes);

  const roadmap = await roadmapCard(ctx, data, { due, now, dayEvents: events });
  const postcard = createPostcard();

  mount(root,
    h('div', { class: 'large-title' },
      h('div', {}, h('div', { class: 'sub' }, `${WEEKDAYS[d.getDay()]}, ${d.getDate()}/${d.getMonth() + 1}`), h('h1', {}, 'Hôm nay')),
      h('div', { class: 'chips-row' },
        h('span', { class: 'stat-chip flame', title: 'Chuỗi ngày học', 'aria-label': `Chuỗi ${st} ngày` }, icon('flame'), String(st)),
      )),

    h('div', { class: 'td-grid' },
      h('div', { class: 'td-side' },
        h('div', { class: 'hero px-box today-hero' },
          h('img', { class: 'deco deco-branch', src: './art/deco/branch.webp', alt: '', 'aria-hidden': 'true' }),
          h('div', { class: 'row nowrap', style: { alignItems: 'center', gap: '16px' } },
            h('div', { style: { flex: 1 } },
              h('div', { class: 'q-type' }, 'Mục tiêu hôm nay'),
              h('h2', { style: { margin: '4px 0' } }, nothingToDo ? 'Xong phần thẻ' : `${due} thẻ ôn · ${suggestedNew} từ mới`),
              totals.today >= s.session_minutes * 60000 ? h('p', { class: 'small goal-hit', style: { margin: 0 } }, 'Đạt mục tiêu') : null),
            ring),
          h('div', { class: 'stack hero-actions' },
            h('a', { class: 'btn tinted big block', href: '#/session' }, icon('cards'), nothingToDo ? 'Học thêm thẻ' : 'Học thẻ'),
            recentN > 0 ? h('a', { class: 'btn tinted big block', href: '#/practice/qa?scope=recent' }, icon('chat'), `Hỏi đáp từ vừa học (${recentN})`) : null)),

        postcard.panel,
        active ? h('a', { class: 'lesson-card td-lesson', href: `#/lesson/${encodeURIComponent(active.id)}` },
          h('span', { class: 'thumb' }, h('img', { src: `./lessons/${encodeURIComponent(active.id)}.webp`, alt: '', onerror: (e) => e.target.remove() })),
          h('span', { class: 'info' },
            h('span', { class: 'num' }, `BÀI ${active.unit ?? ''} · ${activeSt.learned}/${activeSt.total} TỪ`),
            h('span', { class: 'han t' }, active.title),
            h('span', { class: 'vi' }, active.title_vi || ''),
            h('span', { class: ['bar', 'thin', activeSt.status === 'done' ? 'good' : ''] }, h('span', { style: { width: `${activeSt.total ? (activeSt.learned / activeSt.total) * 100 : 0}%` } }))),
          icon('chevron')) : null,

        bookLink(active ? active.vocab_ids.map(id => data.cardsById.get(id)).filter(Boolean) : data.cards),
        h('section', { class: 'card px-box week-card' },
          h('div', { class: 'row between nowrap' },
            h('div', {}, h('div', { class: 'q-type' }, 'Tuần này'), h('strong', { class: 'week-total' }, `${formatDuration(totals.week)} · ${doneLessons}/${data.lessons.length} bài xong`))),
          h('div', { class: 'week-strip' }, weekDays(sessions, now))),
        journalLink(events, totals.today / 60000)),
      roadmap));
  return postcard.dispose;
}

/** Lộ trình trong ngày: chọn kiểu học + thời lượng, danh sách bước tự đánh dấu khi làm xong. */
async function roadmapCard(ctx, data, { due, now, dayEvents }) {
  const s = ctx.settings;
  const day = dayKey(now);
  const dayStart = startOfDay(now);
  const threshold = s.pass_threshold;
  const pics = (await loadPictures())?.words;
  const recentEvents = await ctx.repo.byIndex('review_events', 'created_at', IDBKeyRange.lowerBound(now - 30 * 86_400_000));
  const readDone = new Map((await ctx.repo.getAll('reading_progress')).map((p) => [p.reading_id, !!p.finished]));
  const stateOf = (id) => (data.statusById.has(id) ? { st: data.statusById.get(id), p: data.progressById.get(id), readFinished: readDone.get(`lesson:${id}`), threshold } : null);
  // Bước còn lại của bài đang học và hai bài kế.
  const from = data.active ? data.lessons.indexOf(data.active) : 0;
  const steps = () => data.lessons.slice(from).filter((l) => data.statusById.get(l.id).status !== 'done').slice(0, 3).flatMap((l) => {
    const x = stateOf(l.id);
    return lessonSteps(l, x.st, x.p, { readFinished: x.readFinished, threshold, pictures: pictureCount(pics, l.vocab_ids.map((id) => data.cardsById.get(id))), sentences: translateSentences([l], data.exercisesByLesson).length });
  });
  // Kỹ năng đã luyện hôm nay xếp sau.
  const doneToday = (id) => (s.skill_stats?.[id]?.at || 0) >= dayStart;
  const order = rankSkills(recentEvents, now);
  const ranked = [...order.filter((id) => !doneToday(id)), ...order.filter(doneToday)];
  const nearest = MINUTES.reduce((a, b) => (Math.abs(b - s.session_minutes) < Math.abs(a - s.session_minutes) ? b : a));
  const isDone = (x) => stepDone(x, { due, dayEvents, skillStats: s.skill_stats || {}, dayStart, lessonState: stateOf });

  let plan = s.roadmap;
  // Đổi kiểu / đổi phút / thêm lượt: các bước đã xong hôm nay luôn được giữ.
  const make = async (track, minutes, more = false) => {
    const kept = plan?.day === day && Array.isArray(plan.steps) ? plan.steps.filter(isDone).map((x) => ({ ...x, done: true })) : [];
    const next = rebuildRoadmap(kept, { track, minutes, more, due, lessons: steps(), ranked, games: s.games_enabled !== false });
    plan = { v: 2, day, track, minutes, steps: next.map((x) => ({ ...x, since: x.since || Date.now() })) };
    await save();
  };
  const save = async () => { await ctx.repo.saveSettings({ roadmap: plan }); s.roadmap = plan; };
  if (!plan || plan.day !== day || plan.v !== 2 || !Array.isArray(plan.steps)) await make(plan?.track || 'mix', plan?.minutes || nearest);
  // Bước vừa xong: ghi lại để không bị mất dấu về sau.
  if (plan.steps.some((x) => !x.done && isDone(x))) { plan = { ...plan, steps: plan.steps.map((x) => (isDone(x) ? { ...x, done: true } : x)) }; await save(); }

  const el = h('section', { class: 'card px-box rm-card', 'aria-label': 'Lộ trình hôm nay' });
  const go = () => { try { sessionStorage.setItem('chinese-roadmap', '1'); } catch { /* bỏ qua */ } };
  function draw() {
    const marks = plan.steps.map(isDone);
    const cur = marks.indexOf(false);
    const left = plan.steps.reduce((n, x, i) => n + (marks[i] ? 0 : x.min), 0);
    const nDone = marks.filter(Boolean).length;
    const current = plan.steps[cur];
    el.replaceChildren(
      h('div', { class: 'row between nowrap' }, h('h2', { class: 'rm-title' }, 'Lộ trình gợi ý'), h('span', { class: 'rm-left' }, cur < 0 ? icon('checkCircle') : icon('clock'), cur < 0 ? 'Đã xong' : `còn ${left} phút`)),
      h('div', { class: 'rm-tracks', role: 'radiogroup', 'aria-label': 'Kiểu học' }, TRACKS.map((t) => h('button', {
        class: ['rm-track', plan.track === t.id ? 'on' : ''], type: 'button', role: 'radio', 'aria-checked': String(plan.track === t.id),
        onclick: async () => { await make(t.id, plan.minutes); draw(); },
      }, h('span', { class: 'rm-tic' }, icon(t.icon)), h('span', {}, t.label)))),
      h('div', { class: 'seg rm-mins', role: 'radiogroup', 'aria-label': 'Thời lượng' }, MINUTES.map((m) => h('button', {
        class: ['seg-btn', plan.minutes === m ? 'on' : ''], type: 'button', role: 'radio', 'aria-checked': String(plan.minutes === m),
        onclick: async () => { await make(plan.track, m); draw(); },
      }, `${m} phút`))),
      h('ol', { class: 'rm-steps' }, plan.steps.map((x, i) => h('li', { class: ['rm-step', marks[i] ? 'done' : i === cur ? 'now' : ''] },
        h('a', { class: 'rm-link', href: x.href, onclick: go },
          h('span', { class: 'rm-dot' }, icon(marks[i] ? 'check' : x.icon)),
          h('span', { class: 'rm-info' }, h('strong', {}, x.label), h('small', {}, x.sub)),
          h('span', { class: 'rm-min' }, `${x.min}′`)),
        x.kind === 'skill' && !marks[i] ? h('button', { class: 'rm-swap', type: 'button', 'aria-label': `Đổi ${x.label} sang kỹ năng khác`, title: 'Đổi kỹ năng', onclick: async () => { plan = { ...plan, steps: swapSkill(plan.steps, i, ranked) }; await save(); draw(); } }, icon('refresh')) : null))),
      current
        ? h('a', { class: 'btn primary big block', href: current.href, onclick: go }, icon('play'), `${nDone ? 'Tiếp tục' : 'Bắt đầu'}: ${current.label}`)
        : h('button', { class: 'btn primary big block', type: 'button', onclick: async () => { await make(plan.track, plan.minutes, true); draw(); } }, icon('plus'), 'Thêm một lượt'));
  }
  draw();
  return el;
}

async function renderEmpty(root) {
  mount(root,
    h('div', { class: 'large-title' }, h('h1', {}, 'Chào mừng!')),
    h('div', { class: 'hero px-box stack center' },
      badgeIcon('books'),
      h('p', {}, 'Chưa tải được nội dung học.'),
      h('p', { class: 'muted small' }, 'Hãy kết nối mạng rồi tải lại trang.'),
      h('button', { class: 'btn primary big block', type: 'button', onclick: () => location.reload() }, 'Tải lại')),
  );
}

/** 7 ngày của tuần hiện tại (T2 → CN): ngày đã học có lửa, hôm nay được viền. */
function weekDays(sessions, now) {
  const studied = new Set(sessions.filter((x) => (x.active_ms || 0) > 0).map((x) => dayKey(x.started_at)));
  const today = startOfDay(now);
  const dow = (new Date(today).getDay() + 6) % 7;
  const labels = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
  return labels.map((lb, i) => {
    const t = addDays(today, i - dow);
    const on = studied.has(dayKey(t));
    return h('span', { class: ['wd', on ? 'on' : '', t === today ? 'today' : '', t > today ? 'future' : ''], title: on ? 'Đã học' : '' },
      h('span', { class: 'wd-ic' }, on ? icon('flame') : String(new Date(t).getDate())), h('small', {}, lb));
  });
}

/** Vòng mục tiêu phút học: chữ số ở chính giữa (HTML), vượt mục tiêu thì thêm vòng thứ hai màu vàng + nhãn %. */
function goalRing(min, goal) {
  const m = Math.round(min);
  const frac = goal ? min / goal : 0;
  const S = 112, W = 12, r = (S - W) / 2, C = 2 * Math.PI * r;
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${S} ${S}`);
  svg.setAttribute('class', 'gr-svg');
  const arc = (cls, f, w = W, rr = r) => `<circle class="${cls}" cx="${S / 2}" cy="${S / 2}" r="${rr}" fill="none" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${2 * Math.PI * rr}" stroke-dashoffset="${2 * Math.PI * rr * (1 - Math.min(1, Math.max(0, f)))}" transform="rotate(-90 ${S / 2} ${S / 2})"${f <= 0.001 ? ' visibility="hidden"' : ''}/>`;
  svg.innerHTML = `<circle class="gr-track" cx="${S / 2}" cy="${S / 2}" r="${r}" fill="none" stroke-width="${W}"/>`
    + arc(frac >= 1 ? 'gr-done' : 'gr-val', Math.min(1, frac))
    + (frac > 1 ? arc('gr-over', frac - 1, 5, r - W + 1) : '');
  const over = frac >= 1;
  return h('div', { class: ['goal-ring', over ? 'over' : ''], role: 'img', 'aria-label': `Đã học ${m} trên ${goal} phút hôm nay` },
    svg,
    h('div', { class: 'gr-label' }, h('b', {}, String(m)), h('small', {}, `/ ${goal} phút`)),
    over ? h('span', { class: 'gr-badge' }, frac >= 1.05 ? `${Math.round(frac * 100)}%` : 'Đạt') : null);
}
