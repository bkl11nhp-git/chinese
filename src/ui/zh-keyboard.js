// Bộ gõ pinyin → chữ Hán ngay trong ô chữ (thanh chữ gợi ý nổi sát ô).
// Từ điển dựng từ từ vựng + chữ trong bài khóa/bài đọc (core/ime.js), chạy offline.

import { h } from './dom.js';
import { buildIme } from '../core/ime.js';

const PUNCT = ['，', '。', '？', '！', '、', '：', '“', '”'];
let imePromise = null;

async function loadIme(ctx) {
  if (imePromise) return imePromise;
  imePromise = (async () => {
    const data = await ctx.loadAll();
    const entries = data.cards.map((c) => ({ hanzi: c.hanzi, pinyin: c.pinyin, weight: c.lesson_id ? 3 : 1 }));
    // Chữ lẻ: mọi chữ trong từ vựng, bài khóa, bài đọc → pinyin theo pinyin-pro.
    const chars = new Map();
    const add = (t, w = 1) => { for (const ch of String(t || '')) if (/[㐀-鿿]/.test(ch)) chars.set(ch, (chars.get(ch) || 0) + w); };
    data.cards.forEach((c) => add(c.hanzi, 2));
    data.lessons.forEach((l) => (l.texts || []).forEach((t) => t.lines.forEach((ln) => add(ln.zh))));
    (await ctx.repo.getAll('readings')).forEach((r) => r.paragraphs?.forEach((p) => p.sentences.forEach((s) => add(s.hanzi))));
    try {
      const { wordPinyin } = await import('../core/pinyin-text.js');
      for (const [ch, n] of chars) entries.push({ hanzi: ch, pinyin: wordPinyin(ch), weight: Math.min(4, Math.log2(n + 1)) });
    } catch { /* thiếu pinyin-pro: chỉ dùng từ vựng */ }
    return buildIme(entries);
  })();
  return imePromise;
}

// Ô gõ pinyin (bài tập gõ pinyin) và ô gõ tiếng Việt (data-ime="off") không bật bộ gõ.
const editable = (el) => el && ((el.tagName === 'TEXTAREA') || (el.tagName === 'INPUT' && ['text', 'search', ''].includes(el.type))) && !el.readOnly && !el.disabled && !el.classList.contains('py-input') && el.dataset.ime !== 'off' && el.autocomplete !== 'username';

