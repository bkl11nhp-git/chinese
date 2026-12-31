// Hình minh họa từ vựng (Fluent Emoji, gói sẵn trong app nên dùng được khi offline). Gói hình tải riêng khi cần.

import { h } from '../../ui/dom.js';
import wordIndex from './pics.json';
import { wordArt } from '../../core/chapters.js';
import { picOf, pictureKey } from '../../core/pictures.js';

// Đếm và xếp câu hỏi chỉ cần bảng từ. Chỉ nạp dữ liệu SVG khi cần icon dự phòng.
export function loadPictures() { return wordIndex; }

let icons = null;
let loading = null;
function loadIcons() {
  return loading ||= import('./icons.json').then(m => (icons = m.default)).catch(() => {
    loading = null;
    return null;
  });
}

const urls = new Map();
function iconUrl(name) {
  if (!urls.has(name)) urls.set(name, `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${icons[name]}</svg>`)}`);
  return urls.get(name);
}

function fill(el, hanzi) {
  const src = wordArt.get(hanzi);
  if (src && !el.dataset.fallback) {
    el.replaceChildren(h('img', { class: 'pic-main word-art', src, alt: '', draggable: false, onerror: () => {
      el.dataset.fallback = 'true';
      loadIcons().then(() => { if (!fill(el, hanzi)) el.remove(); });
    } }));
    return true;
  }
  const names = icons && (hanzi === 'L23-米' ? ['triangular-ruler'] : picOf(wordIndex.words, hanzi));
  if (!names) return false;
  el.replaceChildren(...names.map((n, i) => h('img', { class: i ? 'pic-sub' : 'pic-main', src: iconUrl(n), alt: '', draggable: false })));
  el.classList.toggle('duo', names.length > 1);
  return true;
}

/** Ô hình của một từ. Từ không có hình: trả về null (hoặc tự gỡ khỏi trang nếu gói hình đang tải). */
export function picture(text, { cls = '', cardId } = {}) {
  const hanzi = pictureKey(text, cardId);
  if (!hanzi || (!wordArt.has(hanzi) && !picOf(wordIndex.words, hanzi))) return null;
  const el = h('span', { class: ['pic', cls], 'aria-hidden': 'true' });
  if (icons || wordArt.has(hanzi)) return fill(el, hanzi) ? el : null;
  loadIcons().then(() => { if (!fill(el, hanzi)) el.remove(); });
  return el;
}

/** Tranh cảnh của bài học. */
export const scenePicture = (lessonId) => h('img', { class: 'scene-pic', src: `./lessons/${encodeURIComponent(lessonId)}.webp`, alt: '' });
