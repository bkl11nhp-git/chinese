// Hai trò đối kháng kiểu khác: Đấu nối từ (词语接龙, theo lượt) và Truy tìm từ bí mật (猜词挑战, gợi ý lộ dần, ai đúng trước).

import { h, mount } from '../../ui/dom.js';
import { icon } from '../../ui/icons.js';
import { speak, stopSpeak } from '../../ui/speech.js';
import { shuffle } from '../../core/exercises.js';
import { cue, flashText, bump } from '../../ui/feedback.js';
import { describeChar } from '../../core/decomp.js';
import { normPinyin, normQuery } from '../../core/ime.js';
import { duelKeys } from './arena.js';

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
    if (py.at(-1) === 'r') continue; // 这儿, 点儿…: âm cuốn lưỡi, không từ nào nối tiếp được
    words.push({ c, hz, first: hz[0], last: [...hz].at(-1), firstPy: py[0] || '', lastPy: py.at(-1) || '' });
  }
  const next = (w, used) => words.filter((x) => !used.has(x.hz) && x.hz !== w.hz && (x.first === w.last || (w.lastPy && x.firstPy === w.lastPy)));
  return { words, next };
}

/**
 * Đấu nối từ: 2 người cùng máy (theo lượt) hoặc đấu với máy. Gõ từ (chữ Hán hoặc pinyin) hoặc mở Gợi ý để chọn.
 * Sai / hết giờ thì đối thủ thắng ván; ai thắng `target` ván trước thắng trận.
 * Trả về { el, destroy, pause, resume, active, snapshot } để thoát giữa chừng rồi chơi tiếp.
 */
