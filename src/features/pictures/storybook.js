import { chapters } from '../../core/chapters.js';
import { pictureKey } from '../../core/pictures.js';
import { shuffle } from '../../core/exercises.js';
import { h, mount } from '../../ui/dom.js';
import { icon } from '../../ui/icons.js';
import { cue } from '../../ui/feedback.js';
import { speak, stopSpeak } from '../../ui/speech.js';
import { focusShell, returnTarget } from '../../ui/focus.js';
import '../../styles/storybook.css';

const key = c => 'chinese.storybook.' + c.id;
function best(c) {
  try { return localStorage.getItem(key(c)); } catch { return null; }
}
const link = c => '#/practice/storybook?chapter=' + c.id;
function sceneArt(chapter, preview = false) {
  const el = h('span', { class: ['book-scene', 'scene-' + chapter.id], 'aria-hidden': 'true' });
  const loading = preview ? 'lazy' : 'eager';
  el.append(h('img', { class: 'book-backdrop', src: chapter.image, alt: '', loading }),
    h('span', { class: 'book-items' }, chapter.words.map(w =>
      h('img', { src: w.image, alt: '', loading, onerror: e => {
        e.target.replaceWith(h('span', { class: 'book-missing' }, w.vi));
      } }))));
  return el;
}

export function bookLink(cards, relatedOnly = false) {
  const words = new Set(cards.map(c => pictureKey(c.hanzi, c.id)));
  const hits = c => c.words.filter(w => words.has(w.word)).length;
  const byLesson = chapters.filter(hits).sort((a,b) => hits(b) - hits(a));
  if (relatedOnly && !byLesson.length) return null;
  const chapter = byLesson.find(c => best(c) !== '4') || byLesson[0] || chapters[0];
  const complete = chapters.filter(c => best(c) === '4').length;
  return h('a', { class: 'book-link glass', href: link(chapter) },
    sceneArt(chapter, true),
    h('span', { class: 'book-summary' }, h('small', {}, 'Sách tranh · ' + complete + '/' + chapters.length), h('strong', {}, chapter.title),
      h('span', {}, 'Nghe và tìm từ')), icon('chevron'));
}

