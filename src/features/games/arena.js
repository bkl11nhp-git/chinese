// Đấu trường tiếng Trung: 2 người trên một máy, chia đôi màn hình. Mỗi bên có dòng câu hỏi riêng (ai nhanh làm được nhiều),
// luật thắng theo chế độ: Đua tốc độ, Đại chiến, Câu cá, Săn kho báu. Hình vẽ bằng SVG ngay trong code (không cần tải ảnh).
// Máy tính: mỗi người một nửa bàn phím (Đỏ: Q W / A S, Xanh: I O / K L), phím hiện ngay trên ô đáp án.

import { h, mount } from '../../ui/dom.js';
import { icon } from '../../ui/icons.js';
import { shuffle, distractors } from '../../core/exercises.js';
import { bump } from '../../ui/feedback.js';
import { sfx } from '../../ui/sfx.js';

export const ARENA_MODES = [
  { id: 'race', title: 'Đua tốc độ', sub: 'Ai về đích trước?', icon: 'bolt', tone: 'orange' },
  { id: 'battle', title: 'Đại chiến', sub: 'Đánh bại đối thủ.', icon: 'swords', tone: 'red' },
  { id: 'fish', title: 'Câu cá', sub: 'Ai thu hoạch nhiều hơn?', icon: 'fish', tone: 'blue' },
  { id: 'treasure', title: 'Săn kho báu', sub: 'Ai tìm được trước?', icon: 'chest', tone: 'gold' },
];

const RACE_GOAL = 10;
const FISH_SECONDS = 90;
const FISH_TURNS = 8;
const GRID = 3;
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const near8 = (c) => [...Array(GRID * GRID).keys()].filter((x) => x !== c && Math.abs((x % GRID) - (c % GRID)) <= 1 && Math.abs(Math.floor(x / GRID) - Math.floor(c / GRID)) <= 1);

const RULES = {
  race: ['Trả lời đúng: chạy lên 1 bước, đúng liền 3 câu thì tăng tốc 2 bước.', 'Trả lời sai: vấp một cái, không mất bước nào.', `Ai về đích (${RACE_GOAL} bước) trước là thắng.`],
  battle: ['Mỗi người có 100 máu.', 'Trả lời đúng: đánh đối thủ 10 máu, đúng liền nhiều câu đánh mạnh hơn (tối đa 20).', 'Trả lời sai: không mất máu, chỉ mất lượt đánh. Hết máu là thua.'],
  fish: ['Mỗi con cá trong hồ mang một đáp án. Bấm đúng con mang đáp án đúng để câu nó lên, bấm sai thì cá chạy mất.', 'Từ càng khó cá càng to: 1, 2 hoặc 3 kg. Đúng liền 3 câu được thêm 0,5 kg.', `Chơi cùng lúc: ${FISH_SECONDS} giây. Chơi lần lượt: mỗi người ${FISH_TURNS} lượt. Ai câu được nhiều kg hơn là thắng.`],
  treasure: ['Mỗi người có một bãi 9 ô, giấu 2 quả bom, các ô còn lại là vàng.', 'Trả lời đúng được chọn 1 ô để đào, đúng liền 3 câu được đào 2 ô. Số trên ô vàng là số bom ở các ô sát bên.', 'Ai có 3 ô vàng thẳng hàng (ngang, dọc hoặc chéo) trước là thắng. Đào trúng bom thì ô đó hỏng và phải đứng yên 2 giây.'],
};

const clean = (s) => String(s || '').replace(/（.*?）|\(.*?\)/g, '').trim();
const PLAYERS = [{ name: 'Đỏ', cls: 'p1', color: '#e8344f' }, { name: 'Xanh', cls: 'p2', color: '#3a7bd5' }];

