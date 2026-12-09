import { describe, it, expect } from 'vitest';
import { checkQuestions, CHECK_KINDS } from '../src/core/check.js';

const C = (id, hanzi, pinyin, meaning, extra = {}) => ({ id, hanzi, pinyin, meaning, ...extra });
const pool = [C('a', '学生', 'xuésheng', 'học sinh'), C('b', '老师', 'lǎoshī', 'giáo viên'), C('c', '朋友', 'péngyou', 'bạn'), C('d', '医生', 'yīshēng', 'bác sĩ'), C('e', '名字', 'míngzi', 'tên')];
const lines = [{ zh: '我是学生。', vi: 'Tôi là học sinh.' }, { zh: '他是老师。', vi: 'Anh ấy là giáo viên.' }];
const pairs = [
  { q: { zh: '你是学生吗？', vi: 'Bạn là học sinh à?' }, a: { zh: '我是学生。', vi: 'Tôi là học sinh.' } },
  { q: { zh: '你叫什么名字？', vi: 'Bạn tên gì?' }, a: { zh: '我叫小明。', vi: 'Tôi tên Tiểu Minh.' } },
  { q: { zh: '他是谁？', vi: 'Anh ấy là ai?' }, a: { zh: '他是我朋友。', vi: 'Anh ấy là bạn tôi.' } },
];

describe('checkQuestions', () => {
  it('mỗi từ một câu, các từ trong nhóm khác dạng; nhóm có thêm câu đặt câu', () => {
    const qs = checkQuestions(pool.slice(0, 3), { pool, lines, pairs, rand: () => 0.3, sentence: true });
    expect(qs.length).toBe(4);
    expect(new Set(qs.slice(0, 3).map((q) => q.activity)).size).toBe(3);
    expect(qs.at(-1).type).toBe('freewrite');
    for (const q of qs) expect(q.card_ids.length).toBe(1);
  });
  it('xoay vòng đủ các dạng: nghĩa, nghe, điền từ vào câu, viết, trả lời câu hỏi, pinyin, nói', () => {
    const seen = new Set();
    for (let o = 0; o < CHECK_KINDS.length; o++) checkQuestions([pool[0]], { pool, lines, pairs, offset: o, rand: () => 0.3 }).forEach((q) => seen.add(q.activity));
    expect([...seen].sort()).toEqual(['check-fill', 'check-listen', 'check-pinyin', 'check-qa', 'check-speak', 'check-vocab', 'check-write']);
  });
  it('điền từ: câu có chỗ trống thay đúng từ, đáp án nằm trong phương án', () => {
    const q = checkQuestions([pool[0]], { pool, lines, pairs, offset: CHECK_KINDS.indexOf('fill'), rand: () => 0.3 })[0];
    expect(q.activity).toBe('check-fill');
    expect(q.prompt).toContain('我是＿＿');
    expect(q.options).toContain('学生');
  });
  it('không có câu chứa từ thì bỏ qua dạng điền từ / trả lời', () => {
    const q = checkQuestions([pool[3]], { pool, lines, pairs, offset: CHECK_KINDS.indexOf('fill'), rand: () => 0.3 })[0];
    expect(q.activity).toBe('check-write');
  });
});