export function renderBook(root, ctx, query) {
  const shell = focusShell({ onClose: () => ctx.navigate(returnTarget('practice')) });
  const tracker = ctx.startTracking({ kind: 'practice' });
  const chapter = chapters.find(c => c.id === query.chapter) || chapters[0];
  const index = chapters.indexOf(chapter);
  const { words } = chapter;
  const say = text => speak(text, ctx.settings.tts_rate);
  const btn = (text, onclick, style = 'tinted') => h('button', { class: 'btn ' + style, onclick }, text);
  const audio = text => h('button', { class: 'btn tinted book-audio', 'aria-label': 'Nghe ' + text, onclick: () => say(text) }, icon('speaker'));
  const body = h('div', { class: 'book-body' });
  const nav = h('div', { class: 'book-nav' },
    h('div', {}, h('small', {}, 'Sách tranh · ' + (index + 1) + '/' + chapters.length), h('h2', {}, chapter.title, ' ', h('span', { class: 'han', lang: 'zh-CN' }, chapter.zh))),
    btn('Mục lục', contents));
  shell.main.append(nav, body);
  mount(root, shell.el);
  const scene = sceneArt(chapter);
  scene.removeAttribute('aria-hidden');
  const detail = h('div', { class: 'book-detail', 'aria-live': 'polite' });
  const seen = new Set();
  let queue, mistakes, turn, answered;

  function contents() {
    stopSpeak();
    shell.setProgress(chapters.filter(c => best(c) === '4').length / chapters.length, chapters.length + ' chủ đề');
    shell.main.scrollTop = 0;
    nav.hidden = true;
    body.replaceChildren(h('h2', {}, 'Sách tranh'), h('div', { class: 'book-grid' }, chapters.map((c,i) =>
      h('a', { href: link(c), onclick: e => { if (c === chapter) { e.preventDefault(); learn(); } } },
        sceneArt(c, true), h('span', { class: 'book-page' }, i + 1), h('strong', {}, c.title),
        h('small', {}, best(c) == null ? '4 từ · 4 câu' : 'Tốt nhất ' + best(c) + '/4')))));
    shell.setFooter(btn('Trở lại trang ' + (index + 1), learn));
  }

  function hotspots(select) {
    scene.querySelectorAll('button').forEach(b => b.remove());
    words.forEach((w, i) => scene.append(h('button', { class: 'book-spot',
      style: { left: (i * 25) + '%' },
      'aria-label': w.vi, onclick: e => select(w, e.currentTarget) })));
  }

  function learn() {
    stopSpeak();
    shell.main.scrollTop = 0;
    nav.hidden = false;
    shell.setProgress(seen.size / 4, seen.size + '/4 từ');
    const labels = words.map(w => btn(w.word, () => choose(w), 'ghost han'));
    function choose(w) {
      say(w.word);
      seen.add(w);
      shell.setProgress(seen.size / 4, seen.size + '/4 từ');
      [...scene.querySelectorAll('button')].forEach((b,i) => {
        b.classList.toggle('selected', words[i] === w);
        labels[i].classList.toggle('selected', words[i] === w);
      });
      detail.replaceChildren(
        h('div', { class: 'book-line' }, h('div', {}, h('strong', { class: 'han', lang: 'zh-CN' }, w.word), ' · ' + w.py, h('div', {}, w.vi)), audio(w.word)),
        h('div', { class: 'book-line' }, h('div', {}, h('div', { class: 'han', lang: 'zh-CN' }, w.example), h('small', {}, w.reading), w.meaning), audio(w.example)));
    }
    hotspots(choose);
    detail.replaceChildren('Chạm vào một hình hoặc chữ để nghe từ và xem câu ví dụ.');
    body.replaceChildren(scene, h('div', { class: 'book-labels' }, labels), detail);
    shell.setFooter(btn('Nghe và tìm trong tranh', () => quiz(words), 'primary big'));
  }

  function quiz(items) {
    queue = shuffle(items);
    turn = 0;
    mistakes = new Set();
    question();
  }
  function question() {
    shell.main.scrollTop = 0;
    answered = false;
    const target = queue[turn];
    shell.setProgress(turn / queue.length, (turn + 1) + '/' + queue.length);
    const replay = btn([icon('speaker'), 'Nghe lại'], () => say(target.word));
    const hint = btn('Xem chữ', () => hint.replaceChildren(target.word + ' · ' + target.py), 'ghost');
    detail.replaceChildren('Nghe và chạm vào hình tương ứng.');
    body.replaceChildren(scene, h('div', { class: 'book-tools' }, replay, hint), detail);
    shell.setFooter(btn('Xem lại từ vựng', learn));
    hotspots((w, el) => {
      if (answered) return;
      if (w !== target) {
        mistakes.add(target);
        cue('bad');
        el.classList.add('miss');
        detail.replaceChildren('Đó là ' + w.word + ' (' + w.py + ') · ' + w.vi + '. Thử lại nhé!');
        return;
      }
      answered = true;
      cue('good');
      el.classList.add('selected');
      shell.setProgress((turn + 1) / queue.length, (turn + 1) + '/' + queue.length);
      detail.replaceChildren(h('strong', {}, 'Đúng rồi! ' + w.word + ' · ' + w.py + ' · ' + w.vi),
        h('div', { class: 'book-line' }, h('div', {}, h('div', { class: 'han' }, w.example), h('small', {}, w.reading), w.meaning), audio(w.example)));
      shell.setFooter(btn(turn + 1 === queue.length ? 'Xem kết quả' : 'Từ tiếp theo', () => {
        if (++turn === queue.length) finish(); else question();
      }, 'primary big'));
    });
    say(target.word);
  }

  function finish() {
    const score = queue.length - mistakes.size;
    if (queue.length === words.length) {
      try { localStorage.setItem(key(chapter), String(Math.max(Number(best(chapter)), score))); } catch { /* Chế độ riêng tư */ }
    }
    cue('done');
    const next = chapters[index + 1];
    body.replaceChildren(h('h2', {}, score + '/' + queue.length + ' từ đúng ngay lần đầu'),
      queue.map(w => h('div', { class: 'book-result' }, h('img', { src: w.image, alt: '' }),
        h('div', {}, h('strong', {}, w.word + ' · ' + w.py), h('small', {}, w.vi + (mistakes.has(w) ? ' · Ôn lại' : ''))), audio(w.word))),
      btn('Luyện lại cả trang', () => quiz(words)));
    shell.setFooter(mistakes.size ? btn('Ôn lại ' + mistakes.size + ' từ đã nhầm', () => quiz([...mistakes]), 'primary big')
      : next ? h('a', { class: 'btn primary big', href: link(next) }, 'Tiếp theo · ' + next.title) : btn('Xem mục lục', contents, 'primary big'));
  }
  learn();
  return () => { stopSpeak(); shell.destroy(); return tracker.stop(); };
}