// ---------------------------------------------------------------- hình vẽ
const svg = (markup, cls = '', vb = '0 0 64 64') => { const d = document.createElement('span'); d.className = `ar-art ${cls}`; d.innerHTML = `<svg viewBox="${vb}" aria-hidden="true">${markup}</svg>`; return d; };
/** Nhân vật tròn (Đỏ / Xanh): mặt, mắt, má hồng, chỏm tóc. mood: 'happy' | 'hurt' | 'win'. */
export function avatar(color, mood = 'happy', cls = '') {
  const eyes = mood === 'hurt' ? '<path d="M21 27l6 4M27 27l-6 4M37 27l6 4M43 27l-6 4" stroke="#2b1a1e" stroke-width="3" stroke-linecap="round"/>'
    : '<circle cx="24" cy="29" r="3.6" fill="#2b1a1e"/><circle cx="40" cy="29" r="3.6" fill="#2b1a1e"/><circle cx="25.2" cy="27.8" r="1.2" fill="#fff"/><circle cx="41.2" cy="27.8" r="1.2" fill="#fff"/>';
  const mouth = mood === 'hurt' ? '<path d="M26 44q6-5 12 0" stroke="#2b1a1e" stroke-width="3" fill="none" stroke-linecap="round"/>'
    : mood === 'win' ? '<path d="M24 39q8 10 16 0z" fill="#2b1a1e"/>' : '<path d="M25 39q7 7 14 0" stroke="#2b1a1e" stroke-width="3" fill="none" stroke-linecap="round"/>';
  return svg(`<ellipse cx="32" cy="58" rx="18" ry="4" fill="rgba(0,0,0,.12)"/><circle cx="32" cy="33" r="23" fill="${color}"/><circle cx="32" cy="33" r="23" fill="url(#none)" stroke="rgba(0,0,0,.12)" stroke-width="2"/><path d="M27 11q5-9 12-3-6 0-6 5z" fill="${color}"/><ellipse cx="25" cy="22" rx="7" ry="4" fill="#fff" opacity=".28"/><circle cx="32" cy="36" r="15" fill="#fff" opacity=".92"/>${eyes}<circle cx="19" cy="37" r="3.4" fill="#ff8fa3" opacity=".75"/><circle cx="45" cy="37" r="3.4" fill="#ff8fa3" opacity=".75"/>${mouth}`, `ar-avatar ${cls}`);
}
const fishArt = (color, cls = '') => svg(`<path d="M4 16C10 5 26 4 34 16 26 28 10 27 4 16Z" fill="${color}"/><path d="M33 16 45 6 42 16 45 26Z" fill="${color}"/><path d="M14 9q4 7 0 14" stroke="rgba(255,255,255,.55)" stroke-width="2" fill="none"/><circle cx="10" cy="14" r="2.6" fill="#fff"/><circle cx="10" cy="14" r="1.3" fill="#1d2433"/>`, `ar-fishart ${cls}`, '0 0 48 32');
const chestArt = (open = false) => svg(open
  ? '<g class="rays"><path d="M32 30 20 2h24z" fill="#ffe27a" opacity=".7"/><path d="M32 30 4 14l8-8z" fill="#ffe27a" opacity=".5"/><path d="M32 30 60 14l-8-8z" fill="#ffe27a" opacity=".5"/></g><path d="M10 30h44v24a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4z" fill="#a8641c"/><path d="M8 22l46-8 2 10-46 8z" fill="#c27c12"/><circle cx="24" cy="26" r="4" fill="#ffd34d"/><circle cx="34" cy="24" r="4" fill="#ffd34d"/><circle cx="29" cy="29" r="4" fill="#ffe680"/><path d="M10 38h44" stroke="#7a4710" stroke-width="3"/><rect x="28" y="34" width="8" height="10" rx="2" fill="#ffd34d"/>'
  : '<path d="M10 28a10 10 0 0 1 10-10h24a10 10 0 0 1 10 10v26a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4z" fill="#a8641c"/><path d="M10 32h44" stroke="#7a4710" stroke-width="3"/><path d="M20 18v40M44 18v40" stroke="#ffd34d" stroke-width="3"/><rect x="28" y="28" width="8" height="10" rx="2" fill="#ffd34d"/>', 'ar-chest');
const coinArt = () => svg('<circle cx="32" cy="32" r="22" fill="#f6b91d"/><circle cx="32" cy="32" r="16" fill="#ffd34d" stroke="#e09a0e" stroke-width="3"/><path d="M26 24h12M32 24v18M25 33h14" stroke="#c27c12" stroke-width="3.5" stroke-linecap="round"/>', 'ar-coin');
const bombArt = () => svg('<circle cx="30" cy="38" r="18" fill="#2b2f3a"/><ellipse cx="24" cy="31" rx="5" ry="3" fill="#fff" opacity=".25"/><path d="M40 22l6-6" stroke="#6b5a4a" stroke-width="4"/><path d="M47 9l2 5 5-2-3 5 5 2-6 1 1 5-4-4-4 3 1-5-5-1z" fill="#ff8a00"/>', 'ar-bomb');
const moundArt = () => svg('<ellipse cx="32" cy="44" rx="26" ry="12" fill="#8fc96b"/><ellipse cx="32" cy="40" rx="22" ry="10" fill="#a8db7d"/><path d="M18 36q2-6 4 0M30 33q2-7 4 0M42 36q2-6 4 0" stroke="#5c9a3e" stroke-width="2.5" fill="none" stroke-linecap="round"/>', 'ar-mound');
const holeArt = () => svg('<ellipse cx="32" cy="44" rx="26" ry="12" fill="#b07a45"/><ellipse cx="32" cy="43" rx="18" ry="8" fill="#5e3c1f"/>', 'ar-hole');

