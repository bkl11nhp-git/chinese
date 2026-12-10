// #/games: danh sách trò chơi; #/game/:name: chơi một trò.

import { h, mount } from '../../ui/dom.js';
import { icon, badgeIcon } from '../../ui/icons.js';
import { focusShell, returnTarget } from '../../ui/focus.js';
import { cue, setFeedbackEnabled } from '../../ui/feedback.js';
import { setSfxEnabled } from '../../ui/sfx.js';
import { GAMES, gameCards, matchGame, raceGame, buildGame, listenGame, chineseVoice } from './games.js';
import { quickGame, composeGame, duelGame, memoryGame, starsFor } from './games2.js';
import { chainGame, secretGame } from './games3.js';
import { ARENA_MODES, arenaGame, arenaIntro } from './arena.js';
import { loadDecomp } from '../../ui/char-anatomy.js';
import { freshOrder, markSeen } from '../../core/variety.js';

export async function renderList(root, ctx) {
  const s = ctx.settings;
  const best = {
    match: s.best_match_ms ? `Kỷ lục: ${(s.best_match_ms / 1000).toFixed(1)} giây` : '',
    race: s.best_race ? `Kỷ lục: ${s.best_race} đúng` : '',
    build: s.build_done ? `Đã xây ${s.build_done} câu` : '',
    listen: s.best_listen != null ? `Tốt nhất: ${s.best_listen}/10` : '',
    chain: s.best_chain ? `Chuỗi dài nhất: ${s.best_chain} từ` : '',
  };
  mount(root,
    h('div', { class: 'large-title' }, h('h1', {}, 'Trò chơi')),
    h('p', { class: 'muted' }, 'Mỗi trò dưới 2 phút. Dùng từ đã học; kết quả chỉ ảnh hưởng nhẹ tới lịch ôn.'),
    h('div', { class: 'grid', style: { gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' } },
      GAMES.filter((g) => !g.arena && !g.hidden).map((g) => h('a', { class: 'card px-box', href: g.href || `#/game/${g.id}`, style: { textDecoration: 'none', color: 'var(--ink)' } },
        h('div', { style: { width: '28px', height: '28px', marginBottom: '8px' } }, icon({ match: 'link', race: 'bolt', build: 'puzzle', listen: 'headphones', chain: 'link', secret: 'search' }[g.id] || 'game')),
        h('h2', { style: { marginBottom: '4px' } }, g.title),
        h('p', { class: 'muted small', style: { margin: 0 } }, g.desc),
        best[g.id] ? h('p', { class: 'small', style: { margin: '8px 0 0', fontWeight: 600 } }, best[g.id]) : null))));
}

/** #/arena: khu Đấu trường – các chế độ 2 người trên một máy. */
export async function renderArena(root, ctx) {
  const s = ctx.settings;
  const played = s.arena_played || {};
  const MORE = [
    { id: 'duel', title: 'Đối đầu nhanh', sub: 'Cùng câu hỏi, ai bấm đúng trước?', icon: 'target', tone: 'navy', meta: s.duel_played ? `${s.duel_played} trận · ${s.duel_last}` : '' },
    { id: 'chain', title: 'Đấu nối từ', sub: 'Không được bí từ trước đối thủ.', icon: 'link', tone: 'gold', meta: s.best_chain ? `Chuỗi dài nhất ${s.best_chain} từ` : '' },
    { id: 'secret', title: 'Truy tìm từ bí mật', sub: 'Giải mã gợi ý nhanh hơn đối thủ.', icon: 'search', tone: 'rose', meta: s.secret_played ? `${s.secret_played} trận` : '' },
  ];
  const card = (m, href, meta, big = false) => h('a', { class: ['arena-card', `tone-${m.tone}`, big ? 'big' : ''], href },
    h('span', { class: 'ac-ic' }, icon(m.icon)),
    h('strong', {}, m.title),
    h('span', { class: 'ac-sub' }, m.sub),
    h('span', { class: 'gc-foot' }, h('span', { class: 'badge' }, meta || 'Chưa chơi'), h('span', { class: 'gc-play' }, icon('play'))));
  mount(root,
    h('div', { class: 'large-title' }, h('div', {}, h('div', { class: 'sub' }, 'Trò chơi'), h('h1', {}, 'Đấu trường'))),
    h('p', { class: 'muted arena-sub' }, 'Thử thách bạn bè – ai giỏi hơn?'),
    h('div', { class: 'arena-grid' }, ARENA_MODES.map((m) => card(m, `#/game/arena-${m.id}`, played[m.id] ? `${played[m.id]} trận` : '', true))),
    h('div', { class: 'section-title' }, 'Thêm chế độ'),
    h('div', { class: 'arena-grid' }, MORE.map((m) => card(m, `#/game/${m.id}`, m.meta))));
}

export async function renderGame(root, ctx, { params }) {
  const data = await ctx.loadAll();
  const s = ctx.settings;
  const game = GAMES.find((g) => g.id === params.name);
  if (!game) { mount(root, h('p', {}, 'Không có trò chơi này.')); return; }
  if (data.cards.length < 4) {
    mount(root, h('h1', {}, game.title), h('p', { class: 'notice' }, 'Cần ít nhất 4 từ để chơi. Hãy nạp nội dung và học vài từ trước.'));
    return;
  }
  const tracker = ctx.startTracking({ kind: 'game' });
  // Trò có tạm dừng (Đấu nối từ, Truy tìm từ bí mật): bấm X → dừng, hỏi chơi tiếp hay thoát; thoát thì lưu ván để vào lại chơi tiếp.
  const SAVE_KEY = `chinese-game:${game.id}`;
  const loadSaved = () => { try { const x = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); return x && Date.now() - x.at < 3 * 86_400_000 ? x.state : null; } catch { return null; } };
  const clearSaved = () => { try { localStorage.removeItem(SAVE_KEY); } catch { /* bỏ qua */ } };
  const saveState = () => { const st = current?.snapshot?.(); if (!st) return clearSaved(); try { localStorage.setItem(SAVE_KEY, JSON.stringify({ at: Date.now(), state: st })); } catch { /* bỏ qua */ } };
  const leave = () => ctx.navigate(returnTarget(game.arena ? 'arena' : 'games'));
  let pauseEl = null;
  const onClose = () => {
    if (!current?.active?.()) return leave();
    if (pauseEl) return;
    current.pause();
    pauseEl = h('div', { class: 'game-pause', role: 'dialog', 'aria-label': 'Tạm dừng' },
      h('div', { class: 'gp-card glass' },
        badgeIcon('pause'),
        h('h2', {}, 'Tạm dừng'),
        h('div', { class: 'gp-btns' },
          h('button', { class: 'btn big', type: 'button', onclick: () => { saveState(); pauseEl.remove(); pauseEl = null; leave(); } }, 'Thoát'),
          h('button', { class: 'btn primary big', type: 'button', onclick: () => { pauseEl.remove(); pauseEl = null; current.resume(); } }, icon('play'), 'Chơi tiếp'))));
    document.body.append(pauseEl);
  };
  const shell = focusShell({ onClose });
  mount(root, shell.el);
  // Âm thanh trò chơi: nút loa trên thanh trên cùng, nhớ lựa chọn (game_sound).
  const soundOn = () => ctx.settings.game_sound !== false;
  const applySound = () => { setSfxEnabled(soundOn()); setFeedbackEnabled(ctx.settings.sound_enabled !== false && soundOn()); };
  const soundBtn = h('button', { class: 'focus-sound', type: 'button', onclick: async () => {
    await ctx.repo.saveSettings({ game_sound: !soundOn() }); await ctx.refreshSettings(); applySound(); paintSound();
  } });
  const paintSound = () => { soundBtn.replaceChildren(icon(soundOn() ? 'speaker' : 'mute')); soundBtn.classList.toggle('off', !soundOn()); soundBtn.setAttribute('aria-label', soundOn() ? 'Tắt âm thanh' : 'Bật âm thanh'); };
  paintSound(); applySound();
  shell.el.querySelector('.focus-top')?.append(soundBtn);
  shell.setProgress(0, '');
  const stage = shell.main;
  const record = (id, ok) => (cue(ok ? 'tap' : 'bad'), ctx.repo.recordReview({ cardId: id, quality: ok ? 4 : 2, activity: 'game', sessionId: tracker.session.id, mode: 'light' }));
  let current;
  const onProgress = (f, label) => shell.setProgress(f, label);

  const again = () => ctx.navigate(`game/${game.id}?r=${Date.now()}`);
  const resultView = async (title, lines, stars = null) => {
    clearSaved();
    tracker.stop();
    cue('done');
    shell.setProgress(1, '');
    let best = null;
    if (stars != null) {
      const all = { ...(ctx.settings.game_stars || {}) };
      best = Math.max(all[game.id] ?? 0, stars);
      if (best !== all[game.id]) { all[game.id] = best; await ctx.repo.saveSettings({ game_stars: all }); await ctx.refreshSettings(); }
    }
    mount(stage, h('div', { class: 'result' },
      stars != null ? h('div', { class: 'star-row', 'aria-label': `${stars}/3 sao` }, [0, 1, 2].map((k) => h('span', { class: ['big-star', k < stars ? 'on' : ''], style: { '--d': `${k * 160}ms` } }, '★'))) : badgeIcon('flag', 'good'),
      h('h1', {}, title), lines.map((l) => h('p', {}, l)),
      stars != null && best > stars ? h('p', { class: 'muted small' }, `Tốt nhất: ${'★'.repeat(best)}`) : null));
    shell.setFooter(h('div', { class: 'row nowrap' },
      h('button', { class: 'btn big', type: 'button', style: { flex: 1 }, onclick: () => ctx.navigate(game.arena ? 'arena' : 'games') }, 'Trò khác'),
      h('button', { class: 'btn primary big', type: 'button', style: { flex: 1 }, onclick: again }, 'Chơi lại')));
  };

  /** Có ván dở: hỏi chơi tiếp hay chơi mới rồi mới tạo trò. */
  function withResume(make, describe) {
    const saved = loadSaved();
    if (!saved) return make(null);
    {
      const go = (st) => { if (!st) clearSaved(); stage.replaceChildren(); shell.setFooter(); current = make(st); stage.append(current.el); };
      stage.replaceChildren(h('div', { class: 'result resume-card' },
        badgeIcon('repeat'),
        h('div', { class: 'q-type' }, 'Đang chơi dở'),
        h('h1', {}, game.title),
        h('p', {}, describe(saved))));
      shell.setFooter(h('div', { class: 'row nowrap' },
        h('button', { class: 'btn big', type: 'button', style: { flex: 1 }, onclick: () => go(null) }, 'Chơi mới'),
        h('button', { class: 'btn primary big', type: 'button', style: { flex: 1.3 }, onclick: () => go(saved) }, 'Chơi tiếp')));
    }
    return null;
  }

  if (game.id === 'match') {
    current = matchGame({ onProgress,
      cards: gameCards(data, 6), onResult: record,
      onDone: async (r) => {
        const isBest = !s.best_match_ms || r.ms < s.best_match_ms;
        if (isBest) await ctx.repo.saveSettings({ best_match_ms: Math.round(r.ms) });
        await ctx.refreshSettings();
        resultView(isBest ? 'Kỷ lục mới!' : 'Xong!', [`${(r.ms / 1000).toFixed(1)} giây, nhầm ${r.mistakes} lần.`], r.mistakes === 0 && r.ms < 25000 ? 3 : r.mistakes <= 2 ? 2 : 1);
      },
    });
  } else if (game.id === 'race') {
    current = raceGame({
      cards: gameCards(data, 40), pool: data.cards, onResult: record,
      onDone: async (r) => {
        const isBest = r.correct > (s.best_race || 0);
        if (isBest) await ctx.repo.saveSettings({ best_race: r.correct });
        await ctx.refreshSettings();
        resultView(isBest ? 'Kỷ lục mới!' : 'Hết giờ!', [`Đúng ${r.correct}/${r.total} từ trong 60 giây.`], r.correct >= 15 && r.correct / Math.max(1, r.total) >= 0.85 ? 3 : r.correct >= 9 ? 2 : r.correct >= 4 ? 1 : 0);
      },
    });
  } else if (game.id === 'build') {
    // Câu của các bài đã qua tới bài đang học, ưu tiên câu lâu chưa gặp.
    const activeIdx = data.active ? data.lessons.indexOf(data.active) : data.lessons.length - 1;
    const okLessons = new Set(data.lessons.slice(0, Math.max(1, activeIdx + 1)).map((l) => l.id));
    const sentKey = (e) => (Array.isArray(e.answer) ? e.answer.join('') : String(e.answer));
    let sentences = [...data.exercisesByLesson.entries()].filter(([id]) => okLessons.has(id)).flatMap(([, xs]) => xs).filter((e) => e.type === 'reorder');
    if (sentences.length < 4) sentences = [...data.exercisesByLesson.values()].flat().filter((e) => e.type === 'reorder');
    sentences = freshOrder(sentences, 'line', { key: sentKey }).slice(0, 8);
    markSeen('line', sentences.map(sentKey));
    if (!sentences.length) {
      tracker.stop();
      shell.destroy();
      mount(root, h('div', { class: 'large-title' }, h('h1', {}, 'Xây câu')), h('p', { class: 'notice' }, 'Chưa có câu nào. Thêm bài tập dạng "reorder" vào file bài học để chơi trò này.'));
      return;
    }
    current = buildGame({ onProgress,
      sentences,
      onDone: async (r) => {
        await ctx.repo.saveSettings({ build_done: (s.build_done || 0) + r.done });
        await ctx.refreshSettings();
        resultView('Xong!', [`Hoàn thành ${r.done}/${r.total} câu.`], starsFor(r.done / Math.max(1, r.total)));
      },
    });
  } else if (game.id === 'listen') {
    const voice = await chineseVoice();
    if (!voice) {
      stage.append(h('p', { class: 'notice' }, 'Thiết bị chưa có giọng đọc tiếng Trung nên chưa phát được âm.'));
    }
    current = listenGame({ onProgress,
      cards: gameCards(data, 10), pool: data.cards, rate: s.tts_rate, onResult: record,
      onDone: async (r) => {
        if (s.best_listen == null || r.correct > s.best_listen) await ctx.repo.saveSettings({ best_listen: r.correct });
        await ctx.refreshSettings();
        resultView('Xong!', [`Nghe đúng ${r.correct}/${r.total}.`], starsFor(r.correct / Math.max(1, r.total)));
      },
    });
  }
  else if (game.id === 'quick') {
    current = quickGame({ onProgress, cards: gameCards(data, 10), pool: data.cards, onResult: record,
      onDone: (r) => resultView('Xong!', [`Đúng ${r.correct}/${r.total} · ${r.points} điểm`], r.correct === r.total && r.points >= r.total * 70 ? 3 : starsFor(r.correct / r.total) === 3 ? 2 : starsFor(r.correct / r.total)) });
  } else if (game.id === 'compose') {
    const decomp = await loadDecomp();
    current = composeGame({ onProgress, cards: gameCards(data, 30), decomp, onResult: record,
      onDone: (r) => (r.skipped ? resultView('Chưa đủ chữ', ['Học thêm vài bài rồi quay lại nhé.']) : resultView('Xong!', [`Ghép đúng ngay lần đầu ${r.correct}/${r.total} chữ.`], starsFor(r.correct / r.total))) });
  } else if (game.id === 'memory') {
    current = memoryGame({ onProgress, cards: gameCards(data, 6), onResult: record,
      onDone: (r) => resultView('Tìm đủ cặp!', [`${r.moves} lượt lật · ${(r.ms / 1000).toFixed(0)} giây`], r.moves <= r.pairs + 2 ? 3 : r.moves <= r.pairs * 2 ? 2 : 1) });
  } else if (game.id === 'duel') {
    document.body.classList.add('duel-mode');
    current = duelGame({ onProgress, cards: gameCards(data, 10), pool: data.cards,
      onDone: async (r) => {
        document.body.classList.remove('duel-mode');
        const [a, b] = r.scores;
        // Trò 2 người không chấm sao: lưu số trận và tỉ số trận gần nhất.
        await ctx.repo.saveSettings({ duel_played: (ctx.settings.duel_played || 0) + 1, duel_last: `${a}–${b}` });
        await ctx.refreshSettings();
        resultView(a === b ? 'Hòa!' : a > b ? 'Đỏ thắng!' : 'Xanh thắng!', [`Đỏ ${a} – ${b} Xanh`]);
      } });
  }
  else if (game.id === 'chain') {
    const { charPinyin } = await import('../../core/pinyin-text.js');
    current = withResume((saved) => chainGame({ saved, onProgress, cards: data.cards, sylOf: charPinyin, onResult: record,
      onDone: async (r) => {
        if (r.skipped) return resultView('Chưa đủ từ', ['Học thêm vài bài rồi quay lại nhé.']);
        const [a, b] = r.scores;
        await ctx.repo.saveSettings({ chain_played: (ctx.settings.chain_played || 0) + 1, best_chain: Math.max(ctx.settings.best_chain || 0, r.longest) });
        await ctx.refreshSettings();
        resultView(`${r.names[a > b ? 0 : 1]} thắng!`, [`${r.names[0]} ${a} – ${b} ${r.names[1]}`, `Chuỗi dài nhất: ${r.longest} từ`]);
      } }), (st) => `Đỏ ${st.scores[0]} – ${st.scores[1]} ${st.opt.vsBot ? 'Máy' : 'Xanh'} · chuỗi ${Math.max(0, st.chain.length - 1)} từ`);
  } else if (game.id === 'secret') {
    const decomp = await loadDecomp();
    current = withResume((saved) => (document.body.classList.add('duel-mode'), secretGame({ saved, onProgress, cards: gameCards(data, 8), pool: data.cards, decomp, onResult: record,
      onDone: async (r) => {
        document.body.classList.remove('duel-mode');
        const [a, b] = r.scores;
        await ctx.repo.saveSettings({ secret_played: (ctx.settings.secret_played || 0) + 1 });
        await ctx.refreshSettings();
        resultView(a === b ? 'Hòa!' : a > b ? 'Đỏ thắng!' : 'Xanh thắng!', [`Đỏ ${a} – ${b} Xanh`]);
      } })), (st) => `Từ ${st.i + 1}/${st.ids.length} · Đỏ ${st.scores[0]} – ${st.scores[1]} Xanh`);
  }
  else if (game.id.startsWith('arena-')) {
    const mode = game.id.slice(6);
    const start = ({ solo, turns } = {}) => {
    stage.replaceChildren();
    document.body.classList.add('duel-mode');
    current = arenaGame({ mode, solo, turns, onProgress, onResult: record, cards: gameCards(data, 60), pool: data.cards,
      onDone: async (r) => {
        document.body.classList.remove('duel-mode');
        const played = { ...(ctx.settings.arena_played || {}) };
        played[mode] = (played[mode] || 0) + 1;
        await ctx.repo.saveSettings({ arena_played: played });
        await ctx.refreshSettings();
        resultView(r.title, r.lines);
      } });
    stage.append(current.el);
    };
    stage.append(arenaIntro(mode, start));
  }
  if (current && !current.el.isConnected) stage.append(current.el);
  return () => { setFeedbackEnabled(ctx.settings.sound_enabled !== false); if (current?.active?.()) saveState(); pauseEl?.remove(); document.body.classList.remove('duel-mode'); current?.destroy?.(); shell.destroy(); return tracker.stop(); };
}
