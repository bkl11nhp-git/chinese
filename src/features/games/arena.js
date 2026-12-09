// Đấu trường tiếng Trung: 2 người trên một máy, chia đôi màn hình. Mỗi bên có dòng câu hỏi riêng (ai nhanh làm được nhiều),
// luật thắng theo chế độ: Đua tốc độ, Đại chiến, Câu cá, Săn kho báu.
// Máy tính: mỗi người một nửa bàn phím (Đỏ: Q W / A S, Xanh: I O / K L), phím hiện ngay trên ô đáp án.

import { h, mount } from '../../ui/dom.js';
import { icon } from '../../ui/icons.js';
import { shuffle, distractors } from '../../core/exercises.js';
import { cue, bump } from '../../ui/feedback.js';

export const ARENA_MODES = [
  { id: 'race', title: 'Đua tốc độ', sub: 'Ai về đích trước?', icon: 'bolt', tone: 'orange' },
  { id: 'battle', title: 'Đại chiến', sub: 'Đánh bại đối thủ.', icon: 'swords', tone: 'red' },
  { id: 'fish', title: 'Câu cá', sub: 'Ai thu hoạch nhiều hơn?', icon: 'fish', tone: 'blue' },
  { id: 'treasure', title: 'Săn kho báu', sub: 'Ai tìm được trước?', icon: 'chest', tone: 'gold' },
];

const clean = (s) => String(s || '').replace(/（.*?）|\(.*?\)/g, '').trim();
const PLAYERS = [{ name: 'Đỏ', cls: 'p1' }, { name: 'Xanh', cls: 'p2' }];

/** Phím cho mỗi bên theo vị trí ô (lưới 2 cột hoặc 3 cột). */
const KEYS = {
  2: [['KeyQ', 'KeyW', 'KeyA', 'KeyS'], ['KeyI', 'KeyO', 'KeyK', 'KeyL']],
  3: [['KeyQ', 'KeyW', 'KeyE', 'KeyA', 'KeyS', 'KeyD'], ['KeyU', 'KeyI', 'KeyO', 'KeyJ', 'KeyK', 'KeyL']],
};
const keyLabel = (code) => code.replace('Key', '');

/**
 * Bàn phím cho trò chia đôi màn hình: optsOf(k) → các nút đáp án của bên k (theo thứ tự trên lưới).
 * Gắn nhãn phím lên nút (chỉ hiện trên máy có chuột), trả về hàm gỡ.
 */
export function duelKeys(optsOf, cols = 2) {
  const map = KEYS[cols];
  const label = () => [0, 1].forEach((k) => optsOf(k).forEach((b, i) => { if (map[k][i]) b.dataset.key = keyLabel(map[k][i]); }));
  const onKey = (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) return;
    for (const k of [0, 1]) {
      const i = map[k].indexOf(e.code);
      if (i < 0) continue;
      const b = optsOf(k)[i];
      if (b && !b.disabled) { e.preventDefault(); b.click(); }
      return;
    }
  };
  document.addEventListener('keydown', onKey);
  return { label, off: () => document.removeEventListener('keydown', onKey) };
}

const RACE_GOAL = 12;
const FISH_SECONDS = 90;
const GRID = 4;

