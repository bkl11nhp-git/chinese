// Nút tra cứu nổi: bấm → bảng tra từ (giống bảng tra từ ở bài khóa / bài đọc).
// Gõ chữ Hán, pinyin (có/không dấu) hoặc nghĩa tiếng Việt; chạm một kết quả để xem chi tiết.

import { h, toast } from './dom.js';
import { icon } from './icons.js';
import { speak } from './speech.js';
import { cue } from './feedback.js';
import { draggable } from './zh-keyboard.js';
import { buildDictionary, isHanChar } from '../core/segment.js';
import { cardStatus } from '../core/srs.js';
import { normPinyin, normQuery } from '../core/ime.js';
import { translateZhVi } from '../core/translate.js';
import { describeChar } from '../core/decomp.js';
import { loadDecomp } from './char-anatomy.js';

const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').trim();
const clean = (s) => String(s || '').replace(/（.*?）|\(.*?\)/g, '').trim();

/** Tìm thẻ theo chữ Hán / pinyin / nghĩa. Hàm thuần (xuất ra để kiểm thử). */
export function searchCards(cards, query, limit = 30) {
  const q = String(query || '').trim();
  if (!q) return [];
  const han = [...q].some(isHanChar);
  const qp = normQuery(q).replace(/\d/g, '');
  const qv = fold(q);
  const scored = [];
  for (const c of cards) {
    const hz = clean(c.hanzi);
    let s = -1;
    if (han) {
      if (hz === q) s = 100; else if (hz.startsWith(q)) s = 60; else if (hz.includes(q)) s = 40;
    } else {
      const py = normPinyin(c.pinyin).plain;
      const mean = fold(c.meaning);
      if (py === qp) s = 90;
      else if (qp.length >= 2 && py.startsWith(qp)) s = 50;
      if (mean && (mean === qv || mean.split(/[,;/]\s*/).includes(qv))) s = Math.max(s, 80);
      else if (qv.length >= 2 && mean.includes(qv)) s = Math.max(s, 30);
    }
    if (s >= 0) scored.push({ c, s: s - [...hz].length * 0.1 + (c.lesson_id ? 1 : 0) });
  }
  scored.sort((a, b) => b.s - a.s);
  const out = [];
  const seen = new Set();
  for (const { c } of scored) { const k = `${clean(c.hanzi)}|${c.meaning}`; if (seen.has(k)) continue; seen.add(k); out.push(c); if (out.length >= limit) break; }
  return out;
}

