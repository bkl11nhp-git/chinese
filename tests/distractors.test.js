import { describe, it, expect } from 'vitest';
import { distractors, mulberry32 } from '../src/core/exercises.js';

const w = (hanzi, meaning, pos, tags = '') => ({ id: hanzi, hanzi, meaning, pos, tags });
const pool = [
  w('美国', 'nước Mỹ', 'danh từ'), w('中国', 'Trung Quốc', 'danh từ'), w('书', 'sách', 'danh từ'), w('老师', 'giáo viên', 'danh từ'),
  w('学习', 'học', 'động từ'), w('去', 'đi', 'động từ'), w('好', 'tốt', 'tính từ'),
  w('山本', 'Yamamoto', 'tên riêng', 'Hán ngữ 2;tên riêng'), w('田中', 'Tanaka', 'tên riêng', 'Hán ngữ 2;tên riêng'),
  w('玛丽', 'Mary', 'tên riêng', 'Hán ngữ 1;tên riêng'), w('北京', 'Bắc Kinh', 'tên riêng', 'tên riêng'),
];

describe('phương án nhiễu', () => {
  it('từ thường không bao giờ lấy tên riêng làm nhiễu', () => {
    for (let seed = 1; seed < 200; seed++) {
      const out = distractors(pool.filter((c) => c.id !== '美国'), pool[0], 'meaning', 3, mulberry32(seed));
      expect(out).toHaveLength(3);
      expect(out).not.toContain('Yamamoto');
      expect(out).not.toContain('Tanaka');
      expect(out).not.toContain('Mary');
    }
  });
  it('ưu tiên cùng loại từ: danh từ đủ 3 thì toàn danh từ', () => {
    const out = distractors(pool.filter((c) => c.id !== '美国'), pool[0], 'meaning', 3, mulberry32(7));
    expect(out.sort()).toEqual(['Trung Quốc', 'giáo viên', 'sách'].sort());
  });
  it('tên riêng thì nhiễu là tên riêng khác', () => {
    const yam = pool.find((c) => c.id === '山本');
    const out = distractors(pool.filter((c) => c !== yam), yam, 'meaning', 3, mulberry32(3));
    expect(out.sort()).toEqual(['Bắc Kinh', 'Mary', 'Tanaka'].sort());
  });
});
