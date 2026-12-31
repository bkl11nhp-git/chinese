import { h, toast } from '../../ui/dom.js';
import { icon } from '../../ui/icons.js';
import { speak } from '../../ui/speech.js';
import { cue } from '../../ui/feedback.js';
import { dayKey, addDays, startOfDay } from '../../core/stats.js';
import { postcards, dailyPostcard } from '../../core/postcards.js';

const storageKey = 'chinese.postcards.v1';

function illustration(card) {
  return h('img', { class: 'post-art', src: card.id === 'L02' ? './art/backdrops/busy.webp' : './lessons/' + card.id + '.webp', alt: '', onerror: e => e.target.hidden = true });
}

function phrase(card, translated) {
  const [before, after] = card.zh.split(card.word);
  return h('div', { class: 'post-phrase' },
    h('div', {},
      h('div', { class: 'han', lang: 'zh-CN' }, before, h('mark', {}, card.word), after),
      h('div', { class: 'post-py' }, card.py),
      translated && h('div', { class: 'post-vi' }, card.vi)),
    h('button', { class: 'btn tinted', 'aria-label': 'Nghe câu tiếng Trung', onclick: () => speak(card.zh) }, icon('speaker')));
}

export function createPostcard() {
  const panel = h('section', { class: 'postcard px-box', 'aria-label': 'Bưu thiếp mỗi ngày' });
  const album = h('dialog', { class: 'post-album', 'aria-label': 'Album bưu thiếp' });
  const earned = new Map();
  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      for (const { id } of postcards) {
        if (typeof saved?.[id] === 'string') earned.set(id, saved[id]);
      }
    } catch { /* Trình duyệt chặn lưu trữ */ }
  }
  function openAlbum() {
    const cards = postcards.filter(c => earned.has(c.id)).sort((a, b) => earned.get(b.id).localeCompare(earned.get(a.id)));
    album.replaceChildren(
      h('div', { class: 'post-head' }, h('strong', {}, 'Album · ' + cards.length + '/' + postcards.length),
        h('button', { class: 'btn ghost', 'aria-label': 'Đóng album', onclick: () => album.close() }, icon('close'))),
      h('p', { class: 'small muted' }, cards.length ? 'Bưu thiếp đã lưu trên thiết bị này.' : 'Đoán đúng từ được tô màu để nhận bưu thiếp đầu tiên.'),
      cards.map(c => h('article', {}, illustration(c), phrase(c, true),
        h('div', { class: 'post-foot' }, c.word + ' · ' + c.answer, h('small', {}, earned.get(c.id).split('-').reverse().join('/'))))));
    album.showModal();
    album.scrollTop = 0;
  }

  let timer;
  let day;
  function refresh() {
    const now = Date.now();
    clearTimeout(timer);
    timer = setTimeout(refresh, startOfDay(addDays(now, 1)) - now + 50);
    if (day === dayKey(now)) return;
    day = dayKey(now);
    load();
    paint();
  }

  function paint() {
    const card = dailyPostcard(day);
    const done = earned.get(card.id) === day;
    const action = h('div', { class: 'post-action' });
    function quiz() {
      const hint = h('strong', { role: 'status' }, '“' + card.word + '” nghĩa là gì?');
      const choices = card.choices.map(value => h('button', { class: 'btn tinted', onclick: e => {
        if (day !== dayKey(Date.now())) return refresh();
        if (value !== card.answer) {
          cue('bad');
          e.currentTarget.disabled = true;
          hint.textContent = 'Thử lại nhé! “' + card.word + '” nghĩa là gì?';
          return;
        }
        load();
        earned.set(card.id, day);
        try { localStorage.setItem(storageKey, JSON.stringify(Object.fromEntries(earned))); }
        catch { toast('Không thể lưu album trên thiết bị này.'); }
        cue('good');
        paint();
        panel.querySelector('.post-earned').focus({ preventScroll: true });
      } }, value));
      action.replaceChildren(hint, h('div', { class: 'post-options' }, choices));
      choices[0].focus({ preventScroll: true });
      action.scrollIntoView({ block: 'nearest' });
    }
    action.append(done
      ? h('div', { class: 'post-earned', tabindex: -1, role: 'status' }, icon('check'), card.word + ' · ' + card.answer + (earned.size === postcards.length ? ' · Đủ bộ 30 tranh!' : ' · Hẹn mai nhé!'))
      : h('button', { class: 'btn tinted block', onclick: quiz }, 'Đoán nghĩa nhận tranh', icon('chevron')));
    panel.replaceChildren(
      h('div', { class: 'post-head' }, h('strong', {}, 'Bưu thiếp mỗi ngày'),
        h('button', { class: 'post-count', onclick: openAlbum }, icon('image'), 'Album ' + earned.size + '/' + postcards.length)),
      illustration(card), phrase(card, done), action, album);
  }
  refresh();
  document.addEventListener('visibilitychange', refresh);
  return { panel, dispose() {
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', refresh);
  } };
}