export function initLookup(ctx) {
  const fab = h('button', { class: 'lk-fab hidden', type: 'button', 'aria-label': 'Tra cứu', title: 'Tra cứu' }, icon('dict'));
  const scrim = h('div', { class: 'scrim hidden lk-scrim', onclick: () => close() });
  const input = h('input', { type: 'search', class: 'lk-input', placeholder: 'Chữ Hán, pinyin hoặc nghĩa', 'aria-label': 'Tra từ', autocomplete: 'off', autocapitalize: 'off', spellcheck: false, enterkeyhint: 'search' });
  const list = h('div', { class: 'lk-list' });
  const detail = h('div', { class: 'lk-detail hidden' });
  const searchView = h('div', { class: 'lk-search' },
    h('div', { class: 'lk-bar' }, h('span', { class: 'lk-ico' }, icon('search')), input,
      h('button', { class: 'btn ghost icon-only', type: 'button', 'aria-label': 'Đóng', onclick: () => close() }, icon('close'))),
    list);
  const sheet = h('div', { class: 'sheet word-sheet lk-sheet', role: 'dialog', 'aria-label': 'Tra từ' }, h('div', { class: 'inner' }, searchView, detail));
  document.body.append(fab, scrim, sheet);
  const moved = draggable(fab, fab, 'lk-fab-pos');

  let cache = null;
  async function data() {
    if (cache) return cache;
    const all = await ctx.loadAll();
    cache = { all, dict: buildDictionary(all.cards) };
    return cache;
  }
  window.addEventListener('hashchange', () => { cache = null; });

  const hiddenHere = () => !ctx.settings?.lookup_fab || /^#\/(test|game|welcome)\b/.test(location.hash) || document.body.classList.contains('duel-mode') || document.body.classList.contains('focus-mode');
  const refresh = () => fab.classList.toggle('hidden', hiddenHere() || sheet.classList.contains('open'));
  window.addEventListener('hashchange', () => { close(); refresh(); });
  new MutationObserver(refresh).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('change', (e) => { if (e.target?.id === 'set-lookup_fab') setTimeout(refresh, 50); });
  setTimeout(refresh, 0);

  fab.addEventListener('click', () => { if (!moved()) open(); });
  function open() {
    sheet.classList.add('open'); scrim.classList.remove('hidden'); refresh();
    showSearch();
    input.value = '';
    paint();
    setTimeout(() => input.focus(), 60);
  }
  function close() {
    if (!sheet.classList.contains('open')) return;
    sheet.classList.remove('open'); scrim.classList.add('hidden'); input.blur(); refresh();
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sheet.classList.contains('open')) close(); });
  const showSearch = () => { detail.classList.add('hidden'); searchView.classList.remove('hidden'); };

  async function paint() {
    const { all } = await data();
    const q = input.value.trim();
    const found = searchCards(all.cards, q);
    const rows = found.map((c) => h('button', { class: 'lk-row', type: 'button', onclick: () => showWord(clean(c.hanzi)) },
      h('span', { class: 'han', lang: 'zh-CN' }, clean(c.hanzi)),
      h('span', { class: 'lk-py' }, c.pinyin),
      h('span', { class: 'lk-mean' }, c.meaning)));
    // Chữ Hán chưa có trong từ vựng: vẫn tra được (dịch máy + giải thích từng chữ).
    if (q && [...q].every(isHanChar) && !found.some((c) => clean(c.hanzi) === q)) {
      rows.unshift(h('button', { class: 'lk-row', type: 'button', onclick: () => showWord(q) },
        h('span', { class: 'han', lang: 'zh-CN' }, q), h('span', { class: 'lk-py' }, ''), h('span', { class: 'lk-mean muted' }, 'Chưa có trong từ vựng')));
    }
    list.replaceChildren(...(rows.length ? rows : q ? [h('p', { class: 'muted center lk-empty' }, 'Không tìm thấy')] : []));
  }
  input.addEventListener('input', paint);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); list.querySelector('.lk-row')?.click(); } });

  async function showWord(word) {
    const { all, dict } = await data();
    const entries = dict.map.get(word) || [];
    const card = entries[0];
    let pinyinLib = null;
    try { pinyinLib = await import('../core/pinyin-text.js'); } catch { /* bỏ qua */ }
    const py = card?.pinyin || pinyinLib?.wordPinyin(word) || '';
    const status = card ? cardStatus(all.statesById.get(card.id)) : null;
    const marks = await ctx.repo.wordMarks();
    const mark = marks.get(word) || null;
    const rate = ctx.settings?.tts_rate || 1;
    const setMark = async (m) => {
      const next = mark === m ? null : m;
      await ctx.repo.markWord(word, next);
      cue(next === 'weak' ? 'tap' : 'good');
      toast(next === 'weak' ? 'Đã đánh dấu chưa nhớ' : next === 'known' ? 'Đã đánh dấu đã nhớ' : 'Đã bỏ đánh dấu');
      showWord(word);
    };
    const mtLine = h('div', { class: 'mt-line' }, h('span', { class: 'spinner sm' }), 'Đang dịch…');
    if (!entries.length) {
      translateZhVi(word).then((r) => {
        mtLine.replaceChildren(...(r ? [h('strong', { class: 'mt-text' }, r.text), h('span', { class: 'mt-src' }, r.source === 'cache' ? 'đã dịch' : r.source)] : [h('span', { class: 'muted small' }, 'Chưa dịch được (cần mạng)')]));
      });
    }
    const chars = [...word].filter(isHanChar);
    const sylls = py.split(/\s+/);
    detail.replaceChildren(
      h('div', { class: 'row between nowrap lk-head' },
        h('button', { class: 'btn ghost icon-only', type: 'button', 'aria-label': 'Quay lại', onclick: () => { showSearch(); input.focus(); } }, icon('back')),
        h('button', { class: 'btn ghost icon-only', type: 'button', 'aria-label': 'Đóng', onclick: () => close() }, icon('close'))),
      h('div', { class: 'row between nowrap' },
        h('div', {},
          h('div', { class: 'han', lang: 'zh-CN', style: { fontSize: '44px', lineHeight: 1.1 } }, word),
          h('div', { style: { color: 'var(--accent-ink)', fontWeight: 700, fontSize: '20px' } }, py || '—')),
        h('button', { class: 'btn tinted icon-only', type: 'button', 'aria-label': 'Nghe từ', onclick: () => speak(word, rate) }, icon('speaker'))),
      entries.length
        ? h('div', { style: { margin: '10px 0' } }, entries.map((c) => h('div', { style: { marginBottom: '4px' } },
            c.pos ? h('span', { class: 'badge', style: { marginRight: '6px' } }, c.pos) : null, h('strong', {}, c.meaning))))
        : h('div', { style: { margin: '10px 0' } }, mtLine),
      h('div', { class: 'chars' }, chars.map((ch, k) => {
        const single = dict.map.get(ch)?.[0];
        const cp = single?.pinyin || (chars.length === sylls.length ? sylls[k] : pinyinLib?.wordPinyin(ch) || '');
        const hvEl = h('b', { class: 'cr-hv' });
        const meanEl = h('span', {}, single?.meaning || '—');
        loadDecomp().then((d0) => {
          const d = describeChar(ch, d0, cp);
          if (d?.hv) hvEl.textContent = d.hv;
          if (!single?.meaning && d?.meaning) meanEl.textContent = d.meaning.split(',').slice(0, 2).join(',');
        });
        return h('div', { class: 'char-row' }, h('span', { class: 'han' }, ch), h('span', { class: 'muted' }, cp), h('span', {}, hvEl, meanEl));
      })),
      card?.example ? h('div', { class: 'example' }, h('div', { class: 'han', style: { fontSize: '20px' } }, card.example), card.example_meaning ? h('div', { class: 'small' }, card.example_meaning) : null) : null,
      status ? h('p', { class: 'muted small' }, `Trạng thái: ${status === 'mastered' ? 'đã thuộc' : status === 'learning' ? 'đang học' : 'chưa học'}`) : null,
      h('div', { class: 'mark-row', role: 'group', 'aria-label': 'Đánh dấu từ' },
        h('button', { class: ['mark-btn', 'weak', mark === 'weak' ? 'on' : ''], type: 'button', 'aria-pressed': String(mark === 'weak'), onclick: () => setMark('weak') }, icon('flag'), 'Chưa nhớ'),
        h('button', { class: ['mark-btn', 'known', mark === 'known' ? 'on' : ''], type: 'button', 'aria-pressed': String(mark === 'known'), onclick: () => setMark('known') }, icon('check'), 'Đã nhớ')),
      card?.lesson_id ? h('a', { class: 'btn block', style: { marginTop: '10px' }, href: `#/lesson/${encodeURIComponent(card.lesson_id)}` }, icon('lessons'), `Xem bài ${card.lesson_id.replace('L', '')}`) : null);
    searchView.classList.add('hidden');
    detail.classList.remove('hidden');
    sheet.scrollTop = 0;
  }
}
