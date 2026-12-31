// Hình minh họa từ vựng (Fluent Emoji, gói sẵn trong app nên dùng được khi offline). Gói hình tải riêng khi cần.

import { h } from '../../ui/dom.js';
import { wordArt } from '../../core/chapters.js';
import { picOf, cleanWord } from '../../core/pictures.js';

let pack = null;
let loading = null;
/** Nạp gói hình một lần. Trả về { words, icons } hoặc null nếu không tải được. */
export function loadPictures() {
  return (loading ||= import('./pics.json').then((m) => (pack = m.default)).catch(() => { loading = null; return null; }));
}

const urls = new Map();
function iconUrl(name) {
  if (!urls.has(name)) urls.set(name, `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${pack.icons[name]}</svg>`)}`);
  return urls.get(name);
}

function fill(el, hanzi) {
  const src = wordArt.get(cleanWord(hanzi));
  if (src && !el.dataset.fallback) {
    el.replaceChildren(h('img', { class: 'pic-main word-art', src, alt: '', draggable: false, onerror: () => {
      el.dataset.fallback = 'true';
      fill(el, hanzi);
    } }));
    return true;
  }
  const names = pack && picOf(pack.words, hanzi);
  if (!names) return false;
  el.replaceChildren(...names.map((n, i) => h('img', { class: i ? 'pic-sub' : 'pic-main', src: iconUrl(n), alt: '', draggable: false })));
  el.classList.toggle('duo', names.length > 1);
  return true;
}

/** Ô hình của một từ. Từ không có hình: trả về null (hoặc tự gỡ khỏi trang nếu gói hình đang tải). */
export function picture(hanzi, { cls = '' } = {}) {
  const el = h('span', { class: ['pic', cls], 'aria-hidden': 'true' });
  if (pack) return fill(el, hanzi) ? el : null;
  loadPictures().then(() => { if (!fill(el, hanzi)) el.remove(); });
  return el;
}

/** Tranh cảnh của bài học. */
export const scenePicture = (lessonId) => h('img', { class: 'scene-pic', src: `./lessons/${encodeURIComponent(lessonId)}.webp`, alt: '' });