export function chainGame({ cards, sylOf, onResult, onDone, onProgress, saved = null }) {
  const root = h('div', { class: 'stack ch-game' });
  const idx = chainIndex(cards, sylOf);
  const byHz = new Map(idx.words.map((w) => [w.hz, w]));
  const starters = () => idx.words.filter((w) => idx.next(w, new Set([w.hz])).length >= 2);
  if (starters().length < 3) {
    mount(root, h('p', { class: 'notice' }, 'Chưa đủ từ để nối. Học thêm vài bài rồi quay lại nhé.'));
    setTimeout(() => onDone({ skipped: true }), 0);
    return { el: root, destroy() {} };
  }
  const opt = { vsBot: false, perTurn: 15, target: 3 };
  const P = PLAYERS.map((p) => ({ ...p, score: 0 }));
  let turn = 0, starter = 0, chain = [], used = new Set(), timer = null, botT = null, busy = false, longest = 0;
  let left = 0, playing = false, paused = false, botTurnNow = false;

  const scoreEls = P.map(() => h('b', { class: 'ch-score' }, '0'));
  const nameEls = P.map((p, k) => h('span', { class: ['ch-player', p.cls] }, h('span', { class: 'du-name' }, p.name), scoreEls[k]));
  const chainLen = h('b', {}, '0');
  const bar = h('div', { class: 'time-bar ch-bar' }, h('span', { style: { width: '100%' } }));
  const secEl = h('b', { class: 'ch-sec' });
  const turnEl = h('div', { class: 'ch-turn' });
  const wordEl = h('div', { class: 'ch-word' });
  const histEl = h('div', { class: 'ch-hist' });
  const input = h('input', { type: 'text', class: 'ch-input han', lang: 'zh-CN', autocomplete: 'off', autocapitalize: 'off', spellcheck: false, enterkeyhint: 'send', 'aria-label': 'Từ nối tiếp' });
  const sendBtn = h('button', { class: 'btn primary ch-send', type: 'button', 'aria-label': 'Nối', onclick: () => submit() }, icon('check'));
  const hintBtn = h('button', { class: 'chip opt ch-hint', type: 'button', onclick: () => showOpts() }, icon('eye'), 'Gợi ý');
  const msgEl = h('div', { class: 'ch-msg', 'aria-live': 'polite' });
  const grid = h('div', { class: 'ch-opts hidden' });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });

  // ---------------- màn bắt đầu
  function choose() {
    const seg = (key, items) => h('div', { class: 'seg seg-fit ch-seg', role: 'radiogroup' }, items.map(([v, label]) => h('button', {
      class: ['seg-btn', opt[key] === v ? 'on' : ''], type: 'button', role: 'radio', 'aria-checked': String(opt[key] === v),
      onclick: (e) => { opt[key] = v; e.currentTarget.parentElement.querySelectorAll('.seg-btn').forEach((b) => { const on = b === e.currentTarget; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); }); },
    }, label)));
    const who = (bot, ic, label, sub) => h('button', {
      class: ['ch-who', opt.vsBot === bot ? 'on' : ''], type: 'button', 'aria-pressed': String(opt.vsBot === bot),
      onclick: (e) => { opt.vsBot = bot; root.querySelectorAll('.ch-who').forEach((b) => { const on = b === e.currentTarget; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }); },
    }, h('span', { class: 'ch-who-ic' }, icon(ic)), h('strong', {}, label), h('small', {}, sub));
    mount(root, h('div', { class: 'ch-start' },
      h('div', { class: 'ch-hero glass' },
        h('span', { class: 'ch-hero-ic' }, icon('link')),
        h('h2', {}, 'Đấu nối từ'),
        h('div', { class: 'ch-demo han', lang: 'zh-CN' },
          h('span', {}, '学', h('mark', {}, '生')), h('i', {}, '→'), h('span', {}, h('mark', {}, '生'), h('mark', { class: 'b' }, '活')), h('i', {}, '→'), h('span', {}, h('mark', { class: 'b' }, '活'), '动'))),
      h('div', { class: 'ch-who-row' }, who(false, 'user', '2 người', 'Cùng một máy'), who(true, 'sparkle', 'Đấu với máy', 'Máy chơi bên Xanh')),
      h('div', { class: 'ch-opt-row' }, h('span', {}, 'Mỗi lượt'), seg('perTurn', [[10, '10 giây'], [15, '15 giây'], [20, '20 giây']])),
      h('div', { class: 'ch-opt-row' }, h('span', {}, 'Thắng'), seg('target', [[3, '3 ván'], [5, '5 ván']])),
      h('button', { class: 'btn primary big block', type: 'button', onclick: () => begin() }, icon('play'), 'Bắt đầu')));
  }
  function layout() {
    nameEls[1].firstChild.textContent = P[1].name;
    mount(root,
      h('div', { class: 'game-hud glass ch-hud' }, nameEls[0], h('span', { class: 'gh-stat' }, h('small', {}, 'Chuỗi'), chainLen), nameEls[1]),
      h('div', { class: 'ch-top' }, turnEl, secEl), bar, wordEl,
      h('div', { class: 'ch-type' }, input, sendBtn),
      h('div', { class: 'ch-under' }, msgEl, hintBtn),
      grid, histEl);
  }
  function begin() {
    P[1].name = opt.vsBot ? 'Máy' : 'Xanh';
    layout();
    playing = true;
    newRound();
  }

  function newRound() {
    const s = shuffle(starters(), Math.random)[0];
    chain = [s]; used = new Set([s.hz]);
    turn = starter; starter = 1 - starter;
    paintChain();
    progress();
    startTurn();
  }
  const progress = () => onProgress?.(Math.max(...P.map((p) => p.score)) / opt.target, `${P[0].score}–${P[1].score}`);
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
    scoreEls.forEach((el, k) => { el.textContent = String(P[k].score); });
  }

  let valid = [];
  function startTurn() {
    clearInterval(timer); clearTimeout(botT);
    busy = false;
    valid = idx.next(cur(), used);
    if (!valid.length) {
      // Không còn từ nào nối được trong vốn từ: đổi sang từ mới, không ai mất điểm.
      flashText('Hết từ để nối · đổi từ mới');
      const s = shuffle(starters().filter((x) => !used.has(x.hz)), Math.random)[0] || shuffle(starters(), Math.random)[0];
      chain.push(s); used.add(s.hz); paintChain();
      return void setTimeout(startTurn, 900);
    }
    const p = P[turn];
    botTurnNow = opt.vsBot && turn === 1;
    turnEl.className = `ch-turn ${p.cls}`;
    turnEl.textContent = botTurnNow ? 'Máy đang nghĩ…' : `Lượt ${p.name}`;
    root.classList.toggle('t1', turn === 0); root.classList.toggle('t2', turn === 1);
    input.value = ''; input.placeholder = `${cur().last}…`;
    input.disabled = botTurnNow; sendBtn.disabled = botTurnNow; hintBtn.disabled = botTurnNow;
    msgEl.textContent = '';
    grid.classList.add('hidden'); grid.replaceChildren();
    left = opt.perTurn;
    run();
    if (botTurnNow) planBot(); else if (!matchMedia('(pointer: coarse)').matches) input.focus();
  }
  // Đồng hồ: đếm theo từng 0,1 giây để tạm dừng / chạy tiếp được.
  function run() {
    clearInterval(timer);
    const paint = () => {
      bar.firstChild.style.width = `${Math.max(0, (left / opt.perTurn) * 100)}%`;
      bar.classList.toggle('low', left < 3.5);
      secEl.textContent = `${Math.ceil(Math.max(0, left))}s`;
    };
    paint();
    timer = setInterval(() => {
      left -= 0.1; paint();
      if (left <= 0) { clearInterval(timer); lose('Hết giờ!'); }
    }, 100);
  }
  function planBot() {
    // Máy: nối càng dài càng dễ bí.
    const chance = Math.max(0.5, 0.93 - (chain.length - 1) * 0.04);
    botT = setTimeout(() => {
      if (Math.random() < chance) {
        const pick = shuffle(valid, Math.random)[0];
        input.value = pick.hz;
        accept(pick);
      } else lose('Máy bí từ!');
    }, 1500 + Math.random() * Math.min(5000, opt.perTurn * 300));
  }

  // 6 ô: 1–2 từ nối được + từ "bẫy" (có chữ đó nhưng không đứng đầu) + từ bất kỳ.
  function showOpts() {
    if (busy || botTurnNow || !grid.classList.contains('hidden')) return;
    const right = shuffle(valid, Math.random).slice(0, Math.random() < 0.5 ? 2 : 1);
    const ok = new Set(valid.map((x) => x.hz));
    const pool = idx.words.filter((x) => !ok.has(x.hz) && !used.has(x.hz));
    const traps = shuffle(pool.filter((x) => x.hz.includes(cur().last)), Math.random).slice(0, 2);
    const rest = shuffle(pool.filter((x) => !traps.includes(x)), Math.random).slice(0, 6 - right.length - traps.length);
    grid.replaceChildren(...shuffle([...right, ...traps, ...rest], Math.random).map((o) => h('button', {
      class: 'ch-opt', type: 'button', dataset: { ok: ok.has(o.hz) ? '1' : '' },
      onclick: (e) => (ok.has(o.hz) ? accept(o, e.currentTarget) : wrong(e.currentTarget)),
    }, h('span', { class: 'han', lang: 'zh-CN' }, o.hz), h('small', {}, o.c.pinyin))));
    grid.classList.remove('hidden');
  }

  const say = (t, bad = true) => { msgEl.textContent = t; msgEl.classList.toggle('bad', bad); input.classList.remove('shake'); void input.offsetWidth; input.classList.add('shake'); };
  // Gõ: chữ Hán, hoặc pinyin (không cần dấu) của một từ nối được.
  function submit() {
    if (busy || botTurnNow) return;
    const raw = input.value.trim();
    if (!raw) return;
    let w = null;
    if ([...raw].some((ch) => /[㐀-鿿]/.test(ch))) w = byHz.get(raw.replace(/[^㐀-鿿]/g, '')) || null;
    else {
      const q = normQuery(raw).replace(/\d/g, '');
      w = valid.find((x) => normPinyin(x.c.pinyin).plain === q) || idx.words.find((x) => normPinyin(x.c.pinyin).plain === q) || null;
    }
    if (!w) return say('Chưa có trong vốn từ');
    if (used.has(w.hz)) return say('Từ này dùng rồi');
    if (!valid.includes(w)) return wrong(null, w);
    accept(w);
  }
  function accept(w, btn = null) {
    if (busy) return;
    busy = true;
    clearInterval(timer); clearTimeout(botT);
    btn?.classList.add('correct'); cue('good');
    input.value = w.hz;
    if (!botTurnNow) onResult?.(w.c.id, grid.classList.contains('hidden'));
    speak(w.hz);
    chain.push(w); used.add(w.hz);
    longest = Math.max(longest, chain.length - 1);
    setTimeout(() => { if (!playing) return; paintChain(); turn = 1 - turn; startTurn(); }, 700);
  }
  function wrong(btn, w = null) {
    btn?.classList.add('wrong');
    lose(w ? `${w.hz} không nối được!` : 'Không nối được!');
  }

  function lose(msg) {
    busy = true;
    clearInterval(timer); clearTimeout(botT);
    cue('bad');
    input.disabled = true; sendBtn.disabled = true; hintBtn.disabled = true;
    // Cho xem các từ nối được (tối đa 3) để học.
    const show = valid.slice(0, 3).map((x) => x.hz).join('、');
    msgEl.textContent = show ? `Có thể nối: ${show}` : '';
    msgEl.classList.remove('bad');
    grid.querySelectorAll('button').forEach((b) => { b.disabled = true; if (b.dataset.ok) b.classList.add('correct'); });
    const winner = 1 - turn;
    P[winner].score++;
    scoreEls.forEach((el, k) => { el.textContent = String(P[k].score); });
    bump(scoreEls[winner]);
    flashText(`${msg} ${P[winner].name} +1`);
    turnEl.textContent = msg;
    setTimeout(() => {
      if (!playing) return;
      if (P[winner].score >= opt.target) {
        playing = false;
        onProgress?.(1, `${P[0].score}–${P[1].score}`);
        onDone({ scores: P.map((p) => p.score), names: P.map((p) => p.name), longest, vsBot: opt.vsBot });
      } else newRound();
    }, 2200);
  }

  if (saved) {
    Object.assign(opt, saved.opt);
    P[1].name = opt.vsBot ? 'Máy' : 'Xanh';
    saved.scores.forEach((s, k) => { P[k].score = s; });
    chain = saved.chain.map((hz) => byHz.get(hz)).filter(Boolean);
    if (!chain.length) chain = [shuffle(starters(), Math.random)[0]];
    used = new Set([...saved.used.filter((hz) => byHz.has(hz)), ...chain.map((x) => x.hz)]);
    ({ turn, starter, longest } = saved);
    layout(); playing = true; paintChain(); progress(); startTurn();
  } else choose();

  return {
    el: root,
    destroy() { playing = false; clearInterval(timer); clearTimeout(botT); },
    active: () => playing,
    pause() { if (!playing || paused) return; paused = true; clearInterval(timer); clearTimeout(botT); },
    resume() { if (!paused) return; paused = false; if (busy) return; run(); if (botTurnNow) planBot(); },
    snapshot: () => (playing ? { opt: { ...opt }, scores: P.map((p) => p.score), chain: chain.map((x) => x.hz), used: [...used], turn, starter, longest } : null),
  };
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
export function secretGame({ cards, pool, decomp, onResult, onDone, onProgress, rounds = 8, step = 5, saved = null }) {
  const root = h('div', { class: 'duel secret' });
  const byId = new Map(pool.map((c) => [c.id, c]));
  const qs = saved ? saved.ids.map((id) => byId.get(id)).filter(Boolean) : cards.slice(0, rounds);
  const P = PLAYERS.map((p, k) => ({ ...p, score: saved?.scores?.[k] || 0 }));
  let i = saved ? Math.min(saved.i, qs.length) : 0, level = 0, locked = false, tick = null, playing = true, paused = false;
  const sides = P.map((p) => {
    const scoreEl = h('b', { class: 'du-score' }, '0');
    const askEl = h('div', { class: 'du-ask sc-hints' });
    const opts = h('div', { class: 'du-opts sc-opts' });
    const el = h('div', { class: ['du-side', p.cls] }, h('div', { class: 'du-head' }, h('span', { class: 'du-name' }, p.name), h('span', { class: 'sc-worth' }), scoreEl), askEl, opts);
    return { p, el, scoreEl, askEl, opts, out: false };
  });
  const mid = h('div', { class: 'du-mid' });
  mount(root, sides[0].el, mid, sides[1].el);
  const keys = duelKeys((k) => [...sides[k].opts.children], 3);
  let hints = [];

  const radOf = (c) => decomp?.[[...clean(c.hanzi)][0]]?.r || null;
  function next() {
    clearInterval(tick);
    onProgress?.(i / qs.length, `${Math.min(i + 1, qs.length)}/${qs.length}`);
    if (i >= qs.length) { playing = false; keys.off(); stopSpeak(); onDone({ scores: P.map((p) => p.score), total: qs.length }); return; }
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
    sides.forEach((x) => { x.scoreEl.textContent = String(x.p.score); });
    keys.label();
    paintHints();
    runHints();
  }
  function runHints() {
    clearInterval(tick);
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
      setTimeout(() => { if (playing) { i++; next(); } }, 1300);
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
    setTimeout(() => { if (playing) { i++; next(); } }, 1600);
  }
  next();
  return {
    el: root,
    destroy() { playing = false; clearInterval(tick); keys.off(); },
    active: () => playing,
    pause() { if (!playing || paused) return; paused = true; clearInterval(tick); stopSpeak(); },
    resume() { if (!paused) return; paused = false; if (!locked) runHints(); },
    snapshot: () => (playing ? { ids: qs.map((c) => c.id), i, scores: P.map((p) => p.score) } : null),
  };
}
