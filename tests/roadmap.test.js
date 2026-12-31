import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { TRACKS, MINUTES, SKILL_MIN, buildRoadmap, rebuildRoadmap, lessonSteps, rankSkills, stepDone, swapSkill } from '../src/core/roadmap.js';
import { SKILLS } from '../src/core/practice.js';
import { translateSentences, grammarFor } from '../src/core/translate-set.js';
import { buildPictureSet, confusable, picOf } from '../src/core/pictures.js';
import { mulberry32 } from '../src/core/exercises.js';

const NOW = 1_800_000_000_000;
const lesson = { id: 'L05', unit: 5, texts: [{ lines: Array(10).fill({}) }] };
const st = { total: 20, learned: 0, recall_best: null, best_score: null, test_best: null };
const ls = lessonSteps(lesson, st, null, { pictures: 8, sentences: 6 });
const ranked = rankSkills([], NOW);

describe('lộ trình', () => {
  it('các bước còn lại của bài theo thứ tự; bước đã làm thì bỏ', () => {
    expect(ls.map((s) => s.key)).toEqual(['words', 'picture', 'recall', 'read', 'qa', 'translate', 'exercise', 'test']);
    const part = lessonSteps(lesson, { ...st, learned: 20, recall_best: 0.8 }, { picture_best: 0.9 }, { readFinished: true, pictures: 8, sentences: 6 });
    expect(part.map((s) => s.key)).toEqual(['qa', 'translate', 'exercise', 'test']);
  });
  it('mọi kiểu × thời lượng: có bước, không trùng kỹ năng, tổng phút gần mục tiêu', () => {
    for (const t of TRACKS) for (const m of MINUTES) {
      const r = buildRoadmap({ track: t.id, minutes: m, due: 12, lessons: ls, ranked });
      expect(r.length).toBeGreaterThan(1);
      const keys = r.filter((s) => s.kind !== 'lesson').map((s) => s.key);
      expect(new Set(keys).size).toBe(keys.length);
      const sum = r.reduce((n, s) => n + s.min, 0);
      expect(sum, `${t.id} ${m}`).toBe(m);
      if (t.id === 'mix') expect(r.some((s) => s.kind === 'lesson')).toBe(true);
      if (t.id === 'mix' && m >= 20) expect(r.some((s) => s.kind === 'skill')).toBe(true);
      if (t.id === 'weak') expect(r.some((s) => s.kind === 'lesson')).toBe(false);
    }
  });
  it('hết bài vẫn lập được lộ trình; mọi kỹ năng có phút ước tính', () => {
    expect(buildRoadmap({ track: 'lesson', minutes: 20, ranked }).length).toBeGreaterThan(0);
    for (const s of SKILLS) expect(SKILL_MIN[s.id], s.id).toBeGreaterThan(0);
  });
  it('kỹ năng sai nhiều xếp trước kỹ năng đúng nhiều', () => {
    const ev = (a, q) => Array.from({ length: 6 }, () => ({ activity: a, quality: q, created_at: NOW - 1000 }));
    const r = rankSkills([...ev('practice-tones', 2), ...ev('practice-vocab', 4)], NOW);
    expect(r[0]).toBe('tones');
    expect(r.indexOf('vocab')).toBe(r.length - 1);
  });
  it('đánh dấu xong theo dữ liệu thật', () => {
    const skill = { kind: 'skill', key: 'listen', since: NOW };
    expect(stepDone(skill, { skillStats: { listen: { at: NOW - 1 } } })).toBe(false);
    expect(stepDone(skill, { skillStats: { listen: { at: NOW + 1 } } })).toBe(true);
    const words = ls[0];
    expect(stepDone(words, { lessonState: () => ({ st, p: null }) })).toBe(false);
    expect(stepDone(words, { lessonState: () => ({ st: { ...st, learned: 20 }, p: null }) })).toBe(true);
    expect(stepDone(ls.find((s) => s.key === 'translate'), { lessonState: () => ({ st, p: { translate_best: 0.5 } }) })).toBe(true);
    const cards = { kind: 'cards', target: 2, since: NOW };
    expect(stepDone(cards, { due: 9, dayEvents: [{ activity: 'review', created_at: NOW + 1 }, { activity: 'review', created_at: NOW + 2 }] })).toBe(true);
    expect(stepDone(cards, { due: 9, dayEvents: [{ activity: 'review', created_at: NOW - 1 }] })).toBe(false);
  });
  it('tổng phút đúng bằng số đã chọn với nhiều tình huống', () => {
    const big = lessonSteps({ ...lesson, texts: [{ lines: Array(29).fill({}) }] }, { ...st, total: 48 }, null, { pictures: 9, sentences: 9 });
    const late = lessonSteps(lesson, { ...st, learned: 20 }, { picture_best: 1 }, { pictures: 9, sentences: 9 });
    for (const lessons of [ls, big, late, []]) for (const due of [0, 3, 12, 90]) for (const games of [true, false]) for (const t of TRACKS) for (const m of MINUTES) {
      const r = buildRoadmap({ track: t.id, minutes: m, due, lessons, ranked, games });
      expect(r.reduce((n, s) => n + s.min, 0), `${t.id} ${m} due${due}`).toBe(m);
      for (const s of r) expect(s.min).toBeGreaterThan(0);
    }
    const w = buildRoadmap({ track: 'lesson', minutes: 10, lessons: big, ranked })[0];
    expect(w).toMatchObject({ key: 'words', goal: 21 });
    expect(w.href).toContain('&n=21');
    expect(stepDone(w, { lessonState: () => ({ st: { ...st, total: 48, learned: 21 }, p: null }) })).toBe(true);
  });
  it('đổi phút hoặc đổi kiểu giữ bước đã xong, không lặp lại, tổng vẫn khớp', () => {
    const first = buildRoadmap({ track: 'mix', minutes: 20, due: 12, lessons: ls, ranked });
    const done = [first[0], first.at(-1)].map((s) => ({ ...s, done: true }));
    for (const t of TRACKS) for (const m of [20, 30, 45]) {
      const r = rebuildRoadmap(done, { track: t.id, minutes: m, due: 12, lessons: ls, ranked });
      expect(r.slice(0, 2)).toEqual(done);
      expect(new Set(r.map((s) => s.id)).size).toBe(r.length);
      expect(r.reduce((n, s) => n + s.min, 0), `${t.id} ${m}`).toBe(m);
    }
    // Đã làm nhiều hơn số phút mới chọn: chỉ còn các bước đã xong.
    expect(rebuildRoadmap(first.map((s) => ({ ...s, done: true })), { track: 'mix', minutes: 10, lessons: ls, ranked }).length).toBe(first.length);
    const more = rebuildRoadmap(done, { track: 'mix', minutes: 20, more: true, lessons: ls, ranked });
    expect(more.filter((s) => !s.done).reduce((n, s) => n + s.min, 0)).toBe(20);
    expect(stepDone({ kind: 'skill', key: 'listen', done: true }, {})).toBe(true);
  });
  it('đổi kỹ năng không tạo trùng', () => {
    const r = buildRoadmap({ track: 'weak', minutes: 20, ranked });
    const s = swapSkill(r, 0, ranked);
    expect(s[0].key).not.toBe(r[0].key);
    expect(new Set(s.map((x) => x.key)).size).toBe(s.length);
  });
});