/** Cảnh câu cá: trời, bờ cỏ, cầu gỗ, nhân vật cầm cần, phao trên mặt nước, xô cá. Cá (đáp án) là nút HTML bơi bên dưới. */
function fishSky(color) {
  return svg(`
    <rect width="240" height="40" fill="#fdf1e4"/>
    <circle cx="214" cy="11" r="7" fill="#ffd34d"/><circle cx="214" cy="11" r="11" fill="#ffd34d" opacity=".25"/>
    <path d="M168 14q4-6 10-3 5-4 10 1 6 0 5 5h-26q-3-3 1-3z" fill="#fff"/>
    <path d="M0 34q30-10 60-2t70-3 60 1 50-2v10H0z" fill="#a8db7d"/>
    <rect x="0" y="32" width="64" height="7" rx="1.5" fill="#a8641c"/><path d="M0 35.5h64" stroke="#7a4710" stroke-width=".8"/>
    <g class="pail"><path d="M6 19h15l-2 13H8z" fill="#8aa0b8"/><path d="M5.5 19h16" stroke="#5d7189" stroke-width="2" stroke-linecap="round"/><path d="M8 19q5.5-8 11 0" stroke="#5d7189" stroke-width="1" fill="none"/></g>
    <circle cx="36" cy="22" r="10" fill="${color}"/><path d="M33 12q3-5 7-1-4 0-4 2z" fill="${color}"/>
    <circle cx="36.5" cy="23.5" r="6.5" fill="#fff"/><circle cx="34.3" cy="22.5" r="1.3" fill="#2b1a1e"/><circle cx="38.7" cy="22.5" r="1.3" fill="#2b1a1e"/>
    <path d="M34.5 25.5q2 2 4 0" stroke="#2b1a1e" stroke-width="1" fill="none" stroke-linecap="round"/>
    <g class="rig">
      <path d="M40 25 150 3" stroke="#7a4710" stroke-width="2.6" stroke-linecap="round"/><circle cx="46" cy="23.5" r="2.6" fill="#555"/>
      <path d="M150 3V38" stroke="#3b3b3b" stroke-width=".6"/>
      <g class="bob"><circle cx="150" cy="38.5" r="3.2" fill="#fff"/><path d="M146.8 38.5a3.2 3.2 0 0 1 6.4 0z" fill="#e8344f"/></g>
    </g>`, 'fs-sky', '0 0 240 40');
}
/** Độ khó của từ → cỡ cá 1/2/3 (theo cấp HSK, không có thì theo số chữ). */
const fishSize = (c) => {
  const lv = Number(c?.hsk_level);
  if (lv) return lv <= 2 ? 1 : lv <= 4 ? 2 : 3;
  const n = clean(c?.hanzi).length;
  return n <= 1 ? 1 : n === 2 ? 2 : 3;
};
const FISH_COLORS = ['#f6b91d', '#ff8a3d', '#ff5d73', '#8f6cf0'];

/** Màn bắt đầu: hình, luật chơi, phím bấm trên máy tính, nút Bắt đầu. */
export function arenaIntro(mode, onStart) {
  const m = ARENA_MODES.find((x) => x.id === mode);
  const hero = h('div', { class: ['ai-hero', `ai-${mode}`, `tone-${m.tone}`] },
    avatar(PLAYERS[0].color, 'happy', 'ai-p1'),
    h('span', { class: 'ai-mid' }, mode === 'fish' ? fishArt('#ff8a3d') : mode === 'treasure' ? chestArt(true) : h('span', { class: 'ai-ic' }, icon(m.icon))),
    avatar(PLAYERS[1].color, 'happy', 'ai-p2'));
  const key = (k) => h('kbd', {}, k);
  // Điện thoại dọc: Câu cá và Săn kho báu chia đôi màn hình thì quá nhỏ → mặc định đấu với máy (toàn màn hình).
  // 2 người trên điện thoại dọc ở 2 chế độ này: chơi lần lượt, mỗi lượt cả màn hình.
  const narrow = (mode === 'fish' || mode === 'treasure') && matchMedia('(max-width: 600px)').matches;
  let solo = false;
  const keysEl = h('div', { class: 'ai-keys' },
    h('div', { class: 'ai-key p1' }, h('span', { class: 'du-name' }, 'Đỏ'), key('Q'), key('W'), key('A'), key('S')),
    h('div', { class: 'ai-key p2' }, h('span', { class: 'du-name' }, 'Xanh'), key('I'), key('O'), key('K'), key('L')));
  const who = (v, ic, label, sub) => h('button', {
    class: ['ch-who', solo === v ? 'on' : ''], type: 'button', 'aria-pressed': String(solo === v),
    onclick: (e) => { solo = v; e.currentTarget.parentElement.querySelectorAll('.ch-who').forEach((b) => { const on = b === e.currentTarget; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }); keysEl.classList.toggle('solo', v); },
  }, h('span', { class: 'ch-who-ic' }, icon(ic)), h('strong', {}, label), h('small', {}, sub));
  keysEl.classList.toggle('solo', solo);
  return h('div', { class: 'ar-intro' },
    hero,
    h('h1', {}, m.title),
    h('p', { class: 'ai-sub' }, m.sub),
    h('ol', { class: 'ai-rules' }, RULES[mode].map((r) => h('li', {}, r))),
    h('div', { class: 'ch-who-row' }, who(false, 'user', '2 người', narrow ? 'Lần lượt từng người' : 'Chia đôi màn hình'), who(true, 'sparkle', 'Đấu với máy', 'Một mình, toàn màn hình')),
    keysEl,
    h('button', { class: 'btn primary big block', type: 'button', onclick: () => onStart({ solo, turns: !solo && narrow }) }, icon('play'), 'Bắt đầu'));
}

/** Phím cho mỗi bên theo vị trí ô (lưới 2 cột hoặc 3 cột). */
const KEYS = {
  2: [['KeyQ', 'KeyW', 'KeyA', 'KeyS'], ['KeyI', 'KeyO', 'KeyK', 'KeyL']],
  3: [['KeyQ', 'KeyW', 'KeyE', 'KeyA', 'KeyS', 'KeyD'], ['KeyU', 'KeyI', 'KeyO', 'KeyJ', 'KeyK', 'KeyL']],
  9: [['KeyQ', 'KeyW', 'KeyE', 'KeyA', 'KeyS', 'KeyD', 'KeyZ', 'KeyX', 'KeyC'], ['KeyU', 'KeyI', 'KeyO', 'KeyJ', 'KeyK', 'KeyL', 'KeyM', 'Comma', 'Period']],
};
const keyLabel = (code) => ({ Comma: ',', Period: '.' })[code] || code.replace('Key', '');

