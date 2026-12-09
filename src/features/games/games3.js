// Hai trò đối kháng kiểu khác: Đấu nối từ (词语接龙, theo lượt) và Truy tìm từ bí mật (猜词挑战, gợi ý lộ dần, ai đúng trước).

import { h, mount } from '../../ui/dom.js';
import { icon } from '../../ui/icons.js';
import { speak, stopSpeak } from '../../ui/speech.js';
import { shuffle } from '../../core/exercises.js';
import { cue, flashText, bump } from '../../ui/feedback.js';
import { describeChar } from '../../core/decomp.js';
import { normPinyin } from '../../core/ime.js';

const clean = (s) => String(s || '').replace(/（.*?）|\(.*?\)/g, '').trim();
const HAN = /^[㐀-鿿]+$/;
const PLAYERS = [{ name: 'Đỏ', cls: 'p1' }, { name: 'Xanh', cls: 'p2' }];

// ---------------------------------------------------------------- Đấu nối từ
/**
 * Dữ liệu nối từ: các từ ≥ 2 chữ, khóa theo chữ đầu và âm đầu (không thanh).
 * Từ tiếp theo hợp lệ khi bắt đầu bằng chữ cuối của từ trước, hoặc cùng âm với chữ đó (đồng âm, để chuỗi dễ nối hơn).
 * sylOf(hanzi) → mảng pinyin từng chữ. Hàm thuần (xuất ra để kiểm thử).
 */
export function chainIndex(cards, sylOf) {
  const words = [];
  const seen = new Set();
  for (const c of cards) {
    const hz = clean(c.hanzi);
    if ([...hz].length < 2 || !HAN.test(hz) || seen.has(hz)) continue;
    seen.add(hz);
    const py = sylOf(hz).map((p) => normPinyin(p).plain);
    words.push({ c, hz, first: hz[0], last: [...hz].at(-1), firstPy: py[0] || '', lastPy: py.at(-1) || '' });
  }
  const next = (w, used) => words.filter((x) => !used.has(x.hz) && x.hz !== w.hz && (x.first === w.last || (w.lastPy && x.firstPy === w.lastPy)));
  return { words, next };
}