describe('luyện dịch', () => {
  it('lấy câu hợp lệ của mọi bài, không trùng, 3–14 chữ, gắn ngữ pháp', () => {
    const load = (n) => JSON.parse(readFileSync(`data/lessons/L${String(n).padStart(2, '0')}.json`, 'utf8'));
    for (let n = 4; n <= 30; n++) {
      const list = translateSentences([load(n)]);
      expect(list.length, `L${n}`).toBeGreaterThanOrEqual(2);
      expect(new Set(list.map((x) => x.zh)).size).toBe(list.length);
      for (const x of list) { expect(x.vi).toBeTruthy(); expect(x.vi).not.toMatch(/^\(/); }
    }
    expect(grammarFor('你会说汉语吗？', [{ title: 'Câu hỏi với 吗' }, { title: '会, 能' }])).toBeTruthy();
    expect(grammarFor('我去', [{ title: 'Câu hỏi với 吗' }])).toBe(null);
  });
});

describe('nhìn hình', () => {
  const icons = JSON.parse(readFileSync('src/features/pictures/icons.json', 'utf8'));
  const { words } = JSON.parse(readFileSync('src/features/pictures/pics.json', 'utf8'));
  it('mọi từ trỏ tới icon có thật', () => {
    for (const [w, names] of Object.entries(words)) for (const n of names) expect(icons[n], `${w}: ${n}`).toBeTruthy();
  });
  it('hình giống nhau hoặc gần nghĩa không đặt chung câu', () => {
    expect(confusable(words, '蛋', '鸡蛋')).toBe(true);
    expect(confusable(words, '高兴', '快乐')).toBe(true);
    expect(confusable(words, '苹果', '飞机')).toBe(false);
    expect(picOf(words, '点')).toBeTruthy();
    const cards = Object.keys(words).map((hanzi, i) => ({ id: `c${i}`, hanzi, pinyin: 'x', meaning: `m${i}` }));
    for (let seed = 1; seed < 15; seed++) {
      const qs = buildPictureSet({ cards, pics: words, rand: mulberry32(seed), n: 10 });
      expect(qs.length).toBe(10);
      for (const q of qs) if (q.options) {
        expect(q.options).toContain(q.answer);
        for (const o of q.options) if (o !== q.answer) expect(confusable(words, o, q.answer)).toBe(false);
      }
    }
  });
  it('thiếu gói hình thì không tạo câu', () => {
    expect(buildPictureSet({ cards: [{ id: 'a', hanzi: '书', pinyin: 'shū', meaning: 'sách' }] })).toEqual([]);
  });
});

describe('học phần nhỏ → ôn → đi tiếp', () => {
  it('học một phần từ mới thì có bước ôn ngay sau, và chưa sang bước khác của bài', () => {
    const big = lessonSteps(lesson, { ...st, total: 60, learned: 0 }, null, { pictures: 8, sentences: 6 });
    const r = buildRoadmap({ track: 'lesson', minutes: 10, lessons: big, ranked: [] });
    const k = r.findIndex((x) => x.key === 'words');
    expect(r[k].goal).toBeDefined();
    expect(r[k + 1].kind).toBe('recap');
    expect(r.filter((x) => x.kind === 'lesson' && x.key !== 'words')).toHaveLength(0);
  });
  it('học hết từ của bài thì ôn rồi đi tiếp các bước của bài', () => {
    const small = lessonSteps(lesson, { ...st, total: 6, learned: 0 }, null, { pictures: 8, sentences: 6 });
    const r = buildRoadmap({ track: 'lesson', minutes: 30, lessons: small, ranked: [] });
    const keys = r.map((x) => x.key);
    expect(keys.slice(0, 3)).toEqual(['words', 'vocab', 'picture']);
  });
  it('bước ôn xong khi đã luyện từ vựng sau lúc lập', () => {
    const step = { kind: 'recap', key: 'vocab', since: 100 };
    expect(stepDone(step, { skillStats: { vocab: { at: 50 } } })).toBe(false);
    expect(stepDone(step, { skillStats: { vocab: { at: 150 } } })).toBe(true);
  });
});
