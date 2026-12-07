// #/journal, #/journal/2026-12-07: nhật ký học tập – mỗi ngày một trang vở.
// Máy tự ghi: thời gian, bài đã học, kỹ năng đã luyện (đúng/sai), từ mới, từ cần lưu ý.
// Người học tự viết: làm được gì, điều mới, cần lưu ý, ghi chép. Lưu vào store `journal`, đồng bộ theo tài khoản.

import { h, mount } from '../../ui/dom.js';
import { icon } from '../../ui/icons.js';
import { daySummary, journalDays, NOTE_FIELDS, hasNotes } from '../../core/journal.js';
import { dayKey, startOfDay } from '../../core/stats.js';
import { sameRecord } from '../../core/syncmerge.js';

const WD = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
const parseDay = (key) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d).getTime(); };
const dateLabel = (key) => { const t = new Date(parseDay(key)); return `${WD[t.getDay()]}, ${t.getDate()}/${t.getMonth() + 1}/${t.getFullYear()}`; };
const shortLabel = (key) => { const t = new Date(parseDay(key)); return `${t.getDate()}/${t.getMonth() + 1}`; };
const hasAuto = (a) => !!a && (a.minutes > 0 || a.answers > 0 || a.newWords.length > 0 || a.lessons.length > 0);