/** 2 người (cùng máy, theo lượt) hoặc đấu với máy. Mỗi lượt 10 giây; sai / hết giờ thì đối thủ thắng ván. Ai thắng `target` ván trước thắng trận. */
export function chainGame({ cards, sylOf, onResult, onDone, onProgress, target = 3, perTurn = 10 }) {
  const root = h('div', { class: 'stack ch-game' });
  const idx = chainIndex(cards, sylOf);
  const starters = () => idx.words.filter((w) => idx.next(w, new Set([w.hz])).length >= 2);
  if (starters().length < 3) {
    mount(root, h('p', { class: 'notice' }, 'Chưa đủ từ để nối. Học thêm vài bài rồi quay lại nhé.'));
    setTimeout(() => onDone({ skipped: true }), 0);
    return { el: root, destroy() {} };
  }
  let vsBot = false;
  const P = PLAYERS.map((p) => ({ ...p, score: 0 }));
  let turn = 0, starter = 0, chain = [], used = new Set(), timer = null, botT = null, busy = false, longest = 0;

  const scoreEls = P.map((p) => h('b', { class: 'ch-score' }, '0'));
  const nameEls = P.map((p, k) => h('span', { class: ['ch-player', p.cls] }, h('span', { class: 'du-name' }, p.name), scoreEls[k]));
  const chainLen = h('b', {}, '0');
  const bar = h('div', { class: 'time-bar' }, h('span', { style: { width: '100%' } }));
  const turnEl = h('div', { class: 'ch-turn' });
  const wordEl = h('div', { class: 'ch-word' });
  const histEl = h('div', { class: 'ch-hist' });
  const grid = h('div', { class: 'ch-opts' });

  function choose() {
    mount(root,
      h('div', { class: 'ch-start glass' },
        h('div', { class: 'ch-demo han', lang: 'zh-CN' }, '学生', h('span', {}, '→'), '生活', h('span', {}, '→'), '活动'),
        h('div', { class: 'ch-modes' },
          h('button', { class: 'btn primary big', type: 'button', onclick: () => begin(false) }, icon('user'), '2 người'),
          h('button', { class: 'btn big', type: 'button', onclick: () => begin(true) }, icon('sparkle'), 'Đấu với máy'))));
  }
  function begin(bot) {
    vsBot = bot;
    if (bot) P[1].name = 'Máy';
    nameEls[1].firstChild.textContent = P[1].name;
    mount(root,
      h('div', { class: 'game-hud glass ch-hud' }, nameEls[0], h('span', { class: 'gh-stat' }, h('small', {}, 'Chuỗi'), chainLen), nameEls[1]),
      turnEl, bar, wordEl, grid, histEl);
    newRound();
  }

  function newRound() {
    const s = shuffle(starters(), Math.random)[0];
    chain = [s]; used = new Set([s.hz]);
    turn = starter; starter = 1 - starter;
    paintChain();
    onProgress?.(Math.max(...P.map((p) => p.score)) / target, `${P[0].score}–${P[1].score}`);
    startTurn();
  }
  const cur = () => chain.at(-1);
  function paintChain() {
    const w = cur();
    const chars = [...w.hz];
    wordEl.replaceChildren(
      h('div', { class: 'han ch-big', lang: 'zh-CN' }, chars.slice(0, -1).join(''), h('mark', {}, chars.at(-1))),
      h('div', { class: 'ch-py' }, w.c.pinyin),
      h('div', { class: 'ch-mean muted' }, w.c.meaning));
    chainLen.textContent = String(chain.length - 1);
    histEl.replaceChildren(...chain.slice(0, -1).slice(-8).map((x) => h('span', { class: 'ch-chip han' }, x.hz)));
  }

  function startTurn() {
    clearInterval(timer); clearTimeout(botT);
    busy = false;
    const valid = idx.next(cur(), used);
    if (!valid.length) {
      // Không còn từ nào nối được trong vốn từ: đổi sang từ mới, không ai mất điểm.
      flashText('Hết từ để nối · đổi từ mới');
      const s = shuffle(starters().filter((x) => !used.has(x.hz)), Math.random)[0] || shuffle(starters(), Math.random)[0];
      chain.push(s); used.add(s.hz); paintChain();
      return void setTimeout(startTurn, 900);
    }
    const p = P[turn];
    turnEl.className = `ch-turn ${p.cls}`;
    turnEl.textContent = vsBot && turn === 1 ? 'Máy đang nghĩ…' : `Lượt ${p.name}`;
    root.classList.toggle('t1', turn === 0); root.classList.toggle('t2', turn === 1);
    // 6 ô: 1–2 từ nối được + từ "bẫy" (có chữ đó nhưng không đứng đầu, hoặc từ bất kỳ).
    const right = shuffle(valid, Math.random).slice(0, Math.random() < 0.5 ? 2 : 1);
    const ok = new Set(valid.map((x) => x.hz));
    const last = cur().last;
    const pool = idx.words.filter((x) => !ok.has(x.hz) && !used.has(x.hz));
    const traps = shuffle(pool.filter((x) => x.hz.includes(last)), Math.random).slice(0, 2);
    const rest = shuffle(pool.filter((x) => !traps.includes(x)), Math.random).slice(0, 6 - right.length - traps.length);
    const opts = shuffle([...right, ...traps, ...rest], Math.random);
    const botTurn = vsBot && turn === 1;
    grid.replaceChildren(...opts.map((o) => h('button', {
      class: 'ch-opt', type: 'button', disabled: botTurn, dataset: { ok: ok.has(o.hz) ? '1' : '' },
      onclick: (e) => answer(o, ok.has(o.hz), e.currentTarget),
    }, h('span', { class: 'han', lang: 'zh-CN' }, o.hz), h('small', {}, o.c.pinyin))));
    // Đồng hồ
    const t0 = performance.now();
    const fill = bar.firstChild;
    fill.style.transition = 'none'; fill.style.width = '100%';
    bar.classList.remove('low');
    requestAnimationFrame(() => { fill.style.transition = `width ${perTurn}s linear`; fill.style.width = '0%'; });
    timer = setInterval(() => {
      const left = perTurn - (performance.now() - t0) / 1000;
      bar.classList.toggle('low', left < 3.5);
      if (left <= 0) { clearInterval(timer); lose('Hết giờ!'); }
    }, 100);
    if (botTurn) {
      // Máy: nối càng dài càng dễ bí.
      const chance = Math.max(0.5, 0.93 - (chain.length - 1) * 0.04);
      botT = setTimeout(() => {
        if (Math.random() < chance) {
          const pick = right[0];
          const btn = [...grid.children].find((b) => b.firstChild.textContent === pick.hz);
          answer(pick, true, btn);
        } else lose('Máy bí từ!');
      }, 1200 + Math.random() * 2600);
    }
  }

  function answer(o, good, btn) {
    if (busy) return;
    busy = true;
    clearInterval(timer); clearTimeout(botT);
    if (good) {
      btn?.classList.add('correct'); cue('good');
      if (!(vsBot && turn === 1)) onResult?.(o.c.id, true);
      speak(o.hz);
      chain.push(o); used.add(o.hz);
      longest = Math.max(longest, chain.length - 1);
      setTimeout(() => { paintChain(); turn = 1 - turn; startTurn(); }, 650);
    } else {
      btn?.classList.add('wrong');
      lose('Không nối được!');
    }
  }

  function lose(msg) {
    busy = true;
    clearInterval(timer); clearTimeout(botT);
    cue('bad');
    grid.querySelectorAll('button').forEach((b) => { b.disabled = true; if (b.dataset.ok) b.classList.add('correct'); });
    const winner = 1 - turn;
    P[winner].score++;
    scoreEls.forEach((el, k) => { el.textContent = String(P[k].score); });
    bump(scoreEls[winner]);
    flashText(`${msg} ${P[winner].name} +1`);
    turnEl.textContent = msg;
    setTimeout(() => {
      if (P[winner].score >= target) {
        onProgress?.(1, `${P[0].score}–${P[1].score}`);
        onDone({ scores: P.map((p) => p.score), names: P.map((p) => p.name), longest, vsBot });
      } else newRound();
    }, 1600);
  }

  choose();
  return { el: root, destroy() { clearInterval(timer); clearTimeout(botT); } };
}

