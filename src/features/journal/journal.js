// #/journal, #/journal/2026-12-07: nhật ký học tập – mỗi ngày một trang vở.
// Máy tự ghi: thời gian, bài đã học, kỹ năng đã luyện (đúng/sai), từ mới, từ cần lưu ý.
// Người học tự viết: làm được gì, điều mới, cần lưu ý, ghi chép. Lưu vào store `journal`, đồng bộ theo tài khoản.

import { h, mount } from '../../ui/dom.js';
import { icon } from '../../ui/icons.js';
import { daySummary, journalDays, NOTE_FIELDS, hasNotes, normalizeAuto } from '../../core/journal.js';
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
  const keepAuto = hasAuto(auto) ? auto : normalizeAuto(entry.auto);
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

  // Từ: chữ Hán + pinyin + nghĩa. ok=false: luyện sai (đỏ), wrong>1: số lần sai.
  const wordCard = (w, cls = '') => h('span', { class: ['jr-w', cls, w.ok === false ? 'no' : ''], title: w.meaning || '' },
    h('span', { class: 'han', lang: 'zh-CN' }, w.hanzi),
    w.pinyin ? h('small', { class: 'py' }, w.pinyin) : null,
    w.meaning ? h('small', {}, w.meaning) : null,
    w.wrong > 1 ? h('i', { class: 'jr-x' }, `sai ${w.wrong}`) : null);
  const sec = (title, ...kids) => h('section', { class: 'jr-sec' }, h('h3', {}, title), ...kids);

  const studied = hasAuto(a);
  const autoBlock = studied ? [
    a.lessons.length ? sec('Bài đã học',
      h('ul', { class: 'jr-list' }, a.lessons.map((l) => h('li', {},
        h('a', { href: `#/lesson/${encodeURIComponent(l.id)}` }, `Bài ${l.unit ?? ''}`, l.title ? ` · ${l.title}` : ''),
        l.status === 'done' ? h('span', { class: 'badge good' }, 'Hoàn thành') : l.test_best != null ? h('span', { class: 'badge' }, `Kiểm tra ${Math.round(l.test_best * 100)}%`) : null)))) : null,
    a.newWords.length ? sec('Từ mới', h('div', { class: 'jr-words' }, a.newWords.map((w) => wordCard(w, 'new')))) : null,
    a.grammar.length ? sec('Ngữ pháp đã hiểu',
      h('ul', { class: 'jr-list jr-gram' }, a.grammar.map((g) => h('li', {}, h('div', {}, h('strong', {}, g.title), g.note ? h('p', {}, g.note) : null))))) : null,
    a.skills.length ? sec('Đã luyện', ...a.skills.map((sk) => h('div', { class: 'jr-skill' },
      h('div', { class: 'jr-skill-h' }, h('strong', {}, sk.label),
        h('span', { class: ['jr-score', sk.correct / sk.total >= 0.8 ? 'good' : sk.correct / sk.total < 0.5 ? 'bad' : ''] }, `đúng ${sk.correct}/${sk.total}`)),
      sk.words.length ? h('div', { class: 'jr-words' }, sk.words.map((w) => wordCard(w))) : null,
      sk.sentences.length ? h('ul', { class: 'jr-sents' }, sk.sentences.map((x) => h('li', { class: x.ok ? '' : 'no' },
        h('span', { class: 'han', lang: 'zh-CN' }, x.zh), x.vi ? h('small', {}, x.vi) : null,
        x.wrong > 1 ? h('i', { class: 'jr-x' }, `sai ${x.wrong}`) : null))) : null))) : null,
    a.weak.length ? sec('Từ cần nhớ lại', h('div', { class: 'jr-words' }, a.weak.map((w) => wordCard({ ...w, ok: false })))) : null,
  ] : [h('p', { class: 'jr-empty' }, day === today ? 'Hôm nay chưa học.' : 'Ngày này không có buổi học.')];

  const nav = h('div', { class: 'jr-nav' },
    h('a', { class: ['btn', 'tinted', 'icon-only', prev ? '' : 'disabled'], href: prev ? `#/journal/${prev}` : null, 'aria-label': 'Ngày trước' }, icon('back')),
    h('div', { class: 'jr-date' }, h('strong', {}, day === today ? 'Hôm nay' : dateLabel(day)), h('span', {}, [day === today ? dateLabel(day) : null, studied && a.minutes ? `học ${a.minutes} phút` : null].filter(Boolean).join(' · '))),
    h('a', { class: ['btn', 'tinted', 'icon-only', 'jr-next', next ? '' : 'disabled'], href: next ? `#/journal/${next}` : null, 'aria-label': 'Ngày sau' }, icon('chevron')));

  const recent = days.slice(0, 10).map((k) => {
    const e = k === day ? entry : byDate.get(k);
    const fresh = k === day ? a : summaryOf(k);
    const s = hasAuto(fresh) ? fresh : normalizeAuto(e?.auto);
    return h('a', { class: ['jr-day', k === day ? 'on' : ''], href: `#/journal/${k}` },
      h('span', { class: 'jr-d' }, shortLabel(k)),
      h('span', { class: 'grow' }, s && hasAuto(s) ? [s.newWords.slice(0, 4).map((w) => w.hanzi).join(' '), s.skills.map((x) => x.label).slice(0, 2).join(', ')].filter(Boolean).join(' · ') || `${s.minutes} phút` : 'Chưa học'),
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
