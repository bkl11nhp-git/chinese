// Luyện viết theo từng nét: mỗi chữ chia hai chặng.
//   1. Từng nét: nét đang học tô hồng + chạy mẫu; viết đúng nét đó `reps` lần mới sang nét sau (các nét trước hiện sẵn).
//   2. Ghép chữ: tự viết lại cả chữ theo thứ tự, không có mẫu; sai 2 lần ở một nét thì hiện gợi ý nét đó.
// Dữ liệu nét: hanzi-writer-data (ui/strokes.js). Chấm nét: core/strokematch.js.

import { h } from './dom.js';
import { icon } from './icons.js';
import { loadStrokes } from './strokes.js';
import { matchStroke, medianToScreen, strokeName, pathLen } from '../core/strokematch.js';
import { cue } from './feedback.js';

const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
const HAN = /[㐀-鿿]/;
let uid = 0;

/** Một chữ: trả về { el, start(): Promise<{ misses, total }> }. */
function charDrill(ch, data, { size, reps, onStatus }) {
  const id = `sd${++uid}`;
  const svg = el('svg', { viewBox: '0 0 1024 1024', class: 'sd-svg', width: size, height: size });
  const grid = el('g', { class: 'sk-grid' });
  for (const [x1, y1, x2, y2] of [[0, 512, 1024, 512], [512, 0, 512, 1024], [0, 0, 1024, 1024], [1024, 0, 0, 1024]]) grid.append(el('line', { x1, y1, x2, y2 }));
  const g = el('g', { transform: 'matrix(1 0 0 -1 0 900)' });
  const defs = el('defs');
  const live = el('polyline', { class: 'sd-live', points: '' });
  svg.append(grid, defs, g, live);
  const n = data.strokes.length;
  const medians = data.medians.map(medianToScreen);
  const outline = [], done = [], target = [], demo = [];
  data.strokes.forEach((d, i) => {
    outline.push(g.appendChild(el('path', { d, class: 'sd-outline' })));
    target.push(g.appendChild(el('path', { d, class: 'sd-target' })));
    done.push(g.appendChild(el('path', { d, class: 'sd-done' })));
    const clip = el('clipPath', { id: `${id}-${i}` });
    clip.append(el('path', { d }));
    defs.append(clip);
    const len = pathLen(data.medians[i]) + 140;
    const line = el('polyline', { points: data.medians[i].map((p) => p.join(',')).join(' '), class: 'sd-demo', 'clip-path': `url(#${id}-${i})`, 'stroke-dasharray': `${len} ${len}`, 'stroke-dashoffset': String(len) });
    g.append(line);
    demo.push({ line, len });
  });
  const show = (arr, k, on) => arr[k].classList.toggle('on', on);
  let demoRun = 0;
  async function play(k) {
    const me = ++demoRun;
    const { line, len } = demo[k];
    line.style.transition = 'none'; line.style.strokeDashoffset = String(len); line.classList.add('on');
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    if (me !== demoRun) return;
    const dur = Math.max(320, len / 1.4);
    line.style.transition = `stroke-dashoffset ${dur}ms linear`; line.style.strokeDashoffset = '0';
    await new Promise((r) => setTimeout(r, dur + 250));
    if (me === demoRun) line.classList.remove('on');
  }
  const stopDemo = () => { demoRun++; demo.forEach((d) => d.line.classList.remove('on')); };

  // Vẽ tay
  let pts = null, onStroke = null;
  const pos = (e) => { const r = svg.getBoundingClientRect(); return [(e.clientX - r.left) * (1024 / r.width), (e.clientY - r.top) * (1024 / r.height)]; };
  const paint = () => live.setAttribute('points', (pts || []).map((p) => p.join(',')).join(' '));
  svg.addEventListener('pointerdown', (e) => { if (!onStroke) return; e.preventDefault(); svg.setPointerCapture(e.pointerId); stopDemo(); pts = [pos(e)]; live.classList.remove('ok', 'no'); paint(); });
  svg.addEventListener('pointermove', (e) => { if (!pts) return; pts.push(pos(e)); paint(); });
  const end = () => { if (!pts) return; const p = pts; pts = null; onStroke?.(p); };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', () => { pts = null; paint(); });
  svg.style.touchAction = 'none';
  const flash = (ok) => new Promise((r) => { live.classList.add(ok ? 'ok' : 'no'); setTimeout(() => { live.classList.remove('ok', 'no'); live.setAttribute('points', ''); r(); }, ok ? 260 : 520); });
  const nextStroke = () => new Promise((r) => { onStroke = r; });

  const wrap = h('div', { class: 'sd-box', 'data-ch': ch, style: { width: `${size}px`, height: `${size}px` } }, svg);
  return {
    el: wrap,
    replay(k) { if (k < n) { show(target, k, true); play(k); } },
    async start() {
      // 1. Từng nét
      for (let k = 0; k < n; k++) {
        for (let j = 0; j < n; j++) { show(done, j, j < k); show(target, j, j === k); }
        const name = strokeName(data.medians[k]);
        let good = 0;
        onStatus({ phase: 'learn', k, n, name, good, reps });
        play(k);
        while (good < reps) {
          const p = await nextStroke();
          const r = matchStroke(p, medians[k]);
          if (r.ok) { good++; cue('tap'); } else cue('bad');
          onStatus({ phase: 'learn', k, n, name, good, reps, reason: r.reason });
          await flash(r.ok);
          if (!r.ok) play(k);
        }
      }
      // 2. Ghép chữ: không mẫu
      wrap.classList.add('combine');
      let misses = 0;
      for (let j = 0; j < n; j++) { show(done, j, false); show(target, j, false); }
      for (let k = 0; k < n; k++) {
        let miss = 0;
        onStatus({ phase: 'combine', k, n, misses });
        for (;;) {
          const p = await nextStroke();
          const r = matchStroke(p, medians[k]);
          await flash(r.ok);
          if (r.ok) { cue('tap'); show(target, k, false); show(done, k, true); break; }
          cue('bad'); miss++; misses++;
          onStatus({ phase: 'combine', k, n, misses, reason: r.reason });
          if (miss >= 2) { show(target, k, true); play(k); }
        }
      }
      onStroke = null;
      wrap.classList.add('finished');
      return { misses, total: n };
    },
  };
}