export async function render(root, ctx, { params = {} } = {}) {
  const now = Date.now();
  const today = dayKey(now);
  const day = /^\d{4}-\d{2}-\d{2}$/.test(params.date || '') ? params.date : today;
  const [data, events, sessions, entries] = await Promise.all([
    ctx.loadAll(), ctx.repo.getAll('review_events'), ctx.repo.getAll('study_sessions'), ctx.repo.getAll('journal'),
  ]);
  const byDate = new Map(entries.map((e) => [e.date, e]));
  const progress = [...data.progressById.values()];
  const summaryOf = (key) => daySummary({ dayStart: parseDay(key), events, sessions, cardsById: data.cardsById, lessons: data.lessons, progress });

  // Phần tự ghi được chụp lại vào nhật ký (để còn trên tài khoản, xem được ở máy khác).
  const auto = summaryOf(day);
  let entry = byDate.get(day) || { date: day, edited: {} };
  const keepAuto = hasAuto(auto) ? auto : entry.auto;
  if (keepAuto && !sameRecord(keepAuto, entry.auto)) {
    entry = { ...entry, auto: keepAuto, updated_at: Date.now() };
    await ctx.repo.put('journal', entry);
  }
  const a = keepAuto || auto;

  const days = journalDays({ events, sessions, entries: [...byDate.values(), entry] });
  if (!days.includes(today)) days.unshift(today);
  const at = days.indexOf(day);
  const prev = days[at + 1], next = at > 0 ? days[at - 1] : null;

  // Ô tự viết: lưu sau khi ngừng gõ một chút.
  let timer = null;
  const save = async () => {
    clearTimeout(timer);
    timer = null;
    entry = { ...entry, updated_at: Date.now() };
    await ctx.repo.put('journal', entry);
  };
  const field = ([k, label]) => {
    const ta = h('textarea', { class: 'jr-text', rows: 2, 'aria-label': label }, entry[k] || '');
    const grow = () => { ta.style.height = 'auto'; ta.style.height = `${ta.scrollHeight + 2}px`; };
    ta.addEventListener('input', () => {
      entry = { ...entry, [k]: ta.value, edited: { ...entry.edited, [k]: Date.now() } };
      grow();
      clearTimeout(timer);
      timer = setTimeout(save, 600);
    });
    ta.addEventListener('blur', () => { if (timer) save(); });
    requestAnimationFrame(grow);
    return h('label', { class: ['jr-field', `jr-${k}`] }, h('span', { class: 'jr-label' }, label), ta);
  };

  const rate = a.answers ? Math.round((a.correct / a.answers) * 100) : null;
  // Ô số giống trang Thống kê.
  const chip = (ic, value, label) => h('div', { class: 'tile px-box' }, h('div', { class: 'tile-ic' }, icon(ic)), h('div', { class: 'value' }, value), h('div', { class: 'label' }, label));
  const words = (list, cls) => h('div', { class: ['jr-words', cls] }, list.map((w) => h('span', { class: 'han', lang: 'zh-CN' }, w)));

  const studied = hasAuto(a);
  const autoBlock = studied ? [
    h('div', { class: 'grid jr-stats' },
      chip('clock', `${a.minutes} phút`, 'thời gian'),
      chip('sparkle', String(a.newWords.length), 'từ mới'),
      chip('repeat', String(a.reviewed), 'thẻ đã ôn'),
      chip('target', rate == null ? '—' : `${rate}%`, `đúng ${a.correct}/${a.answers}`)),
    a.lessons.length ? h('section', { class: 'jr-sec' }, h('h3', {}, 'Bài đã học'),
      h('ul', { class: 'jr-list' }, a.lessons.map((l) => h('li', {},
        h('a', { href: `#/lesson/${encodeURIComponent(l.id)}` }, `Bài ${l.unit ?? ''}`, l.title ? ` · ${l.title}` : ''),
        l.status === 'done' ? h('span', { class: 'badge good' }, 'Hoàn thành') : l.test_best != null ? h('span', { class: 'badge' }, `Kiểm tra ${Math.round(l.test_best * 100)}%`) : null)))) : null,
    a.skills.length ? h('section', { class: 'jr-sec' }, h('h3', {}, 'Đã luyện'),
      h('ul', { class: 'jr-list' }, a.skills.map((s) => h('li', {}, h('span', { class: 'grow' }, s.label),
        h('span', { class: ['jr-score', s.correct / s.total >= 0.8 ? 'good' : s.correct / s.total < 0.5 ? 'bad' : ''] }, `${s.correct}/${s.total}`))))) : null,
    a.newWords.length ? h('section', { class: 'jr-sec' }, h('h3', {}, 'Từ mới'), words(a.newWords)) : null,
    a.weak.length ? h('section', { class: 'jr-sec' }, h('h3', {}, 'Từ hay sai'), words(a.weak, 'weak')) : null,
  ] : [h('p', { class: 'jr-empty' }, day === today ? 'Hôm nay chưa học.' : 'Ngày này không có buổi học.')];

  const nav = h('div', { class: 'jr-nav' },
    h('a', { class: ['btn', 'tinted', 'icon-only', prev ? '' : 'disabled'], href: prev ? `#/journal/${prev}` : null, 'aria-label': 'Ngày trước' }, icon('back')),
    h('div', { class: 'jr-date' }, h('strong', {}, day === today ? 'Hôm nay' : dateLabel(day)), day === today ? h('span', {}, dateLabel(day)) : null),
    h('a', { class: ['btn', 'tinted', 'icon-only', 'jr-next', next ? '' : 'disabled'], href: next ? `#/journal/${next}` : null, 'aria-label': 'Ngày sau' }, icon('chevron')));

  const recent = days.slice(0, 10).map((k) => {
    const e = k === day ? entry : byDate.get(k);
    const fresh = k === day ? a : summaryOf(k);
    const s = hasAuto(fresh) ? fresh : e?.auto;
    return h('a', { class: ['jr-day', k === day ? 'on' : ''], href: `#/journal/${k}` },
      h('span', { class: 'jr-d' }, shortLabel(k)),
      h('span', { class: 'grow' }, s && hasAuto(s) ? `${s.minutes}′ · ${s.newWords.length} từ mới · ${s.answers} câu` : 'Chưa học'),
      hasNotes(e) ? icon('pencil') : null);
  });

  mount(root,
    h('div', { class: 'large-title' }, h('div', {}, h('div', { class: 'sub' }, 'Nhật ký học tập'), h('h1', {}, 'Nhật ký'))),
    h('div', { class: 'jr' },
      h('article', { class: 'jr-page glass' }, nav, ...autoBlock,
        h('div', { class: 'jr-notes' }, NOTE_FIELDS.map(field))),
      h('section', { class: 'jr-days glass' }, h('h2', {}, 'Các ngày đã học'), recent)));

  return () => { if (timer) save(); };
}

/** Thẻ nhỏ trên trang Hôm nay: dẫn vào nhật ký hôm nay. */
export function journalLink(todayEvents = [], minutes = 0) {
  const n = todayEvents.filter((e) => e.activity !== 'new').length;
  const fresh = new Set(todayEvents.filter((e) => e.activity === 'new').map((e) => e.card_id)).size;
  return h('a', { class: 'jr-link glass', href: `#/journal/${dayKey(startOfDay(Date.now()))}` },
    h('span', { class: 'sk-ic' }, icon('notebook')),
    h('span', { class: 'grow' }, h('strong', {}, 'Nhật ký hôm nay'),
      h('span', { class: 'sk-desc' }, n || fresh || minutes >= 1 ? `${Math.round(minutes)} phút · ${fresh} từ mới · ${n} câu` : 'Chưa học')),
    icon('chevron'));
}