/**
 * Bàn phím cho trò chia đôi màn hình: optsOf(k) → các nút đáp án của bên k (theo thứ tự trên lưới).
 * Gắn nhãn phím lên nút (chỉ hiện trên máy có chuột), trả về { label, off }.
 */
export function duelKeys(optsOf, cols = 2) {
  // cols có thể là hàm theo từng bên (vd Săn kho báu: đang đào thì phím chọn ô 3×3).
  const mapOf = (k) => KEYS[typeof cols === 'function' ? cols(k) : cols][k];
  const label = () => [0, 1].forEach((k) => optsOf(k).forEach((b, i) => { const m = mapOf(k); if (m[i]) b.dataset.key = keyLabel(m[i]); }));
  const onKey = (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) return;
    for (const k of [0, 1]) {
      const i = mapOf(k).indexOf(e.code);
      if (i < 0) continue;
      const b = optsOf(k)[i];
      if (b && !b.disabled) { e.preventDefault(); b.click(); }
      return;
    }
  };
  document.addEventListener('keydown', onKey);
  return { label, off: () => document.removeEventListener('keydown', onKey) };
}

/** Hạt tung ra từ một phần tử (trả lời đúng). */
function burst(host, at, color) {
  const r = at.getBoundingClientRect(), hr = host.getBoundingClientRect();
  const x = r.left - hr.left + r.width / 2, y = r.top - hr.top + r.height / 2;
  for (let i = 0; i < 12; i++) {
    const a = (Math.PI * 2 * i) / 12 + Math.random() * 0.4;
    const d = 40 + Math.random() * 40;
    const p = h('i', { class: 'ar-spark', style: { left: `${x}px`, top: `${y}px`, background: i % 3 ? color : '#ffd34d', '--dx': `${Math.cos(a) * d}px`, '--dy': `${Math.sin(a) * d}px` } });
    host.append(p);
    setTimeout(() => p.remove(), 650);
  }
}
function confetti(host) {
  const colors = ['#e8344f', '#3a7bd5', '#ffd34d', '#2e9d63', '#ff8a3d', '#c2477a'];
  for (let i = 0; i < 60; i++) {
    const p = h('i', { class: 'ar-confetti', style: { left: `${Math.random() * 100}%`, background: colors[i % colors.length], '--d': `${Math.random() * 0.6}s`, '--r': `${Math.random() * 720 - 360}deg`, '--x': `${Math.random() * 80 - 40}px` } });
    host.append(p);
    setTimeout(() => p.remove(), 2400);
  }
}