// ---------------------------------------------------------------- Truy tìm từ bí mật
/** Gợi ý theo thứ tự khó → dễ: thành phần chữ, nghĩa, pinyin, âm thanh. Hàm thuần (trừ âm thanh). */
export function secretHints(card, decomp) {
  const hz = clean(card.hanzi);
  const chars = [...hz];
  const d = decomp ? describeChar(chars[0], decomp) : null;
  const parts = d?.parts?.filter((p) => [...p.ch].length === 1).map((p) => (p.name ? `${p.ch} (${p.name})` : p.ch)) || [];
  const shape = d?.radical ? `Bộ ${d.radical.ch}${d.radical.name ? ` (${d.radical.name})` : ''}` : parts.length ? `Gồm ${parts.join(' + ')}` : d?.struct ? `Chữ đầu ${d.struct}` : `Âm đầu "${normPinyin(card.pinyin).plain.slice(0, 1)}…"`;
  return [
    { kind: 'shape', text: `${chars.length} chữ · ${shape}` },
    { kind: 'meaning', text: card.meaning },
    { kind: 'pinyin', text: card.pinyin },
    { kind: 'audio', text: 'Nghe' },
  ];
}

/** Chia đôi màn hình như Đấu trường; gợi ý lộ dần mỗi `step` giây. Đúng: điểm = 4 − số gợi ý đã lộ + 1; sai: −1 và khóa lượt từ đó. */
export function secretGame({ cards, pool, decomp, onResult, onDone, onProgress, rounds = 8, step = 5 }) {
  const root = h('div', { class: 'duel secret' });
  const qs = cards.slice(0, rounds);
  const P = PLAYERS.map((p) => ({ ...p, score: 0 }));
  let i = 0, level = 0, locked = false, tick = null;
  const sides = P.map((p) => {
    const scoreEl = h('b', { class: 'du-score' }, '0');
    const askEl = h('div', { class: 'du-ask sc-hints' });
    const opts = h('div', { class: 'du-opts sc-opts' });
    const el = h('div', { class: ['du-side', p.cls] }, h('div', { class: 'du-head' }, h('span', { class: 'du-name' }, p.name), h('span', { class: 'sc-worth' }), scoreEl), askEl, opts);
    return { p, el, scoreEl, askEl, opts, out: false };
  });
  const mid = h('div', { class: 'du-mid' });
  mount(root, sides[0].el, mid, sides[1].el);
  let hints = [];

  const radOf = (c) => decomp?.[[...clean(c.hanzi)][0]]?.r || null;
  function next() {
    clearInterval(tick);
    onProgress?.(i / qs.length, `${Math.min(i + 1, qs.length)}/${qs.length}`);
    if (i >= qs.length) { stopSpeak(); onDone({ scores: P.map((p) => p.score), total: qs.length }); return; }
    locked = false; level = 0;
    const c = qs[i];
    hints = secretHints(c, decomp);
    const len = [...clean(c.hanzi)].length;
    // Phương án nhiễu: ưu tiên cùng bộ, cùng số chữ để gợi ý đầu chưa đủ đoán.
    const others = pool.filter((x) => x.id !== c.id && clean(x.hanzi) !== clean(c.hanzi) && HAN.test(clean(x.hanzi)));
    const r = radOf(c);
    const sameLen = (x) => [...clean(x.hanzi)].length === len;
    const near = [...shuffle(others.filter((x) => sameLen(x) && r && radOf(x) === r), Math.random), ...shuffle(others.filter(sameLen), Math.random)];
    const picks = [...new Map([...near, ...shuffle(others, Math.random)].map((x) => [clean(x.hanzi), x])).values()].slice(0, 5);
    const opts = shuffle([c, ...picks], Math.random);
    mid.textContent = `Từ ${i + 1}/${qs.length}`;
    for (const s of sides) {
      s.out = false;
      s.el.classList.remove('out');
      s.opts.replaceChildren(...opts.map((o) => h('button', { class: 'du-opt han', type: 'button', onclick: (e) => answer(s, o, e.currentTarget) }, clean(o.hanzi))));
    }
    paintHints();
    tick = setInterval(() => {
      if (locked) return;
      if (level < hints.length - 1) { level++; paintHints(); } else { clearInterval(tick); reveal(); }
    }, step * 1000);
  }
  const worth = () => hints.length - level;
  function paintHints() {
    const c = qs[i];
    for (const s of sides) {
      s.askEl.replaceChildren(...hints.slice(0, level + 1).map((x, k) => (x.kind === 'audio'
        ? h('button', { class: 'chip opt sc-hint', type: 'button', onclick: () => speak(clean(c.hanzi)) }, icon('speaker'), 'Nghe')
        : h('span', { class: ['sc-hint', x.kind === 'pinyin' ? 'py' : '', k === level ? 'new' : ''] }, x.text))));
      s.el.querySelector('.sc-worth').textContent = `+${worth()}`;
    }
    if (hints[level]?.kind === 'audio') speak(clean(c.hanzi));
  }
  function answer(s, o, btn) {
    if (locked || s.out || btn.disabled) return;
    const c = qs[i];
    if (o.id === c.id || clean(o.hanzi) === clean(c.hanzi)) {
      locked = true; clearInterval(tick);
      s.p.score += worth();
      btn.classList.add('correct'); cue('good'); bump(s.scoreEl);
      onResult?.(c.id, level <= 1);
      s.el.classList.add('win'); setTimeout(() => s.el.classList.remove('win'), 800);
      sides.forEach((x) => { x.scoreEl.textContent = String(x.p.score); });
      speak(clean(c.hanzi));
      setTimeout(() => { i++; next(); }, 1300);
    } else {
      // Sai: trừ 1 điểm và mất quyền đoán từ này; đối thủ tiếp tục.
      btn.classList.add('wrong'); cue('bad');
      s.p.score = Math.max(0, s.p.score - 1);
      s.out = true; s.el.classList.add('out');
      s.opts.querySelectorAll('button').forEach((b) => { b.disabled = true; });
      sides.forEach((x) => { x.scoreEl.textContent = String(x.p.score); });
      if (sides.every((x) => x.out)) reveal();
    }
  }
  function reveal() {
    if (locked) return;
    locked = true; clearInterval(tick);
    const c = qs[i];
    for (const s of sides) s.opts.querySelectorAll('button').forEach((b) => { b.disabled = true; if (b.textContent === clean(c.hanzi)) b.classList.add('correct'); });
    setTimeout(() => { i++; next(); }, 1600);
  }
  next();
  return { el: root, destroy() { clearInterval(tick); } };
}