// Đoạn pinyin đang gõ ngay trước con trỏ: chữ Latin (cho phép số thanh và dấu nháy giữa âm tiết).
const RUN = /[a-zA-ZüÜvV][a-zA-ZüÜ1-5']*$/;

/**
 * Bộ gõ pinyin ngay trong ô: gõ "nihao" như bình thường, thanh chữ gợi ý hiện sát ô;
 * chạm một chữ → thay đoạn pinyin vừa gõ bằng chữ đó. Không chạm thì chữ Latin vẫn giữ nguyên.
 * Bật/tắt trong Cài đặt (ime_inline, mặc định bật).
 */
export function initZhKeyboard(ctx) {
  let target = null;
  let run = null; // { from, to }
  let list = [];
  const cands = h('div', { class: 'zhk-cands', role: 'listbox', 'aria-label': 'Chữ gợi ý' });
  const punct = h('div', { class: 'zhk-pn' }, PUNCT.slice(0, 4).map((p) => h('button', { class: 'zhk-cand pn han', type: 'button', onclick: () => putPunct(p) }, p)));
  const bar = h('div', { class: 'zhk-bar hidden', role: 'dialog', 'aria-label': 'Chữ gợi ý' }, cands, punct);
  document.body.append(bar);
  bar.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) e.preventDefault(); }); // giữ con trỏ và bàn phím ở ô đang gõ
  bar.addEventListener('mousedown', (e) => e.preventDefault());

  const on = () => ctx.settings?.ime_inline !== false;
  const hide = () => { bar.classList.add('hidden'); run = null; list = []; };

  async function update() {
    if (!target || !on()) return hide();
    const caret = target.selectionStart ?? target.value.length;
    if (caret !== (target.selectionEnd ?? caret)) return hide();
    const m = target.value.slice(0, caret).match(RUN);
    if (!m) return hide();
    const ime = await loadIme(ctx);
    const q = m[0];
    const found = ime.lookup(q, 24);
    // Ô có thể đã đổi trong lúc chờ nạp từ điển.
    if (!target || target.value.slice(0, caret).match(RUN)?.[0] !== q) return;
    if (!found.length) return hide();
    run = { from: caret - q.length, to: caret };
    list = found;
    cands.replaceChildren(...found.map((w) => h('button', { class: 'zhk-cand han', type: 'button', role: 'option', onclick: () => pick(w) }, w)));
    cands.scrollLeft = 0;
    bar.classList.remove('hidden');
    place();
  }
  function replace(from, to, text) {
    const v = target.value;
    target.value = v.slice(0, from) + text + v.slice(to);
    const at = from + text.length;
    try { target.setSelectionRange(at, at); } catch { /* bỏ qua */ }
    target.dispatchEvent(new Event('input', { bubbles: true }));
    target.focus();
  }
  function pick(w) { if (!target || !run) return; const r = run; hide(); replace(r.from, r.to, w); }
  function putPunct(p) {
    if (!target) return;
    // Còn đoạn pinyin chưa chọn: lấy chữ gợi ý đầu tiên rồi mới thêm dấu câu.
    if (run && list.length) { const r = run, w = list[0]; hide(); replace(r.from, r.to, w + p); return; }
    const a = target.selectionStart ?? target.value.length, b = target.selectionEnd ?? a;
    replace(a, b, p);
  }

  // Thanh gợi ý nằm ngay trên ô (không đủ chỗ thì nằm dưới), rộng bằng ô.
  function place() {
    if (!target || bar.classList.contains('hidden')) return;
    const r = target.getBoundingClientRect();
    const vv = globalThis.visualViewport;
    const top0 = vv?.offsetTop || 0, vh = vv?.height || innerHeight;
    if (!r.width || r.bottom < top0 || r.top > top0 + vh) { bar.style.visibility = 'hidden'; return; }
    const w = Math.min(Math.max(r.width, 260), innerWidth - 16);
    const left = Math.min(Math.max(8, r.left), innerWidth - w - 8);
    const hgt = bar.offsetHeight || 52;
    const above = r.top - hgt - 6 >= top0 + 4;
    Object.assign(bar.style, { visibility: '', width: `${w}px`, left: `${left}px`, top: `${above ? r.top - hgt - 6 : Math.min(r.bottom + 6, top0 + vh - hgt - 4)}px` });
  }

  document.addEventListener('focusin', (e) => { if (editable(e.target)) { target = e.target; update(); } });
  document.addEventListener('focusout', (e) => {
    if (e.target !== target) return;
    setTimeout(() => { if (document.activeElement !== target && !bar.contains(document.activeElement)) { hide(); target = null; } }, 120);
  });
  document.addEventListener('input', (e) => { if (e.target === target) update(); });
  document.addEventListener('compositionend', (e) => { if (e.target === target) update(); });
  for (const ev of ['keyup', 'click']) document.addEventListener(ev, (e) => { if (e.target === target && !(ev === 'keyup' && e.key.length === 1)) update(); });
  document.addEventListener('keydown', (e) => {
    if (e.target !== target || bar.classList.contains('hidden')) return;
    // Esc: ẩn gợi ý, giữ nguyên chữ Latin đã gõ.
    if (e.key === 'Escape') { e.preventDefault(); hide(); }
  });
  window.addEventListener('scroll', place, true);
  window.addEventListener('resize', place);
  globalThis.visualViewport?.addEventListener('resize', place);
  globalThis.visualViewport?.addEventListener('scroll', place);
  window.addEventListener('hashchange', () => { hide(); target = null; });
}

/** Kéo-thả phần tử cố định (position: fixed) bằng tay cầm; nhớ vị trí. Trả về hàm cho biết lần bấm vừa rồi có kéo hay không. */
export function draggable(el, handle, key) {
  let moved = false;
  const clamp = (x, y) => {
    const r = el.getBoundingClientRect();
    return [Math.min(Math.max(4, x), innerWidth - r.width - 4), Math.min(Math.max(4, y), innerHeight - r.height - 4)];
  };
  const place = (x, y) => { [x, y] = clamp(x, y); Object.assign(el.style, { left: `${x}px`, top: `${y}px`, right: 'auto', bottom: 'auto', transform: 'none' }); };
  const saved = (() => { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } })();
  // Khôi phục khi phần tử hiện ra (cần kích thước thật).
  new MutationObserver(() => { if (saved && !el.classList.contains('hidden') && !el.style.left) requestAnimationFrame(() => place(saved[0], saved[1])); })
    .observe(el, { attributes: true, attributeFilter: ['class'] });
  handle.style.touchAction = 'none';
  handle.addEventListener('pointerdown', (e) => {
    const r = el.getBoundingClientRect();
    const dx = e.clientX - r.left, dy = e.clientY - r.top;
    const sx = e.clientX, sy = e.clientY;
    moved = false;
    handle.setPointerCapture(e.pointerId);
    const mv = (ev) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
      moved = true;
      el.classList.add('dragging');
      place(ev.clientX - dx, ev.clientY - dy);
    };
    const up = () => {
      handle.removeEventListener('pointermove', mv);
      el.classList.remove('dragging');
      if (moved) { const r2 = el.getBoundingClientRect(); try { localStorage.setItem(key, JSON.stringify([r2.left, r2.top])); } catch { /* bỏ qua */ } }
    };
    handle.addEventListener('pointermove', mv);
    handle.addEventListener('pointerup', up, { once: true });
    handle.addEventListener('pointercancel', up, { once: true });
  });
  return () => { const m = moved; moved = false; return m; };
}