/** Một trận đấu trường. Trả về { el, destroy, pause, resume, active }. */
export function arenaGame({ mode, cards, pool, onDone, onProgress }) {
  const root = h('div', { class: ['duel', 'arena', `ar-${mode}`] });
  // Bỏ từ chỉ là chú thích ngữ pháp "(bổ ngữ…)" hoặc có nhiều cách đọc: không hợp làm câu hỏi nhanh.
  const usable = (c) => clean(c.hanzi) && c.meaning && c.pinyin && !/^\(/.test(c.meaning) && !/\//.test(c.pinyin);
  const deck = cards.filter(usable);
  pool = pool.filter(usable);
  const P = PLAYERS.map((p) => ({ ...p, combo: 0, pos: 0, hp: 100, kg: 0, fish: [], dug: new Map(), coins: 0, i: 0, lock: false, t0: 0, q: null }));
  let over = false, paused = false, timer = null, left = FISH_SECONDS;
  const timeouts = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timeouts.delete(t); if (!over) fn(); }, ms); timeouts.add(t); };

  // Kho báu: mỗi bên một bản đồ 4×4, 1 kho báu, 3 túi xu, 2 bẫy.
  for (const p of P) {
    const cells = shuffle([...Array(GRID * GRID).keys()], Math.random);
    p.treasure = cells[0];
    p.coinsAt = new Set(cells.slice(1, 4));
    p.trapsAt = new Set(cells.slice(4, 6));
  }

  const sides = P.map((p, k) => {
    const stat = h('span', { class: 'ar-stat' });
    const scene = h('div', { class: 'ar-scene' });
    const askEl = h('div', { class: 'du-ask ar-ask' });
    const opts = h('div', { class: 'du-opts ar-opts' });
    const el = h('div', { class: ['du-side', p.cls] }, h('div', { class: 'du-head' }, h('span', { class: 'du-name' }, p.name), h('span', { class: 'du-combo' }), stat), scene, askEl, opts);
    return { k, p, el, stat, scene, askEl, opts, combo: el.querySelector('.du-combo') };
  });
  const mid = h('div', { class: 'du-mid' });
  mount(root, sides[0].el, mid, sides[1].el);
  const keys = duelKeys((k) => [...sides[k].opts.children], 2);
  const other = (s) => sides[1 - s.k];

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
    s.askEl.replaceChildren(kind === 'hanzi' ? h('span', { class: 'han ar-big', lang: 'zh-CN' }, clean(c.hanzi)) : h('span', { class: kind === 'pinyin' ? 'py' : '' }, kind === 'pinyin' ? c.pinyin : c.meaning));
    s.opts.classList.toggle('mean', key === 'meaning');
    s.opts.replaceChildren(...shuffle([right, ...wrong], Math.random).map((o) => h('button', {
      class: ['du-opt', key === 'hanzi' ? 'han' : 'ar-mean'], type: 'button', onclick: (e) => answer(s, o, e.currentTarget),
    }, o)));
    keys.label();
    p.lock = false;
  }

  function answer(s, o, btn) {
    const p = s.p;
    if (over || paused || p.lock) return;
    p.lock = true;
    const dt = (performance.now() - p.t0) / 1000;
    if (o === p.q.right) {
      p.combo++;
      btn.classList.add('correct'); cue('good');
      hit(s, true, dt);
      later(() => ask(s), 320);
    } else {
      p.combo = 0;
      btn.classList.add('wrong'); cue('bad');
      s.opts.querySelectorAll('button').forEach((b) => { if (b.textContent === p.q.right) b.classList.add('correct'); });
      hit(s, false, dt);
      later(() => ask(s), 900);
    }
    s.combo.textContent = p.combo >= 2 ? `🔥${p.combo}` : '';
    paint();
  }

  // ---------------- luật từng chế độ
  function hit(s, ok, dt) {
    const p = s.p, o = other(s).p;
    if (mode === 'race') {
      p.pos = ok ? Math.min(RACE_GOAL, p.pos + (p.combo >= 3 ? 2 : 1)) : Math.max(0, p.pos - 1);
      if (p.pos >= RACE_GOAL) end(s.k);
    } else if (mode === 'battle') {
      if (ok) {
        const dmg = 10 + 5 * Math.min(2, p.combo - 1);
        o.hp = Math.max(0, o.hp - dmg);
        flash(other(s), `−${dmg}`);
        if (o.hp <= 0) end(s.k);
      } else {
        p.hp = Math.max(0, p.hp - 5);
        flash(s, '−5');
        if (p.hp <= 0) end(1 - s.k);
      }
    } else if (mode === 'fish') {
      if (ok) {
        // Trả lời càng nhanh, cá càng to; chuỗi đúng từ 3 câu được thêm 0,5 kg.
        const size = dt < 2.5 ? 3 : dt < 5 ? 2 : 1;
        const kg = size + (p.combo >= 3 ? 0.5 : 0);
        p.kg += kg; p.fish.push(size);
        flash(s, `+${kg} kg`, true);
      } else flash(s, 'Cá thoát!');
    } else if (mode === 'treasure') {
      if (ok) {
        for (let n = p.combo >= 3 ? 2 : 1; n > 0 && !over; n--) dig(s);
      }
    }
  }
  // Đào một ô: ô đã đào hiện độ "nóng" (càng gần kho báu càng đỏ). Máy dò chọn ô tiếp theo, đôi khi theo độ nóng.
  const dist = (a, b) => Math.abs((a % GRID) - (b % GRID)) + Math.abs(Math.floor(a / GRID) - Math.floor(b / GRID));
  function dig(s) {
    const p = s.p;
    const free = [...Array(GRID * GRID).keys()].filter((x) => !p.dug.has(x));
    const fits = free.filter((x) => [...p.dug].every(([cell]) => dist(cell, x) === dist(cell, p.treasure)));
    const cell = p.dug.size && Math.random() < 0.35 && fits.length ? shuffle(fits, Math.random)[0] : shuffle(free, Math.random)[0];
    const what = cell === p.treasure ? 'gold' : p.coinsAt.has(cell) ? 'coin' : p.trapsAt.has(cell) ? 'trap' : 'empty';
    p.dug.set(cell, what);
    if (what === 'gold') { paint(); end(s.k); return; }
    if (what === 'coin') { p.coins++; flash(s, '+1 xu', true); }
    if (what === 'trap') {
      // Dính bẫy: đứng yên 2 giây.
      flash(s, 'Dính bẫy!');
      p.lock = true;
      s.el.classList.add('stun');
      later(() => { s.el.classList.remove('stun'); ask(s); }, 2000);
    }
  }
  function flash(s, text, good = false) {
    const fx = h('span', { class: ['ar-fx', good ? 'good' : 'bad'] }, text);
    s.scene.append(fx);
    s.el.classList.remove('hurt'); void s.el.offsetWidth;
    if (!good && mode === 'battle') s.el.classList.add('hurt');
    later(() => fx.remove(), 800);
  }

  // ---------------- vẽ cảnh
  function paint() {
    for (const s of sides) {
      const me = s.p, op = other(s).p;
      if (mode === 'race') {
        const lane = (p, mine) => h('div', { class: ['ar-lane', p.cls, mine ? 'me' : ''] },
          h('span', { class: 'ar-runner', style: { left: `calc(${(p.pos / RACE_GOAL) * 100}% - ${(p.pos / RACE_GOAL) * 26}px)` } }, icon('bolt')),
          h('span', { class: 'ar-goal' }, icon('flag')));
        s.scene.replaceChildren(lane(me, true), lane(op, false), ...[...s.scene.querySelectorAll('.ar-fx')]);
        s.stat.textContent = `${me.pos}/${RACE_GOAL}`;
      } else if (mode === 'battle') {
        const bar = (p, label) => h('div', { class: ['ar-hp', p.cls] }, h('small', {}, label), h('div', { class: 'ar-hp-bar' }, h('span', { style: { width: `${p.hp}%` } })), h('b', {}, String(p.hp)));
        s.scene.replaceChildren(bar(me, 'Bạn'), bar(op, 'Đối thủ'), ...[...s.scene.querySelectorAll('.ar-fx')]);
        s.stat.textContent = '';
      } else if (mode === 'fish') {
        s.scene.replaceChildren(
          h('div', { class: 'ar-pond' }, me.fish.slice(-10).map((z) => h('span', { class: `ar-fish z${z}` }, icon('fish')))),
          h('div', { class: 'ar-vs' }, `Đối thủ: ${op.kg} kg`), ...[...s.scene.querySelectorAll('.ar-fx')]);
        s.stat.textContent = `${me.kg} kg`;
      } else if (mode === 'treasure') {
        s.scene.replaceChildren(
          h('div', { class: 'ar-map' }, [...Array(GRID * GRID).keys()].map((x) => {
            const w = me.dug.get(x);
            const heat = w && w !== 'gold' ? Math.max(0, 4 - dist(x, me.treasure)) : 0;
            return h('span', { class: ['ar-cell', w || '', w ? `h${heat}` : ''] }, w === 'gold' ? icon('chest') : w === 'coin' ? '●' : w === 'trap' ? '✕' : '');
          })),
          h('div', { class: 'ar-vs' }, `Đối thủ đã đào ${op.dug.size} ô`), ...[...s.scene.querySelectorAll('.ar-fx')]);
        s.stat.textContent = `${me.coins} xu`;
      }
    }
    if (mode === 'race') onProgress?.(Math.max(P[0].pos, P[1].pos) / RACE_GOAL, `${P[0].pos}–${P[1].pos}`);
    if (mode === 'battle') onProgress?.(1 - Math.min(P[0].hp, P[1].hp) / 100, '');
    if (mode === 'treasure') onProgress?.(Math.max(P[0].dug.size, P[1].dug.size) / (GRID * GRID), '');
  }

  function tick() {
    clearInterval(timer);
    if (mode !== 'fish') return;
    timer = setInterval(() => {
      left -= 1;
      mid.textContent = `${left}s`;
      onProgress?.(1 - left / FISH_SECONDS, `${left}s`);
      if (left <= 0) {
        clearInterval(timer);
        end(P[0].kg === P[1].kg ? -1 : P[0].kg > P[1].kg ? 0 : 1);
      }
    }, 1000);
  }

  function end(winner) {
    if (over) return;
    over = true;
    clearInterval(timer);
    timeouts.forEach(clearTimeout);
    keys.off();
    sides.forEach((s) => { s.opts.querySelectorAll('button').forEach((b) => { b.disabled = true; }); s.el.classList.toggle('win', s.k === winner); });
    paint();
    const lines = mode === 'race' ? [`Đỏ ${P[0].pos} – ${P[1].pos} Xanh (đích ${RACE_GOAL})`]
      : mode === 'battle' ? [`Máu còn: Đỏ ${P[0].hp} – ${P[1].hp} Xanh`]
        : mode === 'fish' ? [`Đỏ ${P[0].kg} kg (${P[0].fish.length} con) – ${P[1].kg} kg (${P[1].fish.length} con) Xanh`]
          : [`Đỏ đào ${P[0].dug.size} ô, ${P[0].coins} xu – Xanh đào ${P[1].dug.size} ô, ${P[1].coins} xu`];
    setTimeout(() => onDone({ mode, winner, lines }), 1200);
  }

  mid.textContent = mode === 'fish' ? `${left}s` : ARENA_MODES.find((m) => m.id === mode)?.title || '';
  sides.forEach(ask);
  paint();
  tick();

  return {
    el: root,
    destroy() { over = true; clearInterval(timer); timeouts.forEach(clearTimeout); keys.off(); },
    active: () => !over,
    pause() { if (over || paused) return; paused = true; clearInterval(timer); },
    resume() { if (!paused) return; paused = false; tick(); },
    snapshot: () => null,
  };
}
