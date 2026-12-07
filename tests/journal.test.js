import { describe, it, expect } from 'vitest';
import { daySummary, journalDays, mergeJournal, hasNotes } from '../src/core/journal.js';
import { mergeRecord, SYNC_STORES } from '../src/core/syncmerge.js';

const day = new Date(2026, 11, 7).getTime();
const at = (h) => day + h * 3600_000;
const cardsById = new Map([['a', { hanzi: '我' }], ['b', { hanzi: '你' }], ['c', { hanzi: '他' }]]);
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
    lessons: [{ id: 'L01', unit: 1, title_vi: 'Xin chào' }], progress: [{ lesson_id: 'L01', status: 'doing', updated_at: at(10) }, { lesson_id: 'L02', updated_at: at(-30) }] });
  it('đếm đúng phút, từ mới, thẻ ôn, câu đúng', () => {
    expect(s).toMatchObject({ date: '2026-12-07', minutes: 25, newWords: ['我', '你'], reviewed: 1, answers: 4, correct: 2 });
  });
  it('kỹ năng theo nhóm, từ cần lưu ý là từ lần cuối còn sai', () => {
    expect(s.skills.map((x) => [x.label, x.correct, x.total])).toEqual([['Từ vựng & thanh điệu', 1, 2], ['Ôn thẻ', 1, 2]]);
    expect(s.weak).toEqual(['你']);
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