/** Một trận đấu trường. Trả về { el, destroy, pause, resume, active }. */
export function arenaGame({ mode, cards, pool, onDone, onProgress, onResult, solo = false, turns = false }) {
  const root = h('div', { class: ['duel', 'arena', `ar-${mode}`, solo ? 'solo' : '', turns ? 'turns' : ''] });
  // Bỏ từ chỉ là chú thích ngữ pháp "(bổ ngữ…)" hoặc có nhiều cách đọc: không hợp làm câu hỏi nhanh.
  const usable = (c) => clean(c.hanzi) && c.meaning && c.pinyin && !/^\(/.test(c.meaning) && !/\//.test(c.pinyin);
  const deck = cards.filter(usable);
  pool = pool.filter(usable);
  const P = PLAYERS.map((p, k) => ({ ...p, name: solo ? (k ? 'Bạn' : 'Máy') : p.name, combo: 0, pos: 0, hp: 100, kg: 0, fish: 0, dug: new Map(), digs: 0, turns: 0, i: 0, lock: true, t0: 0, q: null }));
  let cur = 0; // chơi lần lượt: bên đang có lượt
  let over = false, paused = false, timer = null, left = FISH_SECONDS, started = false;
  const timeouts = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timeouts.delete(t); if (!over) fn(); }, ms); timeouts.add(t); };

  for (const p of P) p.bombs = new Set(shuffle([...Array(GRID * GRID).keys()], Math.random).slice(0, 2));
  const gold = (p) => [...p.dug.values()].filter((v) => v === 'gold').length;

  const sides = P.map((p, k) => {
    const stat = h('span', { class: 'ar-stat' });
    const scene = h('div', { class: 'ar-scene' });
    const askEl = h('div', { class: 'du-ask ar-ask' });
    const opts = h('div', { class: 'du-opts ar-opts' });
    const combo = h('span', { class: 'ar-combo' });
    const el = h('div', { class: ['du-side', p.cls] }, h('div', { class: 'du-head' }, h('span', { class: 'du-name' }, p.name), combo, stat), askEl, scene, opts);
    return { k, p, el, stat, scene, askEl, opts, combo, parts: {} };
  });
  const mid = h('div', { class: 'du-mid' });
  const overlay = h('div', { class: 'ar-overlay' });
  if (solo) sides[0].el.classList.add('bot');
  mount(root, sides[0].el, mid, sides[1].el, overlay);
  const btnsOf = (s) => (mode === 'fish' ? [...s.parts.water?.querySelectorAll('.fs-fish.live') || []] : s.p.digs > 0 ? s.parts.cells : [...s.opts.children]);
  const keys = duelKeys((k) => ((solo && k === 0) || (turns && k !== cur) ? [] : btnsOf(sides[k])), (k) => (sides[k].p.digs > 0 ? 9 : 2));
  const other = (s) => sides[1 - s.k];

  // ---------------- dựng cảnh một lần, sau đó chỉ cập nhật (để hiệu ứng chạy mượt)
  for (const s of sides) {
    const me = s.p, op = other(s).p;
    if (mode === 'race') {
      const lane = (p, mine) => {
        const car = h('span', { class: 'rc-car' }, avatar(p.color, 'happy'), h('i', { class: 'rc-trail' }));
        const el = h('div', { class: ['rc-lane', p.cls, mine ? 'me' : ''] }, h('span', { class: 'rc-dash' }), h('span', { class: 'rc-finish' }), car);
        return { el, car };
      };
      const a = lane(me, true), b = lane(op, false);
      s.parts = { mine: a, theirs: b };
      s.scene.append(h('div', { class: 'rc-track' }, a.el, b.el));
    } else if (mode === 'battle') {
      const fighter = (p, mine) => {
        const fill = h('span', {});
        const num = h('b', {}, '100');
        const body = h('span', { class: 'bt-body' }, avatar(p.color, 'happy'));
        const el = h('div', { class: ['bt-fighter', p.cls, mine ? 'me' : 'foe'] }, h('div', { class: 'bt-hp' }, h('div', { class: 'bt-hp-bar' }, fill), num), body);
        return { el, fill, num, body };
      };
      const a = fighter(me, true), b = fighter(op, false);
      s.parts = { mine: a, theirs: b };
      s.scene.append(h('div', { class: 'bt-stage' }, a.el, h('span', { class: 'bt-vs' }, 'VS'), b.el));
    } else if (mode === 'fish') {
      const sky = fishSky(me.color);
      const water = h('div', { class: 'fs-water' }, h('i', { class: 'fs-wave w1' }), h('i', { class: 'fs-wave w2' }), h('i', { class: 'fs-bubble b1' }), h('i', { class: 'fs-bubble b2' }), h('i', { class: 'fs-bubble b3' }));
      const pond = h('div', { class: 'fs-pond' }, sky, water);
      const vs = h('div', { class: 'ar-vs' });
      s.parts = { pond, sky: sky.querySelector('svg'), water, vs };
      s.scene.append(pond, vs);
    } else if (mode === 'treasure') {
      const cells = [...Array(GRID * GRID).keys()].map((i) => h('button', { class: 'tr-cell', type: 'button', 'aria-label': `Ô ${i + 1}`, onclick: () => dig(s, i) }, moundArt()));
      const vs = h('div', { class: 'ar-vs' });
      s.parts = { cells, vs };
      s.scene.append(h('div', { class: 'tr-map' }, h('div', { class: 'tr-grid' }, cells)), vs);
    }
  }

  // ---------------- câu hỏi: mỗi bên một dòng riêng, xoay vòng 3 dạng
  const KINDS = ['meaning', 'pinyin', 'hanzi'];
  const order = P.map(() => shuffle(deck, Math.random));
  function ask(s) {
    const p = s.p;
    const c = order[s.k][p.i % order[s.k].length];
    const kind = KINDS[(p.i + s.k) % KINDS.length];
    p.i++;
    const key = kind === 'hanzi' ? 'meaning' : 'hanzi';
    const right = key === 'hanzi' ? clean(c.hanzi) : c.meaning;
    const wrong = distractors(pool.filter((x) => x.id !== c.id && clean(x.hanzi) !== clean(c.hanzi)), c, key, 3, Math.random).map((x) => (key === 'hanzi' ? clean(x) : x));
    p.q = { c, right };
    p.t0 = performance.now();
    s.askEl.replaceChildren(h('span', { class: ['ar-q', kind] }, kind === 'hanzi' ? h('span', { class: 'han', lang: 'zh-CN' }, clean(c.hanzi)) : kind === 'pinyin' ? c.pinyin : c.meaning));
    if (mode === 'fish') { swimIn(s, shuffle([right, ...wrong], Math.random), key); keys.label(); p.lock = false; return; }
    s.opts.classList.toggle('mean', key === 'meaning');
    s.opts.replaceChildren(...shuffle([right, ...wrong], Math.random).map((o) => h('button', {
      class: ['du-opt', key === 'hanzi' ? 'han' : 'ar-mean'], type: 'button', onclick: (e) => answer(s, o, e.currentTarget),
    }, o)));
    keys.label();
    p.lock = false;
  }

  // Câu cá: cá cũ bơi đi, 4 con mới bơi vào; mỗi con mang 1 đáp án, cỡ theo độ khó của từ đó.
  const byKey = (key, v) => pool.find((x) => (key === 'hanzi' ? clean(x.hanzi) : x.meaning) === v);
  function swimIn(s, values, key) {
    for (const f of s.parts.water.querySelectorAll('.fs-fish.live')) { f.classList.remove('live'); f.classList.add('gone'); f.disabled = true; setTimeout(() => f.remove(), 450); }
    values.forEach((v, n) => {
      const size = fishSize(byKey(key, v) || s.p.q.c);
      const f = h('button', {
        class: ['fs-fish', 'live', `sz${size}`, `slot${n}`, key === 'hanzi' ? 'han' : 'mean'], type: 'button',
        style: { '--c': FISH_COLORS[(n + s.p.i) % FISH_COLORS.length], '--t': `${2.6 + ((n * 7 + s.p.i) % 5) * 0.35}s`, '--delay': `${n * 70}ms` },
        onclick: (e) => answer(s, v, e.currentTarget),
      }, h('span', { class: 'ff-body' }, h('i', { class: 'ff-eye' }), h('span', { class: 'ff-text', lang: key === 'hanzi' ? 'zh-CN' : null }, v)), h('i', { class: 'ff-tail' }));
      f.dataset.size = String(size);
      s.parts.water.append(f);
    });
  }

  function answer(s, o, btn) {
    const p = s.p;
    if (over || paused || p.lock || !started) return;
    p.lock = true;
    const dt = (performance.now() - p.t0) / 1000;
    // Câu của người chơi (không tính máy) ghi vào lượt ôn để Thống kê cập nhật.
    if (!(solo && s.k === 0)) onResult?.(p.q.c.id, o === p.q.right);
    if (o === p.q.right) {
      p.combo++;
      btn.classList.add('correct'); sfx('good'); navigator.vibrate?.(15);
      burst(s.el, btn, p.color);
      if (turns) p.turns++;
      if (hit(s, true, dt, btn) !== 'dig') next(s, mode === 'fish' ? 900 : 360);
    } else {
      p.combo = 0;
      btn.classList.add('wrong'); sfx('bad'); navigator.vibrate?.([30, 40, 30]);
      if (turns) p.turns++;
      s.el.classList.remove('flash-bad'); void s.el.offsetWidth; s.el.classList.add('flash-bad');
      btnsOf(s).forEach((b) => { if (b.textContent === p.q.right) b.classList.add('correct'); });
      hit(s, false, dt, btn);
      next(s, 950);
    }
    s.combo.textContent = p.combo >= 2 ? `🔥 ×${p.combo}` : '';
    if (p.combo >= 2) bump(s.combo);
    update();
  }

  // ---------------- luật + hiệu ứng từng chế độ
  const float = (s, text, good = true, where = s.scene) => {
    const fx = h('span', { class: ['ar-fx', good ? 'good' : 'bad'] }, text);
    where.append(fx);
    setTimeout(() => fx.remove(), 900);
  };
  const anim = (el, cls, ms = 600) => { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); setTimeout(() => el.classList.remove(cls), ms); };
  function hit(s, ok, dt, btn) {
    const p = s.p, o = other(s);
    if (mode === 'race') {
      const step = ok ? (p.combo >= 3 ? 2 : 1) : 0;
      p.pos = Math.max(0, Math.min(RACE_GOAL, p.pos + step));
      for (const x of sides) anim(x === s ? x.parts.mine.car : x.parts.theirs.car, ok ? (step > 1 ? 'turbo' : 'boost') : 'trip', 700);
      setTimeout(() => sfx(ok ? (step > 1 ? 'turbo' : 'step') : 'trip'), 90);
      if (ok && step > 1) float(s, 'Tăng tốc!');
      if (!ok) float(s, 'Vấp ngã!', false);
      if (p.pos >= RACE_GOAL) end(s.k);
    } else if (mode === 'battle') {
      if (ok) {
        const dmg = 10 + 5 * Math.min(2, p.combo - 1);
        o.p.hp = Math.max(0, o.p.hp - dmg);
        // Bên đánh: nhân vật mình lao tới; bên bị đánh: rung, đỏ lên.
        anim(s.parts.mine.body, 'lunge'); anim(s.parts.theirs.body, 'ouch');
        anim(o.parts.theirs.body, 'lunge'); anim(o.parts.mine.body, 'ouch');
        float(s, `−${dmg}`, true, s.parts.theirs.el); float(o, `−${dmg}`, false, o.parts.mine.el);
        anim(o.el, 'hurt', 400);
        setTimeout(() => sfx('hit'), 120);
        if (o.p.hp <= 0) end(s.k);
      } else {
        setTimeout(() => sfx('hurt'), 120);
        anim(s.parts.mine.body, 'ouch'); anim(o.parts.theirs.body, 'ouch');
        float(s, 'Trượt!', false, s.parts.mine.el);
      }
    } else if (mode === 'fish') {
      const sky = s.parts.sky;
      if (ok) {
        const size = Number(btn.dataset.size) || 1;
        const kg = size + (p.combo >= 3 ? 0.5 : 0);
        p.kg += kg; p.fish++;
        // Phao giật → cần vung lên → dây kéo con cá ra khỏi nước → bay vào xô
        btn.classList.remove('live'); btn.classList.add('caught'); btn.disabled = true;
        const r = btn.getBoundingClientRect(), w = s.parts.water.getBoundingClientRect(), pr = s.parts.pond.getBoundingClientRect();
        btn.style.setProperty('--up', `${-(r.top - pr.top) + 4}px`);
        btn.style.setProperty('--to', `${-(r.left - pr.left) + 6}px`);
        btn.style.setProperty('--line', `${r.top - w.top + 40}px`);
        anim(sky, 'reel', 1100);
        setTimeout(() => sfx('reel'), 100); setTimeout(() => sfx('splash'), 420);
        s.parts.water.append(h('i', { class: 'fs-splash', style: { left: `${r.left - w.left + r.width / 2}px`, top: `${r.top - w.top}px` } }));
        setTimeout(() => { btn.remove(); s.parts.water.querySelector('.fs-splash')?.remove(); }, 1100);
        setTimeout(() => { if (!over) { anim(sky, 'got', 500); float(s, `+${kg} kg`, true, s.parts.pond); } }, 950);
      } else {
        btn.classList.remove('live'); btn.classList.add('flee'); btn.disabled = true;
        anim(sky, 'miss', 700);
        setTimeout(() => sfx('flee'), 100);
        float(s, 'Cá thoát!', false, s.parts.pond);
      }
    } else if (mode === 'treasure') {
      if (ok) { setDigging(s, p.combo >= 3 ? 2 : 1); return 'dig'; }
    }
  }
  // Săn kho báu: trả lời đúng → các ô cỏ sáng lên, chọn ô để đào (chuột, chạm hoặc phím 3×3).
  function setDigging(s, n) {
    const p = s.p;
    p.digs = Math.min(n, GRID * GRID - p.dug.size);
    s.el.classList.toggle('digging', p.digs > 0);
    s.parts.cells.forEach((c, i) => { c.disabled = p.digs <= 0 || p.dug.has(i); });
    if (p.digs > 0) s.askEl.replaceChildren(h('span', { class: 'ar-q dig' }, p.digs > 1 ? `Đào ${p.digs} ô` : 'Đào 1 ô'));
    keys.label();
  }
  function dig(s, cell) {
    const p = s.p;
    if (over || paused || p.digs <= 0 || p.dug.has(cell)) return;
    const bomb = p.bombs.has(cell);
    p.dug.set(cell, bomb ? 'trap' : 'gold');
    const el = s.parts.cells[cell];
    const near = near8(cell).filter((x) => p.bombs.has(x)).length;
    el.className = `tr-cell dug ${bomb ? 'trap' : 'gold'}`;
    el.replaceChildren(holeArt(), bomb ? bombArt() : coinArt(), !bomb && near ? h('b', { class: 'tr-n' }, String(near)) : null);
    sfx(bomb ? 'bomb' : 'dig');
    if (!bomb) setTimeout(() => sfx('coin'), 130);
    update();
    const line = LINES.find((l) => l.every((x) => p.dug.get(x) === 'gold'));
    if (line) { setDigging(s, 0); line.forEach((x) => s.parts.cells[x].classList.add('line')); float(s, '3 ô thẳng hàng!'); end(s.k); return; }
    if (bomb) {
      setDigging(s, 0);
      float(s, 'Bùm!', false);
      anim(s.el, 'hurt', 400);
      if (turns) { next(s, 1000); return; }
      p.stunned = true; s.el.classList.add('stun');
      later(() => { s.el.classList.remove('stun'); p.stunned = false; next(s, 0); }, 2000);
      return;
    }
    setDigging(s, p.digs - 1);
    if (p.digs <= 0) next(s, 450);
  }
  /** Máy chọn ô: ưu tiên ô nằm trên hàng còn thắng được và đã có nhiều vàng. */
  function botCell(p) {
    const free = [...Array(GRID * GRID).keys()].filter((x) => !p.dug.has(x));
    const score = (c) => LINES.filter((l) => l.includes(c) && !l.some((x) => p.dug.get(x) === 'trap')).reduce((a, l) => a + 1 + 2 * l.filter((x) => p.dug.get(x) === 'gold').length, 0) + Math.random();
    return free.sort((a, b) => score(b) - score(a))[0];
  }

  // Sau mỗi câu: chơi cùng lúc thì hỏi tiếp bên đó; chơi lần lượt thì chuyển lượt cho người kia.
  function next(s, ms) {
    if (!turns) { later(() => ask(s), ms); return; }
    s.p.lock = true;
    later(() => {
      if (mode === 'fish' && P.every((p) => p.turns >= FISH_TURNS)) { end(P[0].kg === P[1].kg ? -1 : P[0].kg > P[1].kg ? 0 : 1); return; }
      cur = 1 - cur;
      setTurn();
      overlay.replaceChildren(h('div', { class: 'ar-turn' }, avatar(P[cur].color, 'happy'), h('strong', {}, `Lượt của ${P[cur].name}`)));
      overlay.classList.add('on');
      sfx('turn');
      later(() => { overlay.classList.remove('on'); overlay.replaceChildren(); ask(sides[cur]); }, 1000);
    }, ms);
  }
  function setTurn() {
    sides.forEach((x) => x.el.classList.toggle('idle', x.k !== cur));
    if (mode === 'fish') { const n = Math.min(FISH_TURNS, P[cur].turns + 1); mid.textContent = `Lượt ${n}/${FISH_TURNS}`; onProgress?.((P[0].turns + P[1].turns) / (2 * FISH_TURNS), `${P[0].kg}–${P[1].kg} kg`); }
  }

  function update() {
    for (const s of sides) {
      const me = s.p, op = other(s).p;
      if (mode === 'race') {
        const pct = (p) => `calc((100% - 56px) * ${p.pos / RACE_GOAL} + 4px)`;
        s.parts.mine.car.style.left = pct(me);
        s.parts.theirs.car.style.left = pct(op);
        s.stat.textContent = `${me.pos}/${RACE_GOAL}`;
      } else if (mode === 'battle') {
        for (const [part, p] of [[s.parts.mine, me], [s.parts.theirs, op]]) {
          part.fill.style.width = `${p.hp}%`;
          part.fill.classList.toggle('low', p.hp <= 30);
          part.num.textContent = String(p.hp);
        }
        s.stat.textContent = `${me.hp} máu`;
      } else if (mode === 'fish') {
        s.parts.vs.textContent = `${me.fish} con · đối thủ ${op.kg} kg`;
        s.stat.textContent = `${me.kg} kg`;
      } else if (mode === 'treasure') {
        s.parts.vs.textContent = `Đối thủ: ${gold(op)} ô vàng`;
        s.stat.textContent = `${gold(me)} ô vàng`;
      }
    }
    if (mode === 'race') onProgress?.(Math.max(P[0].pos, P[1].pos) / RACE_GOAL, `${P[0].pos}–${P[1].pos}`);
    if (mode === 'battle') onProgress?.(1 - Math.min(P[0].hp, P[1].hp) / 100, `${P[0].hp}–${P[1].hp}`);
    if (mode === 'treasure') onProgress?.(Math.max(gold(P[0]), gold(P[1])) / (GRID * GRID), `${gold(P[0])}–${gold(P[1])}`);
  }

  function tick() {
    clearInterval(timer);
    if (mode !== 'fish' || !started || turns) return;
    timer = setInterval(() => {
      left -= 1;
      mid.textContent = `${left}s`;
      mid.classList.toggle('low', left <= 10);
      onProgress?.(1 - left / FISH_SECONDS, `${left}s`);
      if (left <= 0) { clearInterval(timer); end(P[0].kg === P[1].kg ? -1 : P[0].kg > P[1].kg ? 0 : 1); }
    }, 1000);
  }

  function end(winner) {
    if (over) return;
    over = true;
    clearInterval(timer);
    timeouts.forEach(clearTimeout);
    keys.off();
    update();
    sides.forEach((s) => {
      btnsOf(s).forEach((b) => { b.disabled = true; });
      s.el.classList.toggle('win', s.k === winner);
      s.el.classList.toggle('lose', winner >= 0 && s.k !== winner);
    });
    // Màn thắng: nhân vật thắng nhảy lên, pháo giấy
    const title = winner < 0 ? 'Hòa!' : `${P[winner].name} thắng!`;
    overlay.replaceChildren(h('div', { class: 'ar-win' },
      winner >= 0 ? avatar(PLAYERS[winner].color, 'win', 'ar-winner') : h('span', { class: 'ar-draw' }, avatar(PLAYERS[0].color, 'happy'), avatar(PLAYERS[1].color, 'happy')),
      h('strong', {}, title)));
    overlay.classList.add('on');
    confetti(overlay);
    sfx('win');
    const [A, B] = [P[0].name, P[1].name];
    const lines = mode === 'race' ? [`${A} ${P[0].pos} – ${P[1].pos} ${B} (đích ${RACE_GOAL})`]
      : mode === 'battle' ? [`Máu còn: ${A} ${P[0].hp} – ${P[1].hp} ${B}`]
        : mode === 'fish' ? [`${A} ${P[0].kg} kg (${P[0].fish} con) – ${P[1].kg} kg (${P[1].fish} con) ${B}`]
          : [`${A} ${gold(P[0])} ô vàng, đào ${P[0].dug.size} ô – ${B} ${gold(P[1])} ô vàng, đào ${P[1].dug.size} ô`];
    setTimeout(() => onDone({ mode, winner, lines, title }), 2200);
  }

  // Máy (bên Đỏ khi chơi một mình): mỗi 3–6 giây trả lời một câu, đúng khoảng 2/3.
  function botLoop() {
    const s = sides[0], p = s.p;
    if (p.digs > 0) { later(() => { if (!paused) dig(s, botCell(p)); botLoop(); }, 700); return; }
    later(() => {
      if (!paused && started && !p.lock && !p.stunned) {
        const btns = btnsOf(s);
        const good = btns.find((b) => b.textContent === p.q.right);
        const bad = btns.filter((b) => b !== good);
        const pick = Math.random() < 0.68 || !bad.length ? good : bad[Math.floor(Math.random() * bad.length)];
        if (pick) answer(s, pick.textContent, pick);
      }
      botLoop();
    }, 3000 + Math.random() * 3000);
  }

  // Đếm ngược 3 – 2 – 1 rồi mới cho trả lời.
  function countdown() {
    const n = h('b', { class: 'ar-count' });
    overlay.replaceChildren(n);
    overlay.classList.add('on', 'count');
    let k = 3;
    const step = () => {
      if (over) return;
      n.textContent = k > 0 ? String(k) : 'Bắt đầu!';
      n.classList.remove('pop'); void n.offsetWidth; n.classList.add('pop');
      sfx(k > 0 ? 'count' : 'go');
      if (k-- > 0) later(step, 700);
      else later(() => { overlay.classList.remove('on', 'count'); overlay.replaceChildren(); started = true; tick(); if (solo) botLoop(); }, 600);
    };
    step();
  }

  mid.textContent = mode === 'fish' ? `${left}s` : ARENA_MODES.find((m) => m.id === mode)?.title || '';
  if (turns) { setTurn(); ask(sides[0]); } else sides.forEach(ask);
  update();
  countdown();

  return {
    el: root,
    destroy() { over = true; clearInterval(timer); timeouts.forEach(clearTimeout); keys.off(); },
    active: () => !over,
    pause() { if (over || paused) return; paused = true; clearInterval(timer); },
    resume() { if (!paused) return; paused = false; tick(); },
    snapshot: () => null,
  };
}