const REASON = { far: 'Lệch vị trí', dir: 'Ngược chiều viết', short: 'Nét hơi ngắn', long: 'Nét quá dài' };

/**
 * Khu luyện nét cho một từ. onDone({ ok, misses, total }) khi viết xong mọi chữ.
 * Trả về { el, destroy() }.
 */
export function strokeDrill(word, { reps = 2, onDone } = {}) {
  const chars = [...word].filter((c) => HAN.test(c));
  const size = Math.min(300, (Math.min(globalThis.innerWidth || 390, 560)) - 64);
  const head = h('div', { class: 'sd-head' });
  const stage = h('div', { class: 'sd-stage' }, h('span', { class: 'sk-loading han' }, chars[0] || ''));
  const charTabs = h('div', { class: 'sd-chars' }, chars.map((c) => h('span', { class: 'han', lang: 'zh-CN' }, c)));
  const msg = h('div', { class: 'sd-msg', 'aria-live': 'polite' });
  const replayBtn = h('button', { class: 'chip opt', type: 'button' }, icon('play'), 'Xem lại nét');
  const root = h('div', { class: 'sd' }, chars.length > 1 ? charTabs : null, head, stage, msg, h('div', { class: 'hw-tools' }, replayBtn));
  let alive = true;

  (async () => {
    let misses = 0, total = 0;
    for (const [ci, ch] of chars.entries()) {
      [...charTabs.children].forEach((t, i) => { t.classList.toggle('on', i === ci); t.classList.toggle('done', i < ci); });
      const data = await loadStrokes(ch);
      if (!alive) return;
      if (!data) continue;
      const d = charDrill(ch, data, {
        size, reps,
        onStatus: (st) => {
          head.replaceChildren(
            h('span', { class: ['sd-phase', st.phase] }, st.phase === 'learn' ? 'Từng nét' : 'Ghép chữ'),
            h('strong', {}, st.phase === 'learn' ? `Nét ${st.k + 1}/${st.n} · ${st.name}` : `${st.k}/${st.n} nét`),
            st.phase === 'learn' ? h('span', { class: 'sd-dots' }, Array.from({ length: st.reps }, (_, i) => h('i', { class: i < st.good ? 'on' : '' }))) : null);
          msg.textContent = st.reason ? REASON[st.reason] : '';
          msg.classList.toggle('bad', !!st.reason);
          replayBtn.onclick = () => d.replay?.(st.k);
        },
      });
      stage.replaceChildren(d.el);
      const r = await d.start();
      if (!alive) return;
      misses += r.misses; total += r.total;
    }
    [...charTabs.children].forEach((t) => { t.classList.remove('on'); t.classList.add('done'); });
    head.replaceChildren(h('span', { class: 'sd-phase combine' }, 'Xong'), h('strong', {}, word));
    msg.textContent = '';
    replayBtn.remove();
    onDone?.({ ok: total === 0 || misses <= Math.max(1, Math.floor(total / 4)), misses, total });
  })();
  return { el: root, destroy() { alive = false; } };
}
