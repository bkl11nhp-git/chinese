import { describe, it, expect } from 'vitest';
import { daySummary, journalDays, mergeJournal, hasNotes, normalizeAuto } from '../src/core/journal.js';
import { mergeRecord, SYNC_STORES } from '../src/core/syncmerge.js';

const day = new Date(2026, 11, 7).getTime();
const at = (h) => day + h * 3600_000;
const cardsById = new Map([['a', { hanzi: '我', pinyin: 'wǒ', meaning: 'tôi' }], ['b', { hanzi: '你', pinyin: 'nǐ', meaning: 'bạn' }], ['c', { hanzi: '他', pinyin: 'tā', meaning: 'anh ấy' }]]);
const events = [
  { card_id: 'a', activity: 'new', quality: 4, created_at: at(9) },
  { card_id: 'b', activity: 'new', quality: 4, created_at: at(9) },
  { card_id: 'a', activity: 'practice-vocab', quality: 5, created_at: at(10) },
  { card_id: 'b', activity: 'practice-vocab', quality: 1, created_at: at(10) },
  { card_id: 'c', activity: 'review', quality: 1, created_at: at(11) },
  { card_id: 'c', activity: 'review', quality: 4, created_at: at(11.1) },
  { card_id: 'a', activity: 'review', quality: 4, created_at: at(-3) }, // hôm trước
];
describe('nhật ký: tự tổng hợp một ngày', () => {
  const s = daySummary({ dayStart: day, events, sessions: [{ started_at: at(9), active_ms: 25 * 60000 }], cardsById,
    lessons: [{ id: 'L01', unit: 1, title_vi: 'Xin chào', grammar_points: [{ id: 'g1', title: '是 câu', note: 'A 是 B' }, { id: 'g2', title: '吗' }] }],
    progress: [{ lesson_id: 'L01', status: 'doing', updated_at: at(10), grammar_done: ['g1', 'g2'], grammar_at: { g1: at(10), g2: at(-20) } }, { lesson_id: 'L02', updated_at: at(-30) }] });
  it('đếm đúng phút, từ mới, thẻ ôn, câu đúng', () => {
    expect(s).toMatchObject({ date: '2026-12-07', minutes: 25, answers: 4, correct: 2 });
    expect(s.newWords).toEqual([{ hanzi: '我', pinyin: 'wǒ', meaning: 'tôi' }, { hanzi: '你', pinyin: 'nǐ', meaning: 'bạn' }]);
  });
  it('kỹ năng theo nhóm, từ cần lưu ý là từ lần cuối còn sai', () => {
    expect(s.skills.map((x) => [x.label, x.correct, x.total])).toEqual([['Từ vựng và thanh điệu', 1, 2], ['Ôn thẻ', 1, 2]]);
    // nội dung: từ nào luyện, đúng hay sai (他 sai rồi làm lại đúng → đúng, sai 1 lần)
    expect(s.skills[0].words.map((w) => [w.hanzi, w.ok])).toEqual([['你', false], ['我', true]]);
    expect(s.skills[1].words).toEqual([{ hanzi: '他', pinyin: 'tā', meaning: 'anh ấy', ok: true, wrong: 1 }]);
    expect(s.weak.map((w) => w.hanzi)).toEqual(['你']);
    expect(s.grammar).toEqual([{ lesson: 'L01', unit: 1, title: '是 câu', note: 'A 是 B' }]);
    expect(s.lessons).toEqual([{ id: 'L01', unit: 1, title: 'Xin chào', status: 'doing', test_best: null }]);
  });
  it('danh sách ngày: có học hoặc có ghi chép, mới nhất trước', () => {
    expect(journalDays({ events, sessions: [], entries: [{ date: '2026-12-01', note: 'x' }, { date: '2026-11-01' }] }))
      .toEqual(['2026-12-07', '2026-12-06', '2026-12-01']);
  });
});

describe('nhật ký: gộp khi đồng bộ', () => {
  it('từng ô lấy bản sửa sau, phần tự ghi lấy bản đầy đủ hơn', () => {
    const local = { date: 'd', note: 'máy A', done: 'cũ', edited: { note: 200, done: 50 }, auto: { answers: 3, minutes: 2 }, updated_at: 200 };
    const remote = { date: 'd', note: 'máy B', done: 'mới', edited: { note: 100, done: 150 }, auto: { answers: 30, minutes: 20 }, updated_at: 150 };
    const m = mergeJournal(local, remote);
    expect(m).toMatchObject({ note: 'máy A', done: 'mới', edited: { note: 200, done: 150 }, auto: { answers: 30 }, updated_at: 200 });
    expect(mergeRecord('journal', local, remote)).toEqual(m);
    expect(SYNC_STORES.journal.key).toBe('date');
    expect(hasNotes(m)).toBe(true);
    expect(hasNotes({ note: '  ' })).toBe(false);
  });
});

describe('nhật ký: bản tự ghi cũ', () => {
  it('chữ Hán trơn được đổi sang dạng từ đầy đủ', () => {
    const a = normalizeAuto({ minutes: 3, answers: 2, newWords: ['我'], weak: ['你'], skills: [{ label: 'x', total: 1, correct: 1 }], lessons: [] });
    expect(a.newWords[0]).toEqual({ hanzi: '我', pinyin: '', meaning: '' });
    expect(a.skills[0].words).toEqual([]);
    expect(a.grammar).toEqual([]);
  });
});

import { exItem } from '../src/features/exercises/record.js';
describe('nhật ký: luyện câu', () => {
  it('lấy nội dung câu từ câu hỏi', () => {
    expect(exItem({ type: 'boxes', prompt: 'Tôi họ Trương.', answer: '我姓张。' })).toEqual({ zh: '我姓张。', vi: 'Tôi họ Trương.' });
    expect(exItem({ type: 'pysent', prompt: 'Bạn khỏe không?', zh: '你好吗？' })).toEqual({ zh: '你好吗？', vi: 'Bạn khỏe không?' });
    expect(exItem({ type: 'reorder', prompt: 'Sắp xếp', answer: ['我', '是', '学生'] })).toEqual({ zh: '我是学生', vi: 'Sắp xếp' });
    expect(exItem({ type: 'choose', prompt: 'x', answer: 'abc' })).toBeNull();
  });
  it('câu đã dịch hiện trong kỹ năng, câu sai đánh dấu', () => {
    const ev = [
      { card_id: null, activity: 'practice-translate', quality: 4, created_at: at(9), item: { zh: '我姓张。', vi: 'Tôi họ Trương.' } },
      { card_id: null, activity: 'practice-translate', quality: 2, created_at: at(9.1), item: { zh: '你好吗？', vi: 'Bạn khỏe không?' } },
    ];
    const s = daySummary({ dayStart: day, events: ev });
    expect(s.skills).toHaveLength(1);
    expect(s.skills[0]).toMatchObject({ label: 'Luyện dịch', total: 2, correct: 1 });
    expect(s.skills[0].sentences.map((x) => [x.zh, x.ok])).toEqual([['我姓张。', true], ['你好吗？', false]]);
  });
});
